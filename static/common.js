// 모든 화면이 함께 쓰는 기능
import { SERVER } from './config.js';

// 조금 오래된 브라우저(2022년 이전)에는 없는 기능을 채웁니다.
AbortSignal.timeout ??= (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };

export const $ = (sel, root = document) => root.querySelector(sel);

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

// 제목 글꼴은 화면을 먼저 보여 준 뒤에 받습니다. 화면에 나온 글자가 든 조각만 내려받습니다.
document.head.append(el('link', { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Gowun+Batang:wght@700&display=swap' }));

// ---------- 로그인 정보 ----------
// 같은 github.io 주소를 쓰는 다른 사이트(더불어숲 등)와 섞이지 않도록 이름을 따로 씁니다.
// 자동 접속을 고르면 이 기기에, 아니면 창을 닫을 때까지만 보관합니다.
const KEY = 'seveneleven-token', HOME = 'seveneleven-home', ADMIN = 'seveneleven-admin';
export const session = {
  get token() { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; },
  save(token, keep) { this.clear(); (keep ? localStorage : sessionStorage).setItem(KEY, token); },
  clear() { for (const s of [localStorage, sessionStorage]) { s.removeItem(KEY); s.removeItem(HOME); } },
  // 화면을 바로 보여 주려고 마지막 내용을 보관합니다. 로그인 정보와 같은 곳에 두므로, 자동 접속이 아니면 창을 닫을 때 사라집니다.
  get store() { return sessionStorage.getItem(KEY) ? sessionStorage : localStorage; },
  get lastHome() { try { const v = JSON.parse(this.store.getItem(HOME)); return v?.data ? v : null; } catch { return null; } },
  saveHome(data) { try { if (this.token) this.store.setItem(HOME, JSON.stringify({ at: Date.now(), data })); } catch { /* 저장 공간이 부족하면 건너뜁니다 */ } },
};
export const admin = {
  get token() { return sessionStorage.getItem(ADMIN) || ''; },
  set token(v) { if (v) sessionStorage.setItem(ADMIN, v); else sessionStorage.removeItem(ADMIN); },
};
export const preview = new URLSearchParams(location.search).get('preview') === '1';
const onAdminPage = /\/admin(\.html)?$/.test(location.pathname);

function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? '아이폰' : /iPad/.test(ua) ? '아이패드' : /Android/.test(ua) ? '안드로이드' : /Windows/.test(ua) ? 'Windows PC' : /Mac OS/.test(ua) ? 'Mac' : '기타 기기';
  const app = /KAKAOTALK/i.test(ua) ? '카카오톡' : /Edg\//.test(ua) ? 'Edge' : /Whale\//.test(ua) ? '웨일' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : /Firefox/.test(ua) ? 'Firefox' : '브라우저';
  return `${os} · ${app}`;
}

// ---------- 서버 요청 ----------
const READS = new Set(['home', 'admin/state', 'admin/users', 'admin/logs', 'admin/claude']);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function api(path, body = {}) {
  if (!SERVER) throw Object.assign(new Error('아직 설정이 끝나지 않았습니다. config.js에 구글 웹 앱 주소를 넣어 주세요.'), { status: 503 });
  const action = path.replace('/api/', ''), useAdmin = preview || onAdminPage;
  const payload = JSON.stringify({ action, body: { ...body, ...(preview ? { preview: true } : {}), ...(/login$/.test(action) ? { device: deviceName() } : {}) }, ...(useAdmin ? { admin: admin.token } : { token: session.token }) });
  // 구글 서버가 잠깐 바쁠 때를 대비해, 내용을 바꾸지 않는 요청만 다시 시도합니다.
  for (let left = READS.has(action) ? 2 : 0; ; left--) {
    let data;
    try {
      const res = await fetch(SERVER, { method: 'POST', body: payload, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(READS.has(action) ? 60000 : 330000) });
      data = await res.json();
    } catch {
      if (left > 0) { await wait(600 + Math.random() * 1200); continue; }
      throw Object.assign(new Error(READS.has(action) ? '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.' : '처리 결과를 확인하지 못했습니다. 화면을 새로 고쳐 확인해 주세요.'), { status: 0 });
    }
    if (data.error) throw Object.assign(new Error(data.error), { status: data.status });
    return data;
  }
}

let toastTimer;
export function toast(message) {
  $('.toast')?.remove();
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(el('div', { class: 'toast', role: 'status' }, message)); // 열린 창이 있으면 그 위에 보이게 합니다
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('.toast')?.remove(), 4000);
}

export function dialog(title, content, { wide, onclose } = {}) {
  const d = el('dialog', { class: wide ? 'wide' : null }, el('h2', {}, title), content);
  d.addEventListener('close', () => { const t = d.querySelector('.toast'); if (t) document.body.append(t); d.remove(); onclose?.(); });
  document.body.append(d);
  d.showModal();
  return d;
}

// 휴대전화 홈 화면에 앱으로 설치할 수 있을 때만 '앱 설치' 버튼을 보여 줍니다. 이미 설치했거나 지원하지 않는 브라우저에는 나오지 않습니다.
if (!onAdminPage) {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    $('.install')?.remove();
    const b = el('button', { type: 'button', class: 'btn small install', onclick: () => { b.remove(); e.prompt(); } }, '앱 설치');
    ($('.menu') || $('.gate-box'))?.append(b);
  });
  window.addEventListener('appinstalled', () => { $('.install')?.remove(); toast('앱을 설치했습니다. 홈 화면에서 열 수 있습니다.'); });
}

// 메인과 Plan 화면의 '내 계정'
export function setupAccount(me) {
  const button = $('#account');
  button.textContent = me.name;
  if (preview) { button.disabled = true; $('.admin-link').hidden = true; for (const a of document.querySelectorAll('a[data-page]')) a.href += '?preview=1'; return; }
  button.onclick = () => {
    const error = el('p', { class: 'error', role: 'alert', hidden: true }), submit = el('button', { class: 'btn main' }, 'PIN 바꾸기');
    const pin = (label, name, auto) => el('label', { class: 'field' }, el('span', {}, label), el('input', { name, class: 'pin', type: 'password', inputmode: 'numeric', maxlength: 6, pattern: '\\d{6}', required: true, autocomplete: auto }));
    const form = el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const f = new FormData(form);
        error.hidden = true;
        submit.disabled = true;
        try {
          if (f.get('newPin') !== f.get('again')) throw new Error('새 PIN이 서로 다릅니다.');
          await api('/api/pin', { pin: f.get('pin'), newPin: f.get('newPin') });
          d.close();
          toast('PIN을 바꿨습니다. 다른 기기에서는 다시 로그인해야 합니다.');
        } catch (err) { error.textContent = err.message; error.hidden = false; } finally { submit.disabled = false; }
      },
    },
    el('p', { class: 'hint' }, 'PIN을 바꾸면 다른 기기의 자동 접속이 모두 해제됩니다.'),
    pin('현재 PIN', 'pin', 'current-password'), pin('새 PIN', 'newPin', 'new-password'), pin('새 PIN 다시 입력', 'again', 'new-password'), error,
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'btn danger left', onclick: async () => { try { await api('/api/logout'); session.clear(); location.href = 'login.html'; } catch (err) { toast(err.message); } } }, '이 기기에서 로그아웃'),
      el('button', { type: 'button', class: 'btn', onclick: () => d.close() }, '닫기'), submit));
    const d = dialog(`${me.name} 님`, form);
  };
}

async function loadView(path) {
  const leave = () => { if (preview) admin.token = ''; else session.clear(); location.replace(preview ? 'admin.html' : 'login.html'); return new Promise(() => {}); };
  if (!(preview ? admin.token : session.token)) return leave();
  try { return await api(path); } catch (e) {
    if (e.status === 401) return leave();
    throw e;
  }
}

// 메인과 Plan은 같은 내용을 씁니다. 지난번 내용을 먼저 보여 주고, 새 내용이 있으면 바꿉니다.
// 받은 지 1분이 안 됐으면 서버에 다시 묻지 않습니다. 새로 고침을 누르면 언제나 새로 받습니다.
const FRESH_MS = 60000;
export async function showHome(show, again) {
  if (!again && !preview) { // 화면을 10분 넘게 두었다가 돌아오면 새 내용을 받습니다
    let left = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) left = Date.now();
      else if (left && Date.now() - left > 600000 && !$('dialog[open]')) { left = 0; showHome(show, true); }
    });
  }
  const last = preview ? null : session.lastHome;
  if (last && !again) {
    show(last.data);
    const reloaded = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    if (!reloaded && Math.abs(Date.now() - last.at) < FRESH_MS) return;
  }
  try {
    const data = await loadView('/api/home');
    if (again || JSON.stringify(data) !== JSON.stringify(last?.data)) show(data);
    if (!preview) session.saveHome(data);
  } catch (e) {
    if (!last) { $('#empty').textContent = e.message; $('#empty').hidden = false; } else toast('서버에 연결하지 못해 지난번 내용을 보여 드립니다.');
  }
}
