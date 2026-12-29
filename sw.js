/* 入口のページの控え（2026-12-29〜）。電波が弱いときに、真っ白な画面にしないためだけのものです。
   - いつも先にインターネットから取り、4秒待っても来ないとき・つながらないときだけ、前に開いたときの控えを出します
     （直したものがすぐ届くように。**控えを先に出す作りにはしないこと**）
   - 本体（Google）の中身や、塾の記録は控えません */
const NAME = "miyabi-iriguchi-1";
const HOME = new URL("./", self.location.href);
const FILES = ["mypage/", "staff/", "app.js", "app.css", "icons/logo-mypage.png", "icons/logo-staff.png", "icons/mypage-192.png", "icons/staff-192.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(new URL(f, HOME), {cache:"reload"})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf("miyabi-iriguchi-") === 0 && k !== NAME).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if(e.request.method !== "GET" || u.origin !== HOME.origin || u.pathname.indexOf(HOME.pathname) !== 0) return;
  u.search = ""; u.hash = "";                 /* アドレスに付いてきたものは、控えの名前に入れない */
  e.respondWith((async () => {
    const box = await caches.open(NAME), kept = await box.match(u.href);
    const net = fetch(e.request).then(r => {
      if(r.ok && r.type === "basic" && !r.redirected && kept) box.put(u.href, r.clone());
      return r;
    });
    if(!kept) return net;
    return Promise.race([net.catch(() => kept), new Promise(ok => setTimeout(() => ok(kept), 4000))]);
  })());
});
