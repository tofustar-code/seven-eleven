import { $, admin, api, dialog, el, lastDay, logo, period, toast } from './common.js';

const app = $('#app');
const newId = () => crypto.randomUUID().slice(0, 8);
const when = (ms) => (ms ? new Date(ms).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-');
let state, tab = 'sites', dirty = false, saving = Promise.resolve();

// 30분이 지나 로그아웃되면 어디서든 로그인 화면으로 돌아갑니다.
async function call(path, body) {
  try { return await api(path, body); } catch (e) {
    if (e.status === 401 && path !== '/api/admin/login') { document.querySelectorAll('dialog').forEach((d) => d.close()); admin.token = ''; showLogin(state ? '시간이 지나 로그아웃되었습니다. 다시 로그인해 주세요.' : ''); state = null; }
    throw e;
  }
}
const attempt = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
// 처리하는 동안 버튼을 잠가 두 번 눌리지 않게 하고, 진행 중임을 보여 줍니다.
const button = (label, onclick, cls = '') => el('button', { type: 'button', class: `btn ${cls}`, onclick: async (e) => {
  const b = e.currentTarget, work = onclick(e);
  if (!work?.then) return;
  b.disabled = true; b.classList.add('busy');
  try { await work; } finally { b.disabled = false; b.classList.remove('busy'); }
} }, label);

// ---------- 로그인 ----------
function showLogin(message = '') {
  document.body.className = 'gate';
  const error = el('p', { class: 'error', role: 'alert', hidden: !message }, message);
  const input = el('input', { type: 'password', name: 'password', autocomplete: 'current-password', required: true });
  app.replaceChildren(el('main', { class: 'gate-box' },
    logo(),
    el('p', { class: 'school' }, '관리자 화면'),
    el('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        const submit = e.target.querySelector('button');
        submit.disabled = true; submit.textContent = '확인하는 중…';
        try { const res = await api('/api/admin/login', { password: input.value }); admin.token = res.admin; await start(res.state); } catch (err) { error.textContent = err.message; error.hidden = false; } finally { submit.disabled = false; submit.textContent = '들어가기'; }
      },
    }, el('label', { class: 'field' }, el('span', {}, '관리자 비밀번호'), input), error, el('button', { class: 'btn main' }, '들어가기'))));
  input.focus();
}

// ---------- 틀 ----------
const TABS = { sites: ['웹페이지 관리', sitesTab], screen: ['메인 화면', screenTab], plans: ['Plan', plansTab], studio: ['이미지 제작', studioTab], users: ['회원', usersTab], logs: ['접속 기록', logsTab], claude: ['Claude', claudeTab], backup: ['백업·되돌리기', backupTab] };
// 저장하지 못한 채 로그아웃되면 이 창에 잠시 두었다가, 다시 로그인하면 이어서 저장합니다.
const LEFT = 'seveneleven-unsaved';
async function start(given) {
  state = given || await call('/api/admin/state');
  dirty = state.changed;
  let left = null;
  try { left = JSON.parse(sessionStorage.getItem(LEFT)); } catch { /* 없음 */ }
  sessionStorage.removeItem(LEFT);
  if (left && left.rev === state.rev) { state.content = left.content; setTimeout(() => { save(); toast('로그아웃되기 전에 바꾼 내용을 이어서 저장했습니다.'); }); }
  document.body.className = '';
  app.replaceChildren(
    el('header', { class: 'top' }, el('div', { class: 'top-in' },
      el('a', { class: 'logo', href: 'admin.html' }, logo()), el('strong', {}, '관리자'),
      el('nav', {}, el('a', { href: 'index.html', target: '_blank' }, '회원 화면'), el('button', { type: 'button', onclick: attempt(async () => { await saving; await api('/api/admin/logout', {}); admin.token = ''; state = null; showLogin(); }) }, '로그아웃')))),
    el('main', { class: 'wrap' }, el('div', { class: 'tabs', role: 'tablist' }, Object.entries(TABS).map(([k, [name]]) => el('button', { type: 'button', role: 'tab', 'data-tab': k, onclick: () => openTab(k) }, name))), el('div', { id: 'view' })));
  openTab(tab);
}
function openTab(name) {
  tab = name;
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', b.dataset.tab === name);
  $('#view').replaceChildren(el('p', { class: 'empty' }, '불러오는 중입니다…'));
  attempt(TABS[name][1])();
}
const redraw = () => TABS[tab][1]();

// ---------- 저장과 게시 ----------
// 바꾸면 바로 '작업본'에 저장되고, 게시를 눌러야 회원 화면에 나갑니다.
function save() {
  dirty = true;
  const content = structuredClone(state.content);
  saving = saving.then(async () => {
    if (!state) { // 앞의 저장에서 로그아웃됐으면 더 나중 내용으로 바꿔 둡니다
      try { const left = JSON.parse(sessionStorage.getItem(LEFT)); if (left) sessionStorage.setItem(LEFT, JSON.stringify({ rev: left.rev, content })); } catch { /* 저장 공간 부족 */ }
      return;
    }
    const rev = state.rev;
    try { state.rev = (await call('/api/admin/draft', { content, rev })).rev; } catch (e) {
      if (e.status === 401) { try { sessionStorage.setItem(LEFT, JSON.stringify({ rev, content })); } catch { /* 저장 공간 부족 */ } return; }
      if (!e.status || e.status >= 500) try { // 연결이 끊겼으면 저장됐는지 확인하고, 안 됐으면 한 번 더 저장합니다
        const now = (await call('/api/admin/state')).rev;
        if (now === rev + 1) { state.rev = now; return; }
        if (now === rev) { state.rev = (await call('/api/admin/draft', { content, rev })).rev; return; }
      } catch { /* 아래에서 안내 */ }
      toast(e.message);
      await start().catch(() => toast('저장하지 못했습니다. 인터넷 연결을 확인하고 새로 고쳐 주세요.'));
    }
  });
  redraw();
  return saving;
}
function bar() {
  return el('div', { class: 'bar' },
    el('span', { class: `state ${dirty ? 'dirty' : ''}` }, dirty ? '아직 게시하지 않은 변경 내용이 있습니다' : '회원 화면과 같은 상태입니다'),
    button('미리보기', openPreview),
    publishButton());
}
function publishButton() {
  const b = button('게시', attempt(async () => { await saving; await start((await call('/api/admin/publish', { rev: state.rev })).state); toast('회원 화면에 게시했습니다.'); }), 'main');
  b.disabled = !dirty;
  return b;
}
const openPreview = attempt(async () => {
  await saving;
  const box = el('div', { class: 'preview' }, el('iframe', { src: `${{ plans: 'plan', studio: 'studio' }[tab] || 'index'}.html?preview=1`, title: '미리보기' }));
  const d = dialog('미리보기', el('div', {}, box, el('div', { class: 'actions' },
    button('PC', () => box.classList.remove('phone')), button('휴대전화', () => box.classList.add('phone')), button('닫기', () => d.close(), 'main'))));
  d.style.width = 'min(1200px, calc(100vw - 32px))';
});

// ---------- 공통 입력 창 ----------
function field(label, name, value = '', props = {}, hint) {
  const { options, ...rest } = props;
  const input = options ? el('select', { name }, options.map(([v, t]) => el('option', { value: v, selected: v === value }, t))) : el('input', { name, value, ...rest });
  return el('label', { class: 'field' }, el('span', {}, label), input, hint && el('small', {}, hint));
}
const tick = (label, name, checked) => el('label', { class: 'check' }, el('input', { type: 'checkbox', name, checked }), el('span', {}, label));
function editor(title, fields, onsave, ondelete) {
  const error = el('p', { class: 'error', role: 'alert', hidden: true });
  const form = el('form', {
    onsubmit: async (e) => {
      e.preventDefault();
      try { await onsave(Object.fromEntries(new FormData(form))); d.close(); } catch (err) { error.textContent = err.message; error.hidden = false; }
    },
  }, fields, error, el('div', { class: 'actions' },
    ondelete && button('삭제', () => { if (confirm('삭제할까요?')) { ondelete(); d.close(); } }, 'danger left'), button('취소', () => d.close()), el('button', { class: 'btn main' }, '확인')));
  const d = dialog(title, form);
  return d;
}
function checkUrl(v, required) {
  if (!v && !required) return '';
  try { const u = new URL(v); if (/^https?:$/.test(u.protocol)) return v; } catch { /* 아래에서 안내 */ }
  throw new Error('https://로 시작하는 주소를 입력해 주세요.');
}
const move = (arr, i, step) => { const j = i + step; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; save(); };
const arrows = (arr, i, name) => [
  el('button', { type: 'button', class: 'icon', 'aria-label': `${name} 위로`, onclick: () => move(arr, i, -1) }, '▲'),
  el('button', { type: 'button', class: 'icon', 'aria-label': `${name} 아래로`, onclick: () => move(arr, i, 1) }, '▼')];

// ---------- 웹페이지 관리 ----------
// GitHub Pages로 만든 페이지만 모아 화면, 관리자, 저장소로 바로 갑니다. 회원 화면에서 숨긴 링크도 나옵니다.
function repoOf(url) {
  try {
    const u = new URL(url), owner = /^([\w-]+)\.github\.io$/i.exec(u.hostname)?.[1], name = u.pathname.split('/')[1];
    return owner && name ? `https://github.com/${owner}/${name}` : '';
  } catch { return ''; }
}
const isAdminLink = (l) => /관리자$/.test(l.name);
// 직접 만든 페이지가 실제로 열리는지 확인합니다. 같은 주소(github.io)의 페이지라 이 화면에서 바로 물어볼 수 있습니다.
const health = new Map(); // 주소 -> 열리면 true, 없는 페이지면 false
async function checkSites() {
  const urls = [...new Set(state.content.groups.flatMap((g) => g.links).map((l) => l.url).filter((u) => { try { return new URL(u).origin === location.origin; } catch { return false; } }))];
  const waiting = [...urls];
  let unknown = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let u; (u = waiting.pop());) {
      try { health.set(u, (await fetch(u, { method: 'HEAD', cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(15000) })).ok); } catch { health.delete(u); unknown++; }
    }
  }));
  if (tab === 'sites') sitesTab();
  const bad = urls.filter((u) => health.get(u) === false).length;
  toast(bad ? `열리지 않는 링크가 ${bad}개 있습니다.` : unknown ? `${unknown}개는 확인하지 못했습니다. 인터넷 연결을 확인해 주세요.` : `링크 ${urls.length}개가 모두 열립니다.`);
}
function sitesTab() {
  const groups = state.content.groups.filter((g) => g.id !== 'fav');
  const all = groups.flatMap((g) => g.links), admins = all.filter((l) => repoOf(l.url) && isAdminLink(l));
  const go = (label, href, cls = '') => el('a', { class: `btn small ${cls}`, href, target: '_blank', rel: 'noopener noreferrer' }, label);
  const row = (g, l) => {
    const repo = repoOf(l.url), manage = admins.find((a) => repoOf(a.url) === repo);
    return el('div', { class: `row site ${l.hidden ? 'off' : ''}` },
      el('button', { type: 'button', class: 'open', onclick: () => editLink(g, l) }, l.name, l.hidden && el('small', {}, '회원 화면에서 숨김'), (health.get(l.url) === false || (manage && health.get(manage.url) === false)) && el('small', { class: 'broken' }, health.get(l.url) === false ? '페이지가 열리지 않습니다' : '관리자 페이지가 열리지 않습니다')),
      go('열기', l.url), manage && go('관리자', manage.url, 'main'), go('저장소', repo));
  };
  const parts = groups.map((g) => [g, g.links.filter((l) => repoOf(l.url) && !isAdminLink(l))]).filter(([, links]) => links.length);
  $('#view').replaceChildren(bar(),
    el('p', { class: 'hint' }, '직접 만든 웹페이지를 분류별로 모았습니다. 이름을 누르면 이름, 주소, 분류를 바꿀 수 있습니다.'),
    el('div', { class: 'check-links', hidden: !parts.length }, button('링크 점검', checkSites, 'small')),
    parts.length ? el('div', {}, parts.map(([g, links]) => el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, g.name)), links.map((l) => row(g, l)))))
      : el('p', { class: 'empty' }, '등록된 웹페이지가 없습니다.'));
}

// ---------- 메인 화면 ----------
let dragged = null;
function dropZone(node, ondrop) {
  node.addEventListener('dragover', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); node.classList.add('over'); } });
  node.addEventListener('dragleave', () => node.classList.remove('over'));
  node.addEventListener('drop', (e) => {
    if (!dragged) return;
    e.preventDefault(); e.stopPropagation();
    const { from, link } = dragged;
    dragged = null;
    ondrop(from, link);
    save();
  });
  return node;
}
function linkRow(group, link, i) {
  const row = el('div', { class: `row ${link.hidden ? 'off' : ''}`, draggable: 'true' },
    el('button', { type: 'button', class: 'open', onclick: () => editLink(group, link) }, link.name, link.hidden && el('small', {}, '숨김')), arrows(group.links, i, link.name));
  row.addEventListener('dragstart', (e) => { dragged = { from: group, link }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', link.name); });
  row.addEventListener('dragend', () => { dragged = null; document.querySelectorAll('.over').forEach((n) => n.classList.remove('over')); });
  return dropZone(row, (from, moving) => {
    if (moving === link) return;
    from.links.splice(from.links.indexOf(moving), 1);
    group.links.splice(group.links.indexOf(link), 0, moving);
  });
}
function editLink(group, link) {
  const groups = state.content.groups;
  editor(link ? '링크 수정' : '링크 추가', [
    field('이름', 'name', link?.name, { required: true, maxlength: 50 }, '"상위 페이지 > 하위 페이지"로 적으면 같은 묶음의 상위 페이지 아래에 놓입니다.'),
    field('주소', 'url', link?.url, { type: 'url', required: true, placeholder: 'https://' }),
    field('묶음', 'group', group.id, { options: groups.map((g) => [g.id, g.name]) }),
    tick('"새로 바뀜" 표시를 7일간 붙이기', 'mark', !link), tick('회원 화면에서 숨기기', 'hidden', link?.hidden),
  ], (f) => {
    const url = checkUrl(f.url.trim(), true), target = groups.find((g) => g.id === f.group);
    const next = { id: link?.id || newId(), name: f.name.trim(), url, hidden: !!f.hidden, updated: f.mark ? state.today : link?.updated || '' };
    if (!next.name) throw new Error('이름을 입력해 주세요.');
    if (link && target === group) group.links[group.links.indexOf(link)] = next;
    else { if (link) group.links.splice(group.links.indexOf(link), 1); target.links.push(next); }
    save();
  }, link && (() => { group.links.splice(group.links.indexOf(link), 1); save(); }));
}
function editGroup(group) {
  editor(group ? '묶음 수정' : '묶음 추가', [field('묶음 이름', 'name', group?.name, { required: true, maxlength: 30 })], (f) => {
    if (group) group.name = f.name.trim(); else state.content.groups.push({ id: newId(), name: f.name.trim(), links: [] });
    save();
  });
}
function deleteGroup(group) {
  const n = group.links.length;
  if (!confirm(`'${group.name}' 묶음을 삭제할까요?${n ? `\n안에 있는 링크 ${n}개도 함께 삭제됩니다. 남길 링크는 먼저 다른 묶음으로 옮겨 주세요.` : ''}\n게시하기 전까지 회원 화면은 그대로입니다.`)) return;
  state.content.groups.splice(state.content.groups.indexOf(group), 1);
  save();
}
function editNotice(n) {
  const arr = state.content.notices;
  editor(n ? '공지 수정' : '공지 추가', [
    field('제목', 'title', n?.title, { required: true, maxlength: 100 }),
    field('주소(선택)', 'url', n?.url, { type: 'url', placeholder: 'https://' }),
    field('게시 시작일(선택)', 'start', n?.start, { type: 'date' }),
    field('게시 종료일(선택)', 'end', n?.end, { type: 'date' }, '종료일이 지나면 자동으로 내려갑니다.'),
  ], (f) => {
    if (f.start && f.end && f.start > f.end) throw new Error('종료일이 시작일보다 빠릅니다.');
    const next = { id: n?.id || newId(), title: f.title.trim(), url: checkUrl(f.url.trim()), start: f.start, end: f.end };
    if (n) arr[arr.indexOf(n)] = next; else arr.unshift(next);
    save();
  }, n && (() => { arr.splice(arr.indexOf(n), 1); save(); }));
}
function noticeState(n) {
  if (n.end && n.end < state.today) return '게시 종료';
  if (n.start && n.start > state.today) return `${n.start} 게시 예정`;
  return n.end ? `${n.end}까지 게시` : '계속 게시';
}
function screenTab() {
  const c = state.content;
  $('#view').replaceChildren(bar(),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '공지'), button('공지 추가', () => editNotice(), 'small')),
      c.notices.length ? c.notices.map((n, i) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => editNotice(n) }, n.title, el('small', {}, noticeState(n))), arrows(c.notices, i, n.title))) : el('p', { class: 'hint' }, '등록된 공지가 없습니다.')),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '상단 문구'), button('수정', () => editor('상단 문구 수정', [field('문구', 'greeting', c.greeting, { maxlength: 100 }, '비워 두면 표시하지 않습니다.')], (f) => { c.greeting = f.greeting.trim(); save(); }), 'small')), el('p', { class: 'hint' }, c.greeting || '표시하지 않음')),
    el('div', { class: 'panel-head' }, el('h2', {}, '링크 묶음'), button('묶음 추가', () => editGroup(), 'small')),
    el('p', { class: 'hint' }, '이름을 누르면 수정하고, 끌어 놓으면 순서나 묶음이 바뀝니다.'),
    el('div', { class: 'edit-groups' }, c.groups.map((g, i) => dropZone(el('section', { class: 'panel' },
      el('div', { class: 'panel-head' }, el('h3', {}, g.name), arrows(c.groups, i, g.name), button('이름', () => editGroup(g), 'small'), button('링크 추가', () => editLink(g), 'small'), button('삭제', () => deleteGroup(g), 'small danger')),
      g.links.map((l, j) => linkRow(g, l, j))), (from, moving) => { from.links.splice(from.links.indexOf(moving), 1); g.links.push(moving); }))));
}

// ---------- Plan ----------
function editPlan(p) {
  const arr = state.content.plans;
  editor(p ? 'Plan 수정' : 'Plan 추가', [
    field('이름', 'title', p?.title, { required: true, maxlength: 60 }),
    field('시작일', 'start', p?.start, { type: 'date', required: true }),
    field('종료일(선택)', 'end', p?.end, { type: 'date' }, '하루짜리 계획이면 비워 두세요.'),
    el('label', { class: 'field' }, el('span', {}, '내용(선택)'), el('textarea', { name: 'note', rows: 4, maxlength: 500, value: p?.note || '' })),
    field('주소(선택)', 'url', p?.url, { type: 'url', placeholder: 'https://' }),
    tick('회원 화면에서 숨기기', 'hidden', p?.hidden),
  ], (f) => {
    if (f.end && f.end < f.start) throw new Error('종료일이 시작일보다 빠릅니다.');
    const next = { id: p?.id || newId(), title: f.title.trim(), start: f.start, end: f.end, note: f.note.trim(), url: checkUrl(f.url.trim()), hidden: !!f.hidden };
    if (!next.title) throw new Error('이름을 입력해 주세요.');
    if (p) arr[arr.indexOf(p)] = next; else arr.push(next);
    save();
  }, p && (() => { arr.splice(arr.indexOf(p), 1); save(); }));
}
function plansTab() {
  const sorted = [...state.content.plans].sort((a, b) => b.start.localeCompare(a.start));
  const step = (p) => (lastDay(p) < state.today ? '지난 계획' : p.start > state.today ? '예정' : '진행 중');
  $('#view').replaceChildren(bar(), el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, 'Plan'), button('Plan 추가', () => editPlan(), 'small')),
    el('p', { class: 'hint' }, '날짜에 따라 진행 중, 예정, 지난 계획으로 자동 분류됩니다.'),
    sorted.length ? sorted.map((p) => el('div', { class: `row ${p.hidden ? 'off' : ''}` }, el('button', { type: 'button', class: 'open', onclick: () => editPlan(p) }, p.title,
      el('small', {}, `${period(p)} · ${step(p)}${p.hidden ? ' · 숨김' : ''}`)))) : el('p', { class: 'hint' }, '등록된 Plan이 없습니다.')));
}

// ---------- 이미지 제작 ----------
// 고친 적이 없으면 처음부터 들어 있던 그림 방식을 보여 주고, 처음 고칠 때 전체를 작업본에 옮겨 담습니다.
let basic = [];
const styles = () => (state.content.prompts?.length ? state.content.prompts : (state.content.prompts = structuredClone(basic)));
function editStyle(id) {
  const p = (state.content.prompts?.length ? state.content.prompts : basic).find((x) => x.id === id);
  editor(p ? '그림 방식 수정' : '그림 방식 추가', [
    field('이름', 'name', p?.name, { required: true, maxlength: 30 }), field('짧은 설명', 'hint', p?.hint, { maxlength: 60 }),
    el('label', { class: 'field' }, el('span', {}, '명령문'), el('textarea', { name: 'text', rows: 14, maxlength: 6000, required: true, value: p?.text || '' }), el('small', {}, '그림 비율과 추가 요청은 회원이 고른 대로 뒤에 붙습니다.')),
    tick('회원 화면에서 숨기기', 'hidden', p?.hidden),
  ], (f) => {
    const next = { id: p?.id || newId(), name: f.name.trim(), hint: f.hint.trim(), text: f.text.trim(), hidden: !!f.hidden };
    if (!next.name || !next.text) throw new Error('이름과 명령문을 입력해 주세요.');
    const arr = styles(), i = arr.findIndex((x) => x.id === next.id);
    if (i < 0) arr.push(next); else arr[i] = next;
    save();
  }, p && (() => { const arr = styles(); if (arr.length < 2) return toast('그림 방식은 하나 이상 있어야 합니다.'); arr.splice(arr.findIndex((x) => x.id === id), 1); save(); }));
}
async function studioTab() {
  if (!(state.version >= 2)) return $('#view').replaceChildren(el('p', { class: 'empty' }, '구글 서버 코드가 예전 것입니다. 새 Code.gs를 붙여 넣고 새 버전으로 배포하면 쓸 수 있습니다.'));
  if (!basic.length) basic = (await import('./prompts.js')).PROMPTS;
  if (tab !== 'studio') return;
  const own = Boolean(state.content.prompts?.length), arr = own ? state.content.prompts : basic;
  const shift = (i, step) => { if (arr[i + step]) move(styles(), i, step); };
  $('#view').replaceChildren(bar(), el('section', { class: 'panel' },
    el('div', { class: 'panel-head' }, el('h2', {}, '그림 방식과 명령문'), button('그림 방식 추가', () => editStyle(), 'small'),
      own && button('처음 상태로', () => { if (confirm('고친 그림 방식을 모두 버리고 처음 상태로 되돌릴까요? 게시하기 전까지 회원 화면은 그대로입니다.')) { state.content.prompts = []; save(); } }, 'small danger')),
    el('p', { class: 'hint' }, '이미지 제작 화면에 이 순서대로 나옵니다. Plan 포스터는 등록된 Plan이 있으면 맨 뒤에 자동으로 붙습니다.'),
    arr.map((p, i) => el('div', { class: `row ${p.hidden ? 'off' : ''}` }, el('button', { type: 'button', class: 'open', onclick: () => editStyle(p.id) }, p.name, el('small', {}, [p.hint, p.hidden && '숨김'].filter(Boolean).join(' · '))),
      el('button', { type: 'button', class: 'icon', 'aria-label': `${p.name} 위로`, onclick: () => shift(i, -1) }, '▲'), el('button', { type: 'button', class: 'icon', 'aria-label': `${p.name} 아래로`, onclick: () => shift(i, 1) }, '▼')))));
}

// ---------- 회원 ----------
// 임시 PIN은 서버에 암호값으로만 남으므로, 방금 발급한 것만 이 창이 열려 있는 동안 기억합니다.
const fresh = new Map();
const siteUrl = new URL('.', location.href).href;
// QR코드는 안내장을 처음 열 때 한 번만 만들고, 그 뒤에는 복사해서 씁니다.
let qrCode = null;
async function readyQr() { qrCode ??= (await import('./qr.js')).qrSvg(siteUrl); }
const qr = () => qrCode.cloneNode(true);
function slip(p) {
  return el('section', { class: 'slip' },
    logo(),
    el('p', { class: 'slip-title' }, '7even-11even 접속 안내'),
    el('dl', {}, el('div', {}, el('dt', {}, '성명'), el('dd', {}, p.name)), el('div', {}, el('dt', {}, '임시 PIN'), el('dd', { class: 'pin-big' }, p.pin))),
    qr(), el('p', { class: 'slip-url' }, siteUrl),
    el('ol', {}, el('li', {}, '휴대전화 카메라로 QR코드를 찍거나 위 주소를 엽니다.'), el('li', {}, '성명과 임시 PIN을 입력합니다.'), el('li', {}, '앞으로 쓸 PIN 6자리를 새로 정합니다.')),
    el('p', { class: 'hint' }, '받은 날부터 14일 안에 접속해 주세요. 접속한 뒤에는 이 안내장을 폐기해 주세요.'));
}
// A4 한 장에 8명씩 잘라 쓰는 작은 카드
const card = (p) => el('section', { class: 'card' }, el('div', { class: 'card-text' },
  el('strong', {}, '7even-11even 접속 안내'), el('small', {}, '성명'), el('b', {}, p.name), el('small', {}, '임시 PIN'), el('b', { class: 'pin-big' }, p.pin),
  el('p', {}, 'QR코드로 접속해 성명과 임시 PIN을 넣고, 새 PIN을 정하세요. 14일 안에 접속하고 이 카드는 폐기해 주세요.')),
el('div', { class: 'card-code' }, qr(), el('small', {}, siteUrl)));
function cardSheets(people) {
  const sheets = [];
  for (let i = 0; i < people.length; i += 8) sheets.push(el('div', { class: 'sheet' }, people.slice(i, i + 8).map(card)));
  return sheets;
}
async function printSlips(people, cards = false) {
  await readyQr();
  $('.print-area')?.remove();
  const area = el('div', { class: 'print-area' }, cards ? cardSheets(people) : people.map(slip));
  document.body.append(area);
  document.body.classList.add('printing');
  window.addEventListener('afterprint', () => { area.remove(); document.body.classList.remove('printing'); }, { once: true });
  window.print();
}
async function showSlip(p) {
  await readyQr();
  const d = dialog('접속 안내장', el('div', {}, slip(p),
    el('div', { class: 'actions' }, button('닫기', () => d.close()), button('인쇄', attempt(() => printSlips([p])), 'main'))));
}
const knownPin = (u) => (u.waiting && !u.expired && fresh.get(u.id)) || '';

// 여러 명을 골라 한 번에 출력합니다. 다시 볼 수 없는 임시 PIN은 출력할 때 새로 발급합니다.
async function printMany() {
  const users = (await call('/api/admin/users')).users.filter((u) => u.active).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  if (!users.length) throw new Error('출력할 회원이 없습니다. 먼저 회원을 등록해 주세요.');
  let busy = false;
  const boxes = users.map((u) => el('input', { type: 'checkbox', checked: u.waiting, onchange: () => update() }));
  const layout = el('select', {}, el('option', { value: 'cards' }, 'A4 한 장에 8명씩(잘라서 전달)'), el('option', { value: 'slips' }, '한 사람당 한 장씩'));
  const note = el('p', { class: 'hint', role: 'status' }), go = button('출력', attempt(run), 'main'), close = button('닫기', () => d.close());
  const pick = (test) => () => { users.forEach((u, i) => { boxes[i].checked = test(u); }); update(); };
  const tools = [button('첫 로그인 전만', pick((u) => u.waiting), 'small'), button('모두 선택', pick(() => true), 'small'), button('모두 해제', pick(() => false), 'small')];
  const chosen = () => users.filter((u, i) => boxes[i].checked);
  function update() {
    const all = chosen(), renew = all.filter((u) => !knownPin(u)), using = renew.filter((u) => !u.waiting);
    go.textContent = `${all.length}명 출력`;
    go.disabled = busy || !all.length;
    note.textContent = !renew.length ? (all.length ? '방금 발급한 임시 PIN으로 바로 출력합니다.' : '출력할 회원을 선택해 주세요.')
      : `${renew.length}명은 임시 PIN을 새로 발급합니다. 전에 전달한 임시 PIN은 쓸 수 없습니다.${using.length ? ` 이미 사용 중인 ${using.length}명은 지금 PIN이 지워지고 로그아웃됩니다.` : ''}`;
  }
  async function run() {
    const all = chosen(), renew = all.filter((u) => !knownPin(u));
    if (renew.length && !confirm(`${note.textContent}\n계속할까요?`)) return;
    busy = true;
    let failed = '', updated;
    [...boxes, ...tools, layout, close, go].forEach((x) => { x.disabled = true; });
    try {
      if (renew.length) note.textContent = '임시 PIN을 발급하고 있습니다. 이 창을 닫지 마세요.';
      const many = renew.length > 1 && await call('/api/admin/users/reset', { ids: renew.map((u) => u.id) }).catch((e) => { if (e.status !== 404) throw e; }); // 404: 서버 코드가 예전 것
      if (many) {
        updated = many.users;
        for (const p of many.issued) fresh.set(p.id, p.pin);
        for (const u of renew) { u.waiting = true; u.expired = false; }
      } else for (const [i, u] of renew.entries()) {
        note.textContent = `임시 PIN을 발급하고 있습니다(${i + 1}/${renew.length}). 이 창을 닫지 마세요.`;
        fresh.set(u.id, (await call('/api/admin/users/action', { id: u.id, action: 'reset' })).issued[0].pin);
        u.waiting = true;
        u.expired = false;
      }
    } catch (e) {
      failed = `발급이 중간에 멈췄습니다. 출력을 다시 누르면 남은 사람부터 이어집니다. (${e.message})`;
    } finally {
      busy = false;
      [...boxes, ...tools, layout, close].forEach((x) => { x.disabled = false; });
      update();
      if (failed) note.textContent = failed;
      if (renew.length && state) attempt(usersTab)(updated);
    }
    if (failed) return;
    await printSlips(all.map((u) => ({ name: u.name, pin: knownPin(u) })), layout.value === 'cards');
  }
  const d = dialog('접속 안내장 한꺼번에 출력', el('div', {},
    el('div', { class: 'actions pick' }, tools),
    el('div', { class: 'people' }, users.map((u, i) => el('label', {}, boxes[i], el('span', {}, u.name), el('small', {}, u.waiting ? '첫 로그인 전' : '사용 중')))),
    el('label', { class: 'field' }, el('span', {}, '출력 모양'), layout), note,
    el('div', { class: 'actions' }, close, go)), { wide: true });
  d.addEventListener('cancel', (e) => { if (busy) e.preventDefault(); });
  update();
}
async function openSlip(u) {
  const known = knownPin(u);
  if (known) return showSlip({ name: u.name, pin: known });
  await readyQr(); // PIN을 바꾸기 전에 준비해, 안내장을 못 여는 일이 없게 합니다
  const why = u.waiting ? '전에 전달한 임시 PIN은 쓸 수 없게 됩니다.' : '지금 쓰는 PIN이 지워지고 모든 기기에서 로그아웃됩니다.';
  if (!confirm(`${u.name} 님의 임시 PIN을 새로 만들어 안내장을 출력할까요?\n${why}`)) return;
  const res = await call('/api/admin/users/action', { id: u.id, action: 'reset' }), { issued } = res;
  fresh.set(u.id, issued[0].pin);
  await showSlip(issued[0]);
  await usersTab(res.users);
}

function showPins(issued) {
  const lines = issued.map((p) => `${p.name}\t${p.pin}`).join('\n');
  const d = dialog('임시 PIN', el('div', {},
    el('p', { class: 'hint' }, '이 창을 닫으면 다시 볼 수 없습니다. 본인에게 직접 전달해 주세요. 14일 안에 첫 로그인을 해야 합니다.'),
    el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, '성명'), el('th', {}, '임시 PIN'), el('th', {}, ''))), el('tbody', {}, issued.map((p) => el('tr', {}, el('td', {}, p.name), el('td', { class: 'pin-big' }, p.pin), el('td', {}, button('안내장', attempt(() => showSlip(p)), 'small'))))))),
    el('div', { class: 'actions' }, button('복사', attempt(async () => { await navigator.clipboard.writeText(lines); toast('복사했습니다. 엑셀에 붙여 넣을 수 있습니다.'); })), button('목록 인쇄', () => window.print()), button('안내장 모두 인쇄', attempt(() => printSlips(issued, true))), button('닫기', () => { if (confirm('임시 PIN을 모두 옮겨 적었나요?')) d.close(); }, 'main'))), { wide: true });
  d.addEventListener('cancel', (e) => e.preventDefault());
}
function addUsers() {
  const area = el('textarea', { name: 'names', rows: 10, required: true, placeholder: '김하나\n이두리\n박세나(천안)' });
  editor('회원 등록', [
    el('label', { class: 'field' }, el('span', {}, '성명(한 줄에 한 명)'), area, el('small', {}, '동명이인은 "김하나(천안)"처럼 구분해 주세요. 로그인할 때도 같은 이름을 씁니다.')),
  ], async (f) => {
    const people = f.names.split('\n').map((s) => s.trim()).filter(Boolean).map((name) => ({ name }));
    const res = await call('/api/admin/users/add', { people }), { issued } = res;
    showPins(issued);
    const users = res.users || (await call('/api/admin/users')).users;
    for (const p of issued) { const u = users.find((x) => x.name === p.name); if (u) fresh.set(u.id, p.pin); }
    attempt(usersTab)(users);
  });
}
function manageUser(u) {
  const act = (action, question, done, extra) => attempt(async () => {
    if (question && !confirm(question)) return;
    const res = await call('/api/admin/users/action', { id: u.id, action, ...extra });
    d.close();
    if (res.issued) { fresh.set(u.id, res.issued[0].pin); showPins(res.issued); } else toast(done);
    await usersTab(res.users);
  });
  const d = dialog(u.name, el('div', {},
    el('p', { class: 'hint' }, `마지막 로그인 ${when(u.lastLogin)}`),
    el('div', { class: 'actions' },
      u.active && button('안내장 출력', attempt(async () => { d.close(); await openSlip(u); }), 'main'),
      u.locked && button('잠금 해제', act('unlock', '', '잠금을 풀었습니다.'), 'main'),
      button('PIN 초기화', act('reset', `${u.name} 님의 PIN을 초기화할까요? 모든 기기에서 로그아웃됩니다.`)),
      button('성명 수정', () => { d.close(); editor('회원 정보 수정', [field('성명', 'name', u.name, { required: true, maxlength: 30 })], async (f) => { attempt(usersTab)((await call('/api/admin/users/action', { id: u.id, action: 'edit', ...f })).users); }); }),
      u.active ? button('계정 중지', act('suspend', `${u.name} 님의 접속을 막을까요?`, '계정을 중지했습니다.'), 'danger') : button('계정 재개', act('activate', '', '계정을 다시 열었습니다.'), 'main')),
    el('div', { class: 'panel-head' }, el('h3', {}, `접속 중인 기기 ${u.devices.length}대`), u.devices.length > 0 && button('모두 로그아웃', act('logout', '모든 기기에서 로그아웃할까요?', '모든 기기에서 로그아웃했습니다.'), 'small')),
    u.devices.map((s) => el('div', { class: 'row' }, el('span', { class: 'open' }, s.device, el('small', {}, `${s.persistent ? '자동 접속' : '일반 접속'} · ${when(s.lastSeen)}`)), button('로그아웃', act('logoutDevice', '', '로그아웃했습니다.', { device: s.id }), 'small'))),
    el('div', { class: 'actions' },
      button('계정 삭제', act('delete', `${u.name} 님의 계정을 삭제할까요?\n모든 기기에서 바로 로그아웃되고 명단에서 사라집니다. 되돌릴 수 없습니다.${u.active ? '\n잠시만 막으려면 취소하고 "계정 중지"를 눌러 주세요.' : ''}`, `${u.name} 님의 계정을 삭제했습니다.`), 'danger left'),
      button('닫기', () => d.close()))));
}
// 받아 둔 명단이 있으면 먼저 보여 주고 뒤에서 새로 받습니다. given: 방금 서버가 함께 보내 준 명단
let lastUsers = null, usersTurn = 0;
async function usersTab(given) {
  const turn = ++usersTurn;
  if (!given && lastUsers && tab === 'users') drawUsers(lastUsers);
  const users = given || (await call('/api/admin/users')).users;
  if (turn !== usersTurn) return; // 그 사이 더 새로운 명단을 받았으면 늦게 온 것은 버립니다
  lastUsers = users;
  drawUsers(users);
}
function drawUsers(users) {
  users.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  if (tab !== 'users') return;
  const status = (u) => (!u.active ? ['중지', 'bad'] : u.locked ? ['잠김', 'bad'] : u.expired ? ['임시 PIN 만료', 'warn'] : u.waiting ? ['첫 로그인 전', 'warn'] : ['사용 중', '']);
  $('#view').replaceChildren(el('section', { class: 'panel' },
    el('div', { class: 'panel-head' }, el('h2', {}, `회원 ${users.length}명`), users.length > 0 && button('안내장 한꺼번에 출력', attempt(printMany)), button('회원 등록', addUsers, 'main')),
    el('p', { class: 'hint' }, '성명을 누르면 접속 안내장(성명, 임시 PIN, QR코드)을 출력할 수 있습니다.'),
    users.length ? el('div', { class: 'scroll' }, el('table', {},
      el('thead', {}, el('tr', {}, ['성명', '상태', '마지막 로그인', '기기', ''].map((h) => el('th', {}, h)))),
      el('tbody', {}, users.map((u) => { const [label, cls] = status(u); return el('tr', {}, el('td', {}, el('button', { type: 'button', class: 'name', onclick: () => manageUser(u) }, u.name)), el('td', { class: `status ${cls}` }, label), el('td', {}, when(u.lastLogin)), el('td', {}, `${u.devices.length}대`), el('td', {}, button('관리', () => manageUser(u), 'small'))); })))) : el('p', { class: 'hint' }, '아직 등록된 회원이 없습니다.')));
}

// ---------- 기록 ----------
async function logsTab() {
  const { logs } = await call('/api/admin/logs');
  if (tab !== 'logs') return;
  $('#view').replaceChildren(el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '접속 기록')), el('p', { class: 'hint' }, '최근 300건을 보여 줍니다. 90일이 지난 기록은 자동으로 지워집니다.'),
    el('div', { class: 'scroll' }, el('table', { class: 'log' }, el('thead', {}, el('tr', {}, ['일시', '내용', '성명', '상세'].map((h) => el('th', {}, h)))),
      el('tbody', {}, logs.map((l) => el('tr', {}, el('td', {}, when(l.at)), el('td', { class: `status ${/실패/.test(l.kind) ? 'bad' : ''}` }, l.kind), el('td', {}, l.who), el('td', {}, l.detail))))))));
}

// ---------- Claude ----------
const CONSOLE = 'https://platform.claude.com/';
const CLAUDE_LINKS = [['대시보드', 'dashboard'], ['사용량', 'spending/api-usage'], ['비용', 'spending/cost'], ['지출 한도', 'spending/spend-limits'], ['API 키', 'keys/api-keys'], ['Admin 키', 'keys/admin-keys']];
const KEY_STATE = { active: '사용 중', inactive: '중지됨', expired: '만료됨' };
const usd = (n) => (n > 0 && n < 0.01 ? '$0.01 미만' : n.toLocaleString('en-US', { style: 'currency', currency: 'USD' }));
async function claudeTab(fresh) {
  const box = el('div'), refresh = () => claudeTab(true);
  $('#view').replaceChildren(el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, 'Claude Console')),
    el('p', { class: 'hint' }, '결제, 키 만들기, 지출 한도는 Claude Console에서 바꿉니다. 새 창으로 열립니다.'),
    el('div', { class: 'console-links' }, CLAUDE_LINKS.map(([name, path], i) => el('a', { class: `btn ${i ? '' : 'main'}`, href: CONSOLE + path, target: '_blank', rel: 'noopener noreferrer' }, name)))), box);
  box.replaceChildren(el('p', { class: 'empty' }, '불러오는 중입니다…'));
  let c;
  try { c = await call('/api/admin/claude', fresh === true ? { fresh: true } : {}); } catch (e) {
    if (e.status !== 401) box.replaceChildren(el('section', { class: 'panel' }, el('p', {}, e.status === 404 ? '구글 서버 코드가 예전 버전입니다. 새 Code.gs로 바꾼 뒤 다시 열어 주세요.' : e.message), el('div', { class: 'actions' }, button('다시 시도', refresh))));
    return;
  }
  if (!c.connected) {
    box.replaceChildren(el('section', { class: 'panel' }, el('h2', {}, '비용과 키를 여기서 보려면'), el('p', {}, 'Claude Console에서 Admin 키를 만들어 이 사이트의 Apps Script 스크립트 속성에 CLAUDE_ADMIN_KEY로 저장합니다. 개인 계정이면 Console 설정에서 조직을 먼저 만들어야 합니다. 이 화면이나 채팅에는 키를 적지 마세요.')));
    return;
  }
  const change = (k) => attempt(async () => {
    const stop = k.status === 'active';
    if (!confirm(stop ? `'${k.name}' 키를 중지할까요? 이 키를 쓰는 페이지에서 Claude가 바로 멈춥니다.` : `'${k.name}' 키를 다시 켤까요?`)) return;
    k.status = (await call('/api/admin/claude/key', { id: k.id, status: stop ? 'inactive' : 'active' })).status;
    draw();
    toast(stop ? '키를 중지했습니다.' : '키를 다시 켰습니다.');
  });
  const draw = () => box.replaceChildren(
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, `${c.month}월 API 비용`), button('새로 고침', refresh, 'small')),
      el('p', { class: 'cost' }, el('strong', {}, usd(c.total)), ` 지난달 ${usd(c.last)}`),
      el('p', { class: 'hint' }, `${c.refreshed ? `${when(c.refreshed)}까지 쓴 금액입니다. ` : '아직 집계된 자료가 없습니다. '}늦으면 하루 뒤에 반영되며 claude.ai 구독료는 들어 있지 않습니다.`),
      c.models.length ? el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, '모델'), el('th', { class: 'num' }, '비용'))), el('tbody', {}, c.models.map((m) => el('tr', {}, el('td', {}, m.name), el('td', { class: 'num' }, usd(m.cost))))))) : null),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, 'API 키')), el('p', { class: 'hint' }, '쓰지 않거나 유출이 걱정되는 키는 바로 중지합니다.'),
      c.keys.length ? el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['이름', '끝자리', '만든 날', '상태', ''].map((h) => el('th', {}, h)))),
        el('tbody', {}, c.keys.map((k) => el('tr', {}, el('td', {}, k.name), el('td', {}, k.hint || '-'), el('td', {}, k.created ? new Date(k.created).toLocaleDateString('ko-KR') : '-'), el('td', { class: `status ${k.status === 'active' ? '' : 'warn'}` }, KEY_STATE[k.status] || k.status), el('td', {}, k.status !== 'expired' && button(k.status === 'active' ? '중지' : '다시 켜기', change(k), `small ${k.status === 'active' ? 'danger' : ''}`))))))) : el('p', {}, '만든 키가 없습니다.')));
  if (tab === 'claude') draw();
}

// ---------- 백업 ----------
// "append": true 가 든 파일은 지금 내용을 그대로 두고 묶음만 덧붙입니다. 같은 묶음이 이미 있으면 새것으로 바꿉니다.
async function addGroups(groups) {
  const names = groups.map((g) => `'${g.name}'`).join(', ');
  if (!confirm(`지금 내용은 그대로 두고 ${names} 묶음을 추가할까요? 게시하기 전까지 회원 화면은 그대로입니다.`)) return;
  const all = state.content.groups;
  for (const g of groups) { const i = all.findIndex((x) => x.id === g.id); if (i < 0) all.push(g); else all[i] = g; }
  tab = 'screen';
  await start(state); // 메인 화면 탭으로 옮깁니다
  await save();
  toast('묶음을 추가했습니다. 확인한 뒤 게시를 눌러 주세요.');
}
// "arrange": true 가 든 파일은 지금 등록된 링크를 새 분류로 옮깁니다. 공지와 Plan은 건드리지 않습니다.
// 파일에 없는 링크는 원래 묶음에 남기고, 주소가 같은 링크는 하나로 합칩니다. 지금 없는 개인 링크는 새로 만들지 않습니다.
async function arrange(groups) {
  const live = state.content.groups.flatMap((g) => g.links.map((l) => ({ ...l, from: g })));
  const same = (u) => u.trim().replace(/\/(index\.html)?$/, '').toLowerCase();
  const pack = ({ id, name, url, hidden, updated }) => ({ id, name, url, hidden: !!hidden, updated: updated || '' });
  const next = groups.map((g) => ({ id: g.id, name: g.name, links: g.links.map((x) => {
    if (x.copy) return x;
    const old = live.find((l) => l.id === x.id && (!x.url || same(l.url) === same(x.url))) || (x.url && live.find((l) => l.from.id !== 'fav' && same(l.url) === same(x.url)));
    if (!old) return x.url ? pack(x) : null;
    return pack({ ...old, id: x.id, name: x.name || old.name, hidden: x.hidden ?? old.hidden });
  }).filter(Boolean) }));
  const placed = next.flatMap((g) => g.links.filter((l) => !l.copy));
  for (const g of next) g.links = g.links.map((x) => { const l = x.copy && placed.find((p) => p.id === x.copy); return x.copy ? l && pack({ ...l, id: x.id, name: x.name || l.name, hidden: false }) : x; }).filter(Boolean);
  const urls = new Set(placed.map((l) => same(l.url)));
  let left = 0;
  for (const l of live) {
    if (urls.has(same(l.url))) continue;
    urls.add(same(l.url));
    left++;
    let g = next.find((x) => x.id === l.from.id && x.id !== 'fav');
    if (!g) next.push(g = { id: l.from.id === 'fav' ? newId() : l.from.id, name: l.from.name, links: [] });
    g.links.push(pack({ ...l, id: next.some((x) => x.links.some((y) => y.id === l.id)) ? newId() : l.id }));
  }
  const keep = next.filter((g) => g.links.length);
  if (!confirm(`링크를 ${keep.length}개 묶음으로 다시 나눌까요?\n${keep.map((g) => g.name).join(', ')}\n\n파일에 없는 링크 ${left}개는 원래 묶음에 남깁니다. 주소가 같은 링크는 하나로 합칩니다. 공지와 Plan은 그대로입니다.\n게시하기 전까지 회원 화면은 그대로입니다.`)) return;
  state.content.groups = keep;
  tab = 'screen';
  await start(state);
  await save();
  toast('새 분류로 옮겼습니다. 미리보기로 확인한 뒤 게시를 눌러 주세요.');
}
function backupTab() {
  const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: attempt(async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    let content;
    try { content = JSON.parse(await f.text()); } catch { throw new Error('7even-11even 백업 파일이 아닙니다.'); }
    if (!Array.isArray(content?.groups)) throw new Error('7even-11even 백업 파일이 아닙니다.');
    if (content.arrange) return arrange(content.groups);
    if (content.append) return addGroups(content.groups);
    if (!confirm('지금 작업 중인 내용을 이 파일의 내용으로 바꿀까요? 게시하기 전까지 회원 화면은 그대로입니다.')) return;
    await saving;
    await call('/api/admin/draft', { content, rev: state.rev });
    tab = 'screen';
    await start();
    toast('불러왔습니다. 확인한 뒤 게시를 눌러 주세요.');
  }) });
  $('#view').replaceChildren(
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '백업 파일'), button('내려받기', () => {
      const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(state.content, null, 2)], { type: 'application/json' })), download: `7even-11even-백업-${state.today}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }), button('불러오기', () => file.click()), file), el('p', { class: 'hint' }, '공지, 링크, Plan, 그림 방식이 담깁니다. 회원 명단은 들어가지 않습니다.')),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '이전에 게시한 내용')),
      state.versions.length ? state.versions.map((v, i) => el('div', { class: 'row' }, el('span', { class: 'open' }, when(v.at), el('small', {}, i === 0 ? `${v.note} · 현재 화면` : v.note)),
        i > 0 && button('이 상태로 되돌리기', attempt(async () => { if (!confirm('회원 화면을 이 상태로 바로 되돌릴까요? 게시하지 않은 변경 내용은 사라집니다.')) return; await saving; await start((await call('/api/admin/revert', { id: v.id })).state); toast('되돌렸습니다.'); }), 'small'))) : el('p', { class: 'hint' }, '아직 게시한 내용이 없습니다.')));
}

if (admin.token) {
  app.replaceChildren(el('p', { class: 'empty' }, '불러오는 중입니다…'));
  try { await start(); } catch (e) { if (e.status !== 401) showLogin(e.message); }
} else showLogin();
