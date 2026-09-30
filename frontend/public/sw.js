// Service worker d'AOMakity : reçoit les notifications Web Push (site fermé) et les affiche sur l'appareil.
// Aucune mise en cache : ce fichier ne sert qu'aux notifications.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "AOMakity", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "AOMakity";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: data.icon || "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag || undefined, // même tag = remplace la notification précédente au lieu de s'empiler
      data: { url: data.url || "/app" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || "/app", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ("focus" in client) {
          // Application déjà ouverte : on lui demande d'aller au bon endroit (sans recharger la page), puis on la met au premier plan.
          client.postMessage({ type: "open", url: target.slice(self.location.origin.length) });
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
