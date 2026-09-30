import { API_URL } from "./api";

// Notifications sur l'appareil (Web Push), 30/09/2026. La permission n'est demandée que sur un geste de l'utilisateur
// (bouton « Activer »), jamais à l'ouverture du site. Sur iPhone et iPad, cela ne fonctionne que si AOMakity est installé
// sur l'écran d'accueil.
export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return registration ? registration.pushManager.getSubscription() : null;
}

export async function getPushState(): Promise<PushState> {
  if (!supported()) return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission !== "granted") return "off";
  return (await currentSubscription()) ? "on" : "off";
}

function keyToBytes(base64url: string): Uint8Array {
  const padded = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (base64url.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function register(subscription: PushSubscription): Promise<void> {
  const json = subscription.toJSON();
  const response = await fetch(`${API_URL}/api/push/subscribe`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
  });
  if (!response.ok) throw new Error(`API ${response.status}`);
}

// Demande la permission, abonne le navigateur et enregistre l'appareil chez nous. Renvoie le nouvel état.
export async function enablePush(): Promise<PushState> {
  if (!supported()) return getPushState();
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return getPushState();
  const registration = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const keyResponse = await fetch(`${API_URL}/api/push/key`, { credentials: "include" });
  const publicKey = ((await keyResponse.json().catch(() => null)) as { publicKey?: string | null } | null)?.publicKey;
  if (!publicKey) throw new Error("Notifications indisponibles pour le moment");
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) as BufferSource }));
  try {
    await register(subscription);
  } catch (error) {
    await subscription.unsubscribe().catch(() => undefined); // pas enregistré chez nous : on ne garde pas un abonnement orphelin
    throw error;
  }
  return "on";
}

export async function disablePush(): Promise<PushState> {
  const subscription = supported() ? await currentSubscription() : null;
  if (subscription) {
    await fetch(`${API_URL}/api/push/unsubscribe`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
    }).catch(() => undefined);
    await subscription.unsubscribe().catch(() => undefined);
  }
  return getPushState();
}

// À l'ouverture de l'espace connecté : si cet appareil est déjà abonné, on le rattache au compte connecté (changement de compte,
// abonnement perdu côté serveur). Silencieux.
export async function syncPush(): Promise<void> {
  try {
    if (!supported() || Notification.permission !== "granted") return;
    const subscription = await currentSubscription();
    if (subscription) await register(subscription);
  } catch {
    // sans conséquence : l'utilisateur pourra réactiver depuis Mes alertes
  }
}
