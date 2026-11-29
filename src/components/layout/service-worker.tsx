"use client";

import { useEffect } from "react";

/** Registra el service worker (solo en producción y con HTTPS o localhost). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}

/** Borra las copias privadas guardadas para uso sin conexión (al cerrar sesión). */
export async function clearPrivateCaches(): Promise<void> {
  if (typeof caches === "undefined") return;
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith("oregon-pages-")).map((k) => caches.delete(k)));
  navigator.serviceWorker?.controller?.postMessage({ type: "clear-private" });
}
