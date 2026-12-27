// Cloud requests go to another origin and are never touched.
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          // Other projects share this origin; delete only our own caches.
          .filter((k) => k.startsWith("wordpop-") && k !== VERSION)
          .map((k) => caches.delete(k)),
      ),
    ),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    !url.href.startsWith(self.registration.scope)
  )
    return;
  // Pages come from the network first so a new release is picked up.
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match("index.html", { cacheName: VERSION, ignoreVary: true }),
      ),
    );
    return;
  }
  event.respondWith(
    caches
      .match(event.request, {
        cacheName: VERSION,
        ignoreSearch: true,
        // Module requests send an Origin header that the precache did not.
        ignoreVary: true,
      })
      .then((hit) => hit || fetch(event.request)),
  );
});
