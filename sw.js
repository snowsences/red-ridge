// App files carry one shared ?v= build tag, stamped by `npm run stamp -- <version>`.
// tests/offline-cache.test.mjs checks that every file the app loads is listed here.
const CACHE = "red-ridge-shell-109-chatgpt-ingredients";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=109-chatgpt-ingredients",
  "./app.js?v=109-chatgpt-ingredients",
  "./core.mjs?v=109-chatgpt-ingredients",
  "./cloud.js?v=109-chatgpt-ingredients",
  "./icons.mjs?v=109-chatgpt-ingredients",
  "./colors.mjs?v=109-chatgpt-ingredients",
  "./rich-text.mjs?v=109-chatgpt-ingredients",
  "./recipe-share.mjs?v=109-chatgpt-ingredients",
  "./cooking-mode.mjs?v=109-chatgpt-ingredients",
  "./cooking-steps.mjs?v=109-chatgpt-ingredients",
  "./photo-viewer.mjs?v=109-chatgpt-ingredients",
  "./todos.mjs?v=109-chatgpt-ingredients",
  "./note-hubs.mjs?v=109-chatgpt-ingredients",
  "./cars.mjs?v=109-chatgpt-ingredients",
  "./settings.mjs?v=109-chatgpt-ingredients",
  "./recipe-inbox.mjs?v=109-chatgpt-ingredients",
  "./note-clipper.mjs?v=109-chatgpt-ingredients",
  "./image-resizer.mjs?v=109-chatgpt-ingredients",
  "./video-converter.mjs?v=109-chatgpt-ingredients",
  "./vendor/mediabunny.min.mjs",
  "./vendor/jszip.min.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-192.png",
  "./icon-maskable-512.png",
  "./shortcut-todo.png",
  "./shortcut-recipe.png",
  "./shortcut-note.png",
  "./figtree-400.woff2",
  "./figtree-500.woff2",
  "./figtree-600.woff2",
  "./figtree-700.woff2",
  "./vendor/firebase-app.js",
  "./vendor/firebase-auth.js",
  "./vendor/firebase-firestore.js",
];
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if ((key.startsWith("daily-shell-") || key.startsWith("red-ridge-shell-")) && key !== CACHE)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const allowed = ASSETS.map((path) => new URL(path, self.registration.scope).href);
  if (event.request.mode !== "navigate" && !allowed.includes(url.href)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      if (event.request.mode === "navigate") {
        try {
          const response = await fetch(event.request);
          if (
            response.ok &&
            response.headers.get("content-type")?.includes("text/html") &&
            !response.redirected
          )
            return response;
          return (await cache.match("./index.html")) || response;
        } catch {
          return (await cache.match("./index.html")) || Response.error();
        }
      }
      return (await cache.match(event.request)) || fetch(event.request);
    })(),
  );
});
