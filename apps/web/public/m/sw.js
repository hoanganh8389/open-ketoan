// [2026-12-24 10:50 AM kiennt] NT-HT-007 — GĐ1: service worker của app cửa hàng (/m) — chỉ lưu đệm vỏ giao diện, KHÔNG lưu số liệu (đóng góp)
/*
 * Phạm vi /m/ (đăng ký ở apps/web/src/features/di-dong/khung.ts).
 *   - /api/…            : không bao giờ đụng — số liệu kế toán luôn lấy từ máy chủ, không giữ trên máy.
 *   - mở trang /m…      : mạng trước; mất mạng thì trả vỏ /m đã lưu (màn tự báo mất mạng, không hiện số cũ).
 *   - /assets/… (tên băm), biểu tượng, manifest : lưu đệm, lấy từ đệm trước.
 *   - còn lại           : để trình duyệt tự làm.
 * Đổi PHIEN khi đổi cách lưu đệm: bản cũ tự dọn lúc kích hoạt.
 */
var PHIEN = 'ketoan-m-v1';
var VO = '/m/';

/** Cách xử lý một yêu cầu: 'bo-qua' | 'trang' (mạng trước, mất mạng trả vỏ) | 'tep' (đệm trước). Hàm thuần — test gọi thẳng. */
function cachXuLy(url, method, mode, origin) {
  if (method !== 'GET') return 'bo-qua';
  var u = new URL(url, origin);
  if (u.origin !== origin) return 'bo-qua';
  if (u.pathname.indexOf('/api/') === 0) return 'bo-qua';
  if (mode === 'navigate') return u.pathname === '/m' || u.pathname.indexOf('/m/') === 0 ? 'trang' : 'bo-qua';
  if (u.pathname.indexOf('/assets/') === 0) return 'tep';
  if (/^\/m\/(icon-[0-9]+\.png|icon\.svg|manifest\.webmanifest)$/.test(u.pathname)) return 'tep';
  return 'bo-qua';
}

if (typeof self !== 'undefined' && typeof self.addEventListener === 'function' && typeof caches !== 'undefined') {
  self.addEventListener('install', function (e) {
    e.waitUntil(caches.open(PHIEN).then(function (c) { return c.add(VO); }).catch(function () { /* nuot-loi: chưa lưu được vỏ — lần mở sau lưu */ }));
    self.skipWaiting();
  });

  self.addEventListener('activate', function (e) {
    e.waitUntil(caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k.indexOf('ketoan-m-') === 0 && k !== PHIEN; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); }));
  });

  self.addEventListener('fetch', function (e) {
    var r = e.request;
    var cach = cachXuLy(r.url, r.method, r.mode, self.location.origin);
    if (cach === 'trang') {
      e.respondWith(fetch(r).then(function (res) {
        if (res.ok) { var ban = res.clone(); caches.open(PHIEN).then(function (c) { return c.put(VO, ban); }); }
        return res;
      }).catch(function () {
        return caches.match(VO).then(function (vo) { return vo || Response.error(); });
      }));
    } else if (cach === 'tep') {
      e.respondWith(caches.match(r).then(function (co) {
        return co || fetch(r).then(function (res) {
          if (res.ok) { var ban = res.clone(); caches.open(PHIEN).then(function (c) { return c.put(r, ban); }); }
          return res;
        });
      }));
    }
  });
}
