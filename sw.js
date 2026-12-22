// App files carry one shared ?v= build tag, stamped by `npm run stamp -- <version>`.
// tests/offline-cache.test.mjs checks that every file the app loads is listed here.
const CACHE = "red-ridge-shell-112-cooking-log-recipe-layout";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css?v=112-cooking-log-recipe-layout",
  "./app.js?v=112-cooking-log-recipe-layout",
  "./core.mjs?v=112-cooking-log-recipe-layout",
  "./cloud.js?v=112-cooking-log-recipe-layout",
  "./icons.mjs?v=112-cooking-log-recipe-layout",
  "./colors.mjs?v=112-cooking-log-recipe-layout",
  "./rich-text.mjs?v=112-cooking-log-recipe-layout",
  "./recipe-share.mjs?v=112-cooking-log-recipe-layout",
  "./cooking-mode.mjs?v=112-cooking-log-recipe-layout",
  "./cooking-steps.mjs?v=112-cooking-log-recipe-layout",
  "./photo-viewer.mjs?v=112-cooking-log-recipe-layout",
  "./todos.mjs?v=112-cooking-log-recipe-layout",
  "./note-hubs.mjs?v=112-cooking-log-recipe-layout",
  "./cars.mjs?v=112-cooking-log-recipe-layout",
  "./settings.mjs?v=112-cooking-log-recipe-layout",
  "./conflicts.mjs?v=112-cooking-log-recipe-layout",
  "./cook-log.mjs?v=112-cooking-log-recipe-layout",
  "./recipe-inbox.mjs?v=112-cooking-log-recipe-layout",
  "./note-clipper.mjs?v=112-cooking-log-recipe-layout",
  "./image-resizer.mjs?v=112-cooking-log-recipe-layout",
  "./video-converter.mjs?v=112-cooking-log-recipe-layout",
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
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // "no-cache" asks the server whether each file is current. Without it the browser may reuse a
      // copy up to ten minutes old, and an old start page saved beside new files cannot open offline.
      await cache.addAll(ASSETS.map((path) => new Request(path, { cache: "no-cache" })));
      const app = ASSETS.find((path) => path.startsWith("./app.js"));
      for (const page of ["./", "./index.html"])
        if (!(await (await cache.match(page)).text()).includes(app)) {
          await caches.delete(CACHE);
          throw Error("The start page is from another build. The browser will try again later.");
        }
    })(),
  ),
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
