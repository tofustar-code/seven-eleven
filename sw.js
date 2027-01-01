// 화면 파일을 기기에 내려받아 두고 바로 엽니다. 인터넷이 끊겨도 화면이 열립니다.
// 보관하는 것은 누구나 볼 수 있는 화면 파일과 글꼴뿐입니다. 링크, 일정, 로그인 정보는 여기에 넣지 않습니다.
// 화면 파일을 고치면 아래 VERSION과 HTML, static 파일의 ?v= 값을 모두 같은 새 값으로 바꿉니다.
const VERSION = '20270101d';
const PAGES = ['index.html', 'login.html', 'schedule.html', 'plan.html', 'life.html', 'tools.html', 'studio.html', 'admin.html', 'tools/travel-poster.html', 'tools/schedule.html', 'tools/event-check.html', 'tools/lessons.html'];
const PARTS = ['static/style.css', 'static/admin.css', 'static/config.js', 'static/common.js', 'static/guard.js', 'static/install.js', 'static/inapp.js', 'static/sky.js', 'static/home.js', 'static/login.js', 'static/calendar.js', 'static/days.js', 'static/agenda.js', 'static/schedule.js', 'static/plan.js', 'static/life.js', 'static/tools.js', 'static/tool-list.js', 'static/studio.js', 'static/prompts.js', 'static/posters.js', 'static/admin.js'];
const ICONS = ['static/icon-192.png', 'static/icon-512.png'];

const NAME = 'seveneleven-files-', BOX = NAME + VERSION, FONTS = 'seveneleven-fonts', WAIT = 3000;
const ROOT = new URL('./', self.location).href;
const mine = (k) => k.startsWith(NAME);
// 다른 판의 파일이 섞였는지 봅니다. 올린 직후에는 예전 파일이 잠시 올 수 있습니다.
const mixed = (text) => [...text.matchAll(/\?v=(\w+)/g)].some((m) => m[1] !== VERSION);

// 새 판은 모든 파일을 제대로 받았을 때만 씁니다. 하나라도 틀리면 지금 판을 그대로 쓰고 다음에 다시 받습니다.
self.addEventListener('install', (e) => {
  // 판 번호가 붙은 파일은 이 스크립트를 깨우지 않고 브라우저가 보관함에서 바로 꺼냅니다. 모르는 브라우저는 아래의 file()이 맡습니다.
  try { e.addRoutes?.({ condition: { urlPattern: new URLPattern({ pathname: new URL('static/*', ROOT).pathname, search: 'v=*', baseURL: ROOT }) }, source: 'cache' })?.catch?.(() => {}); } catch { /* 지원하지 않습니다 */ }
  e.waitUntil((async () => {
  const box = await caches.open(BOX);
  try {
    await Promise.all([...PAGES, ...ICONS, ...PARTS.map((p) => `${p}?v=${VERSION}`)].map(async (path) => {
      const res = await fetch(ROOT + path, { cache: 'no-cache' });
      if (!res.ok || res.redirected) throw new Error(path);
      if (/\.(html|js)(\?|$)/.test(path) && mixed(await res.clone().text())) throw new Error(path);
      await box.put(ROOT + path, res);
    }));
  } catch (err) { await caches.delete(BOX); throw err; }
  await self.skipWaiting();
})());
});

// 열려 있는 예전 화면이 마저 쓸 수 있게 바로 앞 판까지 남기고 나머지를 지웁니다.
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((k) => mine(k) && k !== BOX);
  await Promise.all(old.slice(0, -1).map((k) => caches.delete(k)));
  await self.clients.claim();
  for (const c of await self.clients.matchAll()) c.postMessage({ version: VERSION });
})()));

const saved = async (key) => { try { return await (await caches.open(BOX)).match(key); } catch { return undefined; } };
async function keep(name, key, res) { try { await (await caches.open(name)).put(key, res); } catch { /* 저장 공간이 부족하면 건너뜁니다 */ } }

async function page(e, url) {
  let path = url.pathname.replace(/\/$/, '/index.html');
  if (!/\.\w+$/.test(path)) path += '.html';
  const key = url.origin + path, had = await saved(key);
  const fresh = fetch(e.request).then(async (res) => {
    if (res.ok && !res.redirected && !mixed(await res.clone().text())) await keep(BOX, key, res.clone());
    return res;
  });
  e.waitUntil(fresh.catch(() => {}));
  if (!had) return fresh;
  // 새로 고침을 누르면 인터넷의 것을 먼저 보고, 늦거나 끊기면 보관한 것을 엽니다.
  if (e.request.cache === 'no-cache' || e.request.cache === 'reload') return Promise.race([fresh.then((res) => (res.ok ? res : had.clone()), () => had.clone()), new Promise((done) => setTimeout(() => done(had.clone()), WAIT))]);
  return had;
}
async function file(e, url) {
  const key = url.href, had = await saved(key);
  if (had) return had;
  for (const k of await caches.keys()) if (mine(k)) { const old = await (await caches.open(k)).match(key); if (old) return old; }
  const res = await fetch(e.request);
  if (res.ok && url.searchParams.get('v') === VERSION) e.waitUntil(keep(BOX, key, res.clone()));
  return res;
}
async function font(e, url) {
  const had = await (await caches.open(FONTS)).match(url.href);
  const get = () => fetch(e.request).then((res) => { if (res.ok) e.waitUntil(keep(FONTS, url.href, res.clone())); return res; });
  return had || get();
}

self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return e.respondWith(font(e, url).catch(() => fetch(request)));
  if (!url.href.startsWith(ROOT)) return;
  if (request.mode === 'navigate') return e.respondWith(page(e, url));
  if (['reload', 'no-cache', 'no-store'].includes(request.cache)) return; // 점검하거나 새로 받을 때
  if (url.searchParams.has('v') || ICONS.some((i) => url.href === ROOT + i)) e.respondWith(file(e, url));
});
