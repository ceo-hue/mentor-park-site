/* 온에어플래닛 멘토링 관리 앱: 새 신청·문의 알림을 받아 띄운다.
 * 화면 저장(캐시)은 하지 않는다. 늘 서버의 최신 화면을 본다. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "온에어플래닛 멘토링";
  const shown = self.registration.showNotification(title, {
    body: data.body || "",
    icon: "/mentoring/app/icon-192.png",
    badge: "/mentoring/app/badge-96.png",
    tag: data.tag || undefined,
    renotify: Boolean(data.tag),
    data: { url: data.url || "/mentoring/admin" },
    lang: "ko",
  });
  // 홈 화면 아이콘에 표시 (숫자는 관리 화면을 열 때 맞춘다)
  const badge = "setAppBadge" in self.navigator ? self.navigator.setAppBadge(data.badge || undefined).catch(() => {}) : Promise.resolve();
  event.waitUntil(Promise.all([shown, badge]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/mentoring/admin", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.includes("/mentoring/admin"));
      if (open) return open.navigate(url).then((c) => (c || open).focus()).catch(() => open.focus());
      return self.clients.openWindow(url);
    })
  );
});
