const CACHE = "stark-v2";
const OFFLINE = "/offline.html";

const STATIC_PATHS = ["/_next/static/", "/icon-192.png", "/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE])));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
      ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (request.method !== "GET") return;

  // Never cache the Data API or other external calls
  if (url.origin !== self.location.origin) return;

  // Cache-first for versioned static assets
  if (STATIC_PATHS.some((p) => url.pathname.startsWith(p))) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const clone = response.clone();
            caches.open(CACHE).then((c) => c.put(request, clone));
            return response;
          }),
      ),
    );
    return;
  }

  // A cached Home would be out of date, and wrong at any other address.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match(OFFLINE)),
    );
    return;
  }
});

self.addEventListener("push", (event) => {
  clearTimeout(notifTimeout);
  if (timerCancelled) return;
  const data = event.data?.json() ?? {};
  event.waitUntil(
    self.registration.showNotification(data.title ?? "Stark", {
      body: data.body ?? "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: "rest-timer",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow("/"));
});

let notifTimeout = null;
let timerCancelled = false;
let cancelResetTimeout = null;

self.addEventListener("message", (event) => {
  const { type, endsAt, title, body, notificationId } = event.data ?? {};

  if (type === "SCHEDULE_NOTIFICATION") {
    clearTimeout(notifTimeout);
    clearTimeout(cancelResetTimeout);
    timerCancelled = false;
    const delay = Math.max(0, endsAt - Date.now());
    notifTimeout = setTimeout(async () => {
      if (timerCancelled) return;
      const show = () =>
        self.registration.showNotification(title, {
          body,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag: "rest-timer",
        });
      // Race against the server-side push for the same notificationId: whichever
      // side wins the atomic DB claim is the one that actually shows it, so a
      // slow/duplicate delivery from the other path can't double-notify.
      try {
        const res = await fetch("/api/push/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notificationId }),
          signal: AbortSignal.timeout(2000),
        });
        if (!res.ok) return show();
        const { claimed } = await res.json();
        if (claimed) show();
      } catch {
        show();
      }
    }, delay);
  }

  if (type === "CANCEL_NOTIFICATION") {
    clearTimeout(notifTimeout);
    clearTimeout(cancelResetTimeout);
    timerCancelled = true;
    // Reset after 10s so future timers aren't blocked
    cancelResetTimeout = setTimeout(() => { timerCancelled = false; }, 10000);
  }
});
