// App files carry one shared ?v= build tag, stamped by `npm run stamp -- <version>`.
// tests/offline-cache.test.mjs checks that every file the app loads is listed here.
const CACHE = "red-ridge-shell-107-ingredient-rows";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=107-ingredient-rows",
  "./app.js?v=107-ingredient-rows",
  "./core.mjs?v=107-ingredient-rows",
  "./cloud.js?v=107-ingredient-rows",
  "./icons.mjs?v=107-ingredient-rows",
  "./colors.mjs?v=107-ingredient-rows",
  "./rich-text.mjs?v=107-ingredient-rows",
  "./recipe-share.mjs?v=107-ingredient-rows",
  "./cooking-mode.mjs?v=107-ingredient-rows",
  "./cooking-steps.mjs?v=107-ingredient-rows",
  "./photo-viewer.mjs?v=107-ingredient-rows",
  "./todos.mjs?v=107-ingredient-rows",
  "./note-hubs.mjs?v=107-ingredient-rows",
  "./cars.mjs?v=107-ingredient-rows",
  "./settings.mjs?v=107-ingredient-rows",
  "./recipe-inbox.mjs?v=107-ingredient-rows",
  "./note-clipper.mjs?v=107-ingredient-rows",
  "./image-resizer.mjs?v=107-ingredient-rows",
  "./video-converter.mjs?v=107-ingredient-rows",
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
