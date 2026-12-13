/// <reference lib="webworker" />

const CACHE_NAME = "comparadolar-pwa-v9";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/market-constants.json",
  "/app-version.json",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png",
  "/assets/favicon.png",
];

/** IndexedDB used by the removed client-side Top 3 polling. */
const LEGACY_TOP3_DB_NAME = "comparadolar-pwa";

function deleteLegacyTop3Db() {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.deleteDatabase(LEGACY_TOP3_DB_NAME);
      request.onsuccess = request.onerror = request.onblocked = () =>
        resolve();
    } catch {
      resolve();
    }
  });
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key !== CACHE_NAME)
              .map((key) => caches.delete(key)),
          ),
        ),
      self.clients.claim(),
      // Top 3 alerts now arrive via Web Push; drop the old polling state.
      deleteLegacyTop3Db(),
    ]),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (["localhost", "127.0.0.1", "0.0.0.0"].includes(url.hostname)) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match("/")));
    return;
  }

  // Data files (`/api/...`, e.g. the daily analytics JSON) change on every deploy:
  // network-first, cached copy only when offline.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request)),
    );
    return;
  }

  // Hashed build assets: cache-first so an old shell keeps working across deploys
  // until Nuxt reloads on a real cache miss / 404.
  if (url.pathname.startsWith("/_nuxt/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (!response || response.status !== 200) return response;
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        return response;
      });
    }),
  );
});

self.addEventListener("message", (event) => {
  const message = event.data || {};

  if (message.type === "COMPARADOLAR_SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
    return;
  }

});

function parsePushPayload(event) {
  if (!event.data) return {};
  try {
    return event.data.json() || {};
  } catch {
    return { body: event.data.text() };
  }
}

// Top 3 alerts sent by api.comparadolar.ar: { title, body, url, tag }.
self.addEventListener("push", (event) => {
  const payload = parsePushPayload(event);
  const tag = payload.tag || "comparadolar";

  event.waitUntil(
    self.registration.showNotification(payload.title || "ComparaDólar", {
      body: payload.body || "",
      icon: "/assets/icons/icon-192.png",
      badge: "/assets/favicon.png",
      tag,
      renotify: true,
      data: { url: payload.url || "/" },
    }),
  );
});

/**
 * Tags the opened URL so GA attributes the session to the push campaign.
 * Keeps existing query/hash and never overrides UTM params already present.
 */
function withPushUtm(rawUrl, tag) {
  const url = new URL(rawUrl || "/", self.location.origin);
  const utm = {
    utm_source: "push",
    utm_medium: "notification",
    utm_campaign: tag || "push",
  };
  for (const [key, value] of Object.entries(utm)) {
    if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  return url.href;
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = withPushUtm(
    event.notification.data?.url,
    event.notification.tag,
  );

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        const exact = clients.find((client) => client.url === targetUrl);
        if (exact) return exact.focus();

        const sameOrigin = clients.find(
          (client) => new URL(client.url).origin === self.location.origin,
        );
        if (sameOrigin && "navigate" in sameOrigin) {
          return sameOrigin
            .navigate(targetUrl)
            .then((client) => (client || sameOrigin).focus());
        }

        return self.clients.openWindow(targetUrl);
      }),
  );
});
