// Service worker for Ms. Feather Pop — daily reminders only.
// It shows the reminder when one arrives and opens the app when it is tapped.
// No caching and no fetch handler, so it never changes how pages load.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    /* not JSON: show the default text */
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Ms. Feather Pop", {
      body: data.body || "Something is waiting for you!",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      // One reminder at a time: today's replaces yesterday's unread one.
      tag: "daily-reminder",
      renotify: true,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  const url = new URL(target, self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const w of windows) {
        try {
          await w.focus();
          await w.navigate(url);
          return;
        } catch {
          /* that window can't be reused: open a new one below */
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
