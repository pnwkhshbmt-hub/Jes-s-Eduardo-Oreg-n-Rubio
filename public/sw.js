/* ORÉGON Intelligence — service worker.
 *
 * Política de caché (privada, solo en este dispositivo):
 *  - Recursos estáticos con hash (/_next/static, /icons): caché primero.
 *  - Páginas: SIEMPRE red primero. Solo se guarda una copia de lectura de
 *    /, /pendientes y /rendimiento para consultarlas sin conexión (7 días máx.).
 *  - Nunca se guardan: POST, /api/* (archivos, autenticación, procesos),
 *    respuestas de Server Actions ni datos RSC.
 *  - Al cerrar sesión la página borra las copias guardadas.
 */
const VERSION = "v1";
const STATIC_CACHE = `oregon-static-${VERSION}`;
const PAGES_CACHE = `oregon-pages-${VERSION}`;
const OFFLINE_URL = "/sin-conexion";
const SNAPSHOT_PATHS = new Set(["/", "/pendientes", "/rendimiento"]);
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const SAVED_AT = "x-oregon-saved-at";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((c) => c.addAll([OFFLINE_URL, "/icons/icon-192.png", "/icons/badge-96.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("oregon-") && k !== STATIC_CACHE && k !== PAGES_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "clear-private") {
    event.waitUntil(caches.delete(PAGES_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  // Datos RSC (navegación interna de Next): solo red. Si falla, Next recarga la página completa.
  if (req.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(req));
    return;
  }
  if (req.mode === "navigate") {
    event.respondWith(networkFirst(req, url));
  }
});

async function cacheFirst(req) {
  const cache = await caches.open(STATIC_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function networkFirst(req, url) {
  try {
    const res = await fetch(req);
    const sameUrl = new URL(res.url || req.url).pathname === url.pathname;
    const isHtml = (res.headers.get("content-type") || "").includes("text/html");
    if (res.ok && !res.redirected && sameUrl && isHtml && SNAPSHOT_PATHS.has(url.pathname)) {
      const headers = new Headers(res.headers);
      headers.set(SAVED_AT, String(Date.now()));
      const body = await res.clone().arrayBuffer();
      const cache = await caches.open(PAGES_CACHE);
      await cache.put(url.pathname, new Response(body, { status: 200, headers }));
    }
    return res;
  } catch {
    const cache = await caches.open(PAGES_CACHE);
    const saved = await cache.match(url.pathname);
    if (saved && Date.now() - Number(saved.headers.get(SAVED_AT) || 0) < MAX_AGE_MS) return saved;
    if (saved) await cache.delete(url.pathname);
    const offline = await caches.match(OFFLINE_URL);
    return offline || new Response("Sin conexión", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
}

/* ── Notificaciones push ─────────────────────────────────────────────── */
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "ORÉGON Intelligence", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "ORÉGON Intelligence";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag || undefined,
      data: { url: typeof data.url === "string" ? data.url : "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Solo rutas internas: nunca se abre un dominio externo desde un aviso.
  const target = new URL(event.notification.data && event.notification.data.url ? event.notification.data.url : "/", self.location.origin);
  const url = target.origin === self.location.origin ? target.href : self.location.origin + "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) {
        if ("focus" in w) {
          w.navigate(url);
          return w.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
