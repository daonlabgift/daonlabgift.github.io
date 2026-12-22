/* ==========================================================================
   저도 이별했어요 · 가벼운 서비스 워커 (PWA)
   - network-first: 온라인이면 항상 최신 파일을 받고, 오프라인일 때만 캐시로 응답
   - 캐시 범위: 아이콘·기본 셸(index/css/js/favicon/manifest)만 — 용량 작음
   - audio/ 7곡(약 13MB)은 스트리밍 유지 — 서비스 워커가 가로채지 않음
   ========================================================================== */
var CACHE = 'farewell-shell-v4';
var SHELL = [
  './',
  './index.html',
  './css/styles.css?v=4',
  './js/data.js?v=4',
  './js/app.js?v=4',
  './favicon.svg',
  './manifest.webmanifest?v=4',
  './icons/apple-touch-icon.png?v=4',
  './icons/icon-192.png?v=4',
  './icons/icon-512.png?v=4'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL);
    }).catch(function () { /* 일부가 실패해도 설치는 계속 */ })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf('farewell-shell-') === 0 && k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isShellPath(pathname) {
  return pathname.indexOf('/icons/') >= 0 ||
    pathname.indexOf('/css/') >= 0 ||
    pathname.indexOf('/js/') >= 0 ||
    pathname.slice(-5) === '.html' ||
    pathname.slice(-1) === '/' ||
    pathname.slice(-11) === 'favicon.svg' ||
    pathname.slice(-20) === 'manifest.webmanifest';
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  // 오디오 7곡·og-image 등은 서비스 워커를 거치지 않고 브라우저가 직접 스트리밍/로드
  if (url.pathname.indexOf('/audio/') >= 0) return;
  if (!isShellPath(url.pathname)) return;

  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) { cache.put(req, copy); }).catch(function () {});
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') {
          return caches.match('./index.html').then(function (idx) { return idx || Response.error(); });
        }
        return Response.error();
      });
    })
  );
});
