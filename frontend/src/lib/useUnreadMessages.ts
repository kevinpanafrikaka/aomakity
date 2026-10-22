import { useEffect, useState } from "react";
import { MESSAGES_CHANGED, fetchUnreadMessages } from "./api";

// Nombre de messages d'équipe non lus (pastille du menu « Messages »). Relu toutes les 45 s tant que l'onglet est visible,
// au retour sur l'onglet, et dès qu'une page de messagerie lit ou envoie quelque chose.
export function useUnreadMessages(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      fetchUnreadMessages()
        .then((n) => alive && setCount(n))
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 45_000);
    window.addEventListener(MESSAGES_CHANGED, load);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener(MESSAGES_CHANGED, load);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  return count;
}
