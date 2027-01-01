// 모든 화면이 함께 쓰는 기능
import { SERVER } from './config.js?v=20270101d';

document.documentElement.dataset.ready = '1'; // guard.js에 화면 파일을 모두 읽었다고 알립니다

// 조금 오래된 브라우저(2022년 이전)에는 없는 기능을 채웁니다.
AbortSignal.timeout ??= (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };

export const $ = (sel, root = document) => root.querySelector(sel);
export const VERSION = new URL(import.meta.url).searchParams.get('v'); // 지금 열린 화면 파일의 판

// 다른 사이트가 이 화면을 몰래 끼워 넣어 클릭을 유도하지 못하게 합니다.
if (window.top !== window) {
  let same = false;
  try { same = window.top.location.origin === location.origin; } catch { /* 다른 사이트 */ }
  if (!same) { document.documentElement.replaceChildren(); throw new Error('허용되지 않는 화면입니다.'); }
}

// 글자는 항상 텍스트로만 넣어, 등록한 내용이 코드로 실행되지 않게 합니다.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k === 'value') node.value = v;
    else if (k === 'checked') node.checked = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}

export const logo = () => el('span', { class: 'brand' }, el('i', {}, '7'), 'even – ', el('i', {}, '11'), 'even');
export const day = (d) => `${+d.slice(0, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8)}.`;
export const period = (p) => (p.end && p.end !== p.start ? `${day(p.start)} ~ ${day(p.end)}` : day(p.start));
export const lastDay = (p) => p.end || p.start;

// 이름을 "상위 페이지 > 하위 페이지"로 적은 링크는 같은 묶음의 상위 페이지 아래로 모읍니다. 상위 페이지가 없으면 적은 이름 그대로 보여 줍니다.
const SUB = /^(.+?)\s*>\s*(.+)$/;
export function nest(links) {
  const tops = new Map(), out = [];
  for (const l of links) if (!SUB.test(l.name) && !tops.has(l.name)) tops.set(l.name, { ...l, label: l.name, subs: [] });
  for (const l of links) {
    const [, parent, label] = SUB.exec(l.name) || [];
    if (tops.has(parent)) tops.get(parent).subs.push({ ...l, label });
    else out.push(tops.get(l.name)?.id === l.id ? tops.get(l.name) : { ...l, label: l.name, subs: [] });
  }
  return out;
}

// 제목 글꼴은 이 사이트의 화면에서만 씁니다(여행포스터처럼 따로 만든 도구에는 넣지 않습니다). 화면을 먼저 보여 준 뒤에 받습니다. 화면에 나온 글자가 든 조각만 내려받습니다.
if ($('link[href*="static/style.css"]')) document.head.append(el('link', { rel: 'stylesheet', crossorigin: 'anonymous', href: 'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@700&display=swap' }));

// ---------- 로그인 정보 ----------
// 같은 github.io 주소를 쓰는 다른 사이트(더불어숲 등)와 섞이지 않도록 이름을 따로 씁니다.
// 자동 접속을 고르면 이 기기에, 아니면 창을 닫을 때까지만 보관합니다. 화면을 바로 보여 주려고 마지막 내용도 같은 곳에 둡니다.
const KEY = 'seveneleven-me', KEPT = ['seveneleven-state', 'seveneleven-home', 'seveneleven-calendar', 'seveneleven-schedule', 'seveneleven-life', 'seveneleven-posters'], OLD = ['seveneleven-token', 'seveneleven-admin'];
const box = (kind) => { try { return window[kind]; } catch { return null; } }; // 저장소가 막힌 브라우저
const local = box('localStorage'), tabOnly = box('sessionStorage');
export const session = {
  get token() { return tabOnly?.getItem(KEY) || local?.getItem(KEY) || ''; },
  save(token, keep) {
    this.clear();
    try { (keep ? local : tabOnly).setItem(KEY, token); } catch { throw new Error('이 브라우저가 저장을 막고 있어 로그인할 수 없습니다. 쿠키와 사이트 데이터를 허용하거나 다른 브라우저로 열어 주세요.'); }
  },
  clear() { for (const s of [local, tabOnly]) for (const k of [KEY, ...KEPT, ...OLD]) s?.removeItem(k); },
  get store() { return tabOnly?.getItem(KEY) ? tabOnly : local; },
  get(name) { try { const v = JSON.parse(this.store.getItem(`seveneleven-${name}`)); return v?.data ? v : null; } catch { return null; } },
  put(name, data) { try { if (this.token) this.store.setItem(`seveneleven-${name}`, JSON.stringify({ at: Date.now(), data })); } catch { /* 저장 공간이 부족하면 건너뜁니다 */ } },
};
// 로그인이 풀리면 어느 화면에서든 로그인 화면으로 갑니다.
const onAdminPage = /\/admin(\.html)?$/.test(location.pathname);
export function leave() { session.clear(); location.replace(`login.html${onAdminPage ? '?next=admin' : ''}`); return new Promise(() => {}); }

function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? '아이폰' : /iPad/.test(ua) ? '아이패드' : /Android/.test(ua) ? '안드로이드' : /Windows/.test(ua) ? 'Windows PC' : /Mac OS/.test(ua) ? 'Mac' : '기타 기기';
  const app = /KAKAOTALK/i.test(ua) ? '카카오톡' : /Edg\//.test(ua) ? 'Edge' : /Whale\//.test(ua) ? '웨일' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : '브라우저';
  return `${os} · ${app}`;
}

// ---------- 서버 요청 ----------
const READS = new Set(['home', 'schedule', 'calendar', 'calendars', 'state', 'devices', 'claude', 'life', 'posters', 'check', 'backup']);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function api(action, body = {}) {
  if (!SERVER) throw Object.assign(new Error('아직 설정이 끝나지 않았습니다. config.js에 구글 웹 앱 주소를 넣어 주세요.'), { status: 503 });
  const read = READS.has(action);
  const payload = JSON.stringify({ action, body: { ...body, ...(action === 'login' ? { device: deviceName() } : {}) }, token: session.token });
  // 구글 서버가 잠깐 바쁠 때를 대비해, 내용을 바꾸지 않는 요청만 다시 시도합니다.
  // 메인 내용은 보통 1~3초면 옵니다. 답이 없으면 오래 붙잡지 않고 새로 묻습니다.
  const limit = action === 'home' ? [30000, 20000, 12000] : read ? [45000, 45000] : [120000];
  for (let left = read ? limit.length - 1 : 0; ; left--) {
    let data;
    try {
      const res = await fetch(SERVER, { method: 'POST', body: payload, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(limit[left]) });
      data = await res.json();
    } catch {
      if (left > 0) { await wait(600 + Math.random() * 1200); continue; }
      throw Object.assign(new Error(read ? '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.' : '처리 결과를 확인하지 못했습니다. 화면을 새로 고쳐 확인해 주세요.'), { status: 0 });
    }
    if (data.error && data.status === 500 && left > 0) { await wait(600 + Math.random() * 1200); continue; }
    if (data.error && data.status) throw Object.assign(new Error(data.error), { status: data.status });
    return data;
  }
}

let toastTimer;
export function toast(message, action) {
  $('.toast')?.remove();
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(el('div', { class: 'toast', role: 'status' }, message, action)); // 열린 창이 있으면 그 위에 보이게 합니다
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('.toast')?.remove(), action ? 60000 : 4000);
}

export function dialog(title, content, { wide, onclose } = {}) {
  const d = el('dialog', { class: wide ? 'wide' : null }, el('h2', {}, title), content);
  d.addEventListener('close', () => { const t = d.querySelector('.toast'); if (t) document.body.append(t); d.remove(); onclose?.(); });
  document.body.append(d);
  d.showModal();
  return d;
}

// 상단 메뉴의 '앱 설치' 버튼. 로그인 화면의 버튼과 설치하는 일은 install.js가 맡습니다. 이미 앱으로 열었으면 나오지 않습니다.
if (!onAdminPage) addEventListener('DOMContentLoaded', () => { const b = window.appInstall && $('.menu') && window.appInstall('btn small install'); if (b) $('.menu').append(b); });

// ---------- 기기에 내려받은 화면 ----------
// 자동 접속 기기에서는 저장 공간이 부족해도 받아 둔 화면을 먼저 지우지 않도록 브라우저에 부탁합니다.
// sw.js가 화면 파일을 기기에 보관합니다. 새 판을 다 받으면 알려 주고, 누르면 새 화면으로 바꿉니다. 쓰던 것이 사라지지 않게 저절로 바꾸지는 않습니다.
const worker = window.top === window ? navigator.serviceWorker : null;
let registration = null;
worker?.addEventListener('message', (e) => {
  if (e.data?.version && e.data.version !== VERSION) toast('새 화면을 받았습니다.', el('button', { type: 'button', class: 'btn small', onclick: () => location.reload() }, '새 화면으로 바꾸기'));
});
if (worker) {
  const register = () => worker.register(new URL('../sw.js', import.meta.url).pathname).then((r) => { registration = r; if (local?.getItem(KEY) && !/Firefox/.test(navigator.userAgent)) navigator.storage?.persist?.().catch(() => {}); }).catch(() => {});
  if (document.readyState === 'complete') register(); else addEventListener('load', register);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) registration?.update().catch(() => {}); }); // 앱을 며칠씩 켜 두어도 새 판을 찾습니다
}

// 관리 화면에서 바꾼 이름을 메뉴와 제목에 넣습니다.
const PAGE = { main: 'index.html', agenda: 'schedule.html', plan: 'plan.html', life: 'life.html', tools: 'tools.html' };
export const WORDS = { heading: '7even – 11even', main: '메인', agenda: '일정', plan: '플랜', life: '인생 후반전', tools: '업무 도구' };
// 상단 메뉴의 한글 이름은 늘 붙여 씁니다(사용자 결정, 2027-01-01). 화면 제목은 띄어 씁니다.
const joined = (s) => (/[가-힣]/.test(s) ? s.replace(/\s+/g, '') : s);
function applyWords(words) {
  for (const [k, href] of Object.entries(PAGE)) { const a = $(`.menu a[href="${href}"]`); if (a) a.textContent = joined(words?.[k] || WORDS[k]); }
  const hero = $('.hero h1'), key = $('.tool-cards') ? 'tools' : $(`.menu a[aria-current][href="${PAGE.life}"]`) ? 'life' : '';
  if (hero) hero.textContent = words?.heading || WORDS.heading;
  if (key) $('.page-title').textContent = words?.[key] || WORDS[key];
}
if (!onAdminPage && session.token) applyWords(session.get('home')?.data.words);

// 이 화면을 10분 넘게 두었다가 돌아오면 새 내용을 받습니다.
export function onReturn(fn) {
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) left = Date.now();
    else if (left && Date.now() - left > 600000 && !$('dialog[open]')) { left = 0; fn(); }
  });
}
export const reloaded = () => performance.getEntriesByType('navigation')[0]?.type === 'reload';

// 메인, 플랜, 이미지 만들기는 같은 내용을 씁니다. 지난번 내용을 먼저 보여 주고, 새 내용이 있으면 바꿉니다.
// 받은 지 1분이 안 됐으면 서버에 다시 묻지 않습니다. 새로 고침을 누르면 언제나 새로 받습니다.
export async function showHome(draw, again) {
  const show = (data) => { applyWords(data.words); draw(data); };
  if (!session.token) return leave();
  if (!again) onReturn(() => showHome(draw, true));
  const last = session.get('home');
  let shown = false;
  if (last && !again) try { show(last.data); shown = true; } catch (e) { console.error(e); } // 보관한 내용이 잘못됐으면 새로 받습니다
  if (shown && !reloaded() && Math.abs(Date.now() - last.at) < 60000) return;
  const empty = $('#empty'), slow = !shown && !again && empty && setTimeout(() => { empty.textContent = '구글 서버의 답을 기다리고 있습니다. 조금 걸릴 수 있습니다.'; }, 5000);
  try {
    const data = await api('home');
    clearTimeout(slow);
    if (!shown || JSON.stringify(data) !== JSON.stringify(last?.data)) show(data);
    session.put('home', data);
  } catch (e) {
    if (e.status === 401) return leave();
    clearTimeout(slow);
    if (shown || (again && last) || !empty) return toast('서버에 연결하지 못해 지난번 내용을 보여 드립니다.');
    if (e.status === undefined) console.error(e);
    empty.replaceChildren(e.status === undefined ? '내용을 보여 주지 못했습니다. 화면을 새로 고쳐 주세요.' : e.message, el('br'), el('button', { type: 'button', class: 'btn', onclick: () => { empty.textContent = '불러오는 중입니다…'; showHome(draw, true); } }, '다시 시도'));
    empty.hidden = false;
  }
}
