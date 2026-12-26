import { $, api, dialog, el, lastDay, leave, logo, period, session, toast } from './common.js?v=20261226b';

const app = $('#app');
const newId = () => crypto.randomUUID().slice(0, 8);
const when = (ms) => (ms ? new Date(ms).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : '-');
let state, tab = 'sites', saving = Promise.resolve(), waiting = 0;

async function call(action, body) {
  try { return await api(action, body); } catch (e) { if (e.status === 401) return leave(); throw e; }
}
const attempt = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
// 처리하는 동안 버튼을 잠가 두 번 눌리지 않게 하고, 진행 중임을 보여 줍니다.
const button = (label, onclick, cls = '') => el('button', { type: 'button', class: `btn ${cls}`, onclick: async (e) => {
  const b = e.currentTarget, work = onclick(e);
  if (!work?.then) return;
  b.disabled = true; b.classList.add('busy');
  try { await work; } finally { b.disabled = false; b.classList.remove('busy'); }
} }, label);

// ---------- 틀 ----------
const TABS = { sites: ['웹페이지 관리', sitesTab], screen: ['메인 화면', screenTab], plans: ['Plan', plansTab], studio: ['이미지 제작', studioTab], devices: ['로그인한 기기', devicesTab], claude: ['Claude', claudeTab], backup: ['백업·되돌리기', backupTab] };
// 저장하지 못한 채 로그아웃되면 이 창에 잠시 두었다가, 다시 로그인하면 이어서 저장합니다.
const LEFT = 'seveneleven-unsaved';
async function start(given) {
  state = given || await call('state');
  if (!(state.version >= 3)) throw new Error('구글 서버 코드가 예전 것입니다. 새 Code.gs를 붙여 넣고 새 버전으로 배포해 주세요.');
  let left = null;
  try { left = JSON.parse(sessionStorage.getItem(LEFT)); sessionStorage.removeItem(LEFT); } catch { /* 없음 */ }
  if (left && left.rev === state.rev) { state.content = left.content; setTimeout(() => { save(); toast('로그아웃되기 전에 바꾼 내용을 이어서 저장했습니다.'); }); }
  document.body.className = '';
  app.replaceChildren(
    el('header', { class: 'top' }, el('div', { class: 'top-in' },
      el('a', { class: 'logo', href: 'admin.html' }, logo()), el('strong', {}, '관리'),
      el('nav', {}, el('a', { href: 'index.html' }, '메인 화면'), el('button', { type: 'button', onclick: attempt(async () => { await saving; await call('logout'); leave(); }) }, '로그아웃')))),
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

// ---------- 저장 ----------
// 바꾸면 바로 저장되어 메인 화면에 나옵니다. 연달아 바꾸면 마지막 내용만 보냅니다.
const keepLeft = (rev, content) => { try { sessionStorage.setItem(LEFT, JSON.stringify({ rev, content })); } catch { /* 저장 공간 부족 */ } };
function save(keep = false) {
  const content = structuredClone(state.content), turn = ++waiting;
  saving = saving.then(async () => {
    if (turn !== waiting && !keep) return; // 더 나중에 바꾼 내용이 뒤에서 기다립니다
    const rev = state.rev, send = () => api('save', { content, rev, keep });
    try { state.rev = (await send()).rev; } catch (e) {
      if (e.status === 401) { keepLeft(rev, content); return leave(); }
      if (!e.status || e.status >= 500) try { // 연결이 끊겼으면 저장됐는지 확인하고, 안 됐으면 한 번 더 저장합니다
        const now = (await api('state')).rev;
        if (now === rev) state.rev = (await send()).rev; else if (now === rev + 1) state.rev = now; else throw e;
        return;
      } catch (again) { if (again.status === 401) { keepLeft(rev, content); return leave(); } }
      waiting++;
      toast(e.status === 409 || e.status === 400 ? e.message : '저장하지 못했습니다. 인터넷 연결을 확인하고 다시 바꿔 주세요.');
      await start().catch(() => {});
    }
  }).then(() => { if (turn === waiting) { session.put('home', null); showSaved('저장했습니다'); } });
  redraw();
  showSaved('저장하는 중…');
  return saving;
}
const showSaved = (text) => { const n = $('.bar .state'); if (n) n.textContent = text; };
const bar = () => el('div', { class: 'bar' }, el('span', { class: 'state', role: 'status' }, '바꾸면 바로 저장됩니다'), el('a', { class: 'btn', href: 'index.html', target: '_blank' }, '메인 화면 보기'));
window.addEventListener('beforeunload', (e) => { if ($('.bar .state')?.textContent === '저장하는 중…') e.preventDefault(); });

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
// GitHub Pages로 만든 페이지만 모아 화면, 관리자, 저장소로 바로 갑니다. 메인 화면에서 숨긴 링크도 나옵니다.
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
      el('button', { type: 'button', class: 'open', onclick: () => editLink(g, l) }, l.name, l.hidden && el('small', {}, '메인 화면에서 숨김'), (health.get(l.url) === false || (manage && health.get(manage.url) === false)) && el('small', { class: 'broken' }, health.get(l.url) === false ? '페이지가 열리지 않습니다' : '관리자 페이지가 열리지 않습니다')),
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
    tick('"새로 바뀜" 표시를 7일간 붙이기', 'mark', !link), tick('메인 화면에서 숨기기', 'hidden', link?.hidden),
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
  if (!confirm(`'${group.name}' 묶음을 삭제할까요?${n ? `\n안에 있는 링크 ${n}개도 함께 삭제됩니다. 남길 링크는 먼저 다른 묶음으로 옮겨 주세요.` : ''}`)) return;
  state.content.groups.splice(state.content.groups.indexOf(group), 1);
  save();
}
function editNotice(n) {
  const arr = state.content.notices;
  editor(n ? '메모 수정' : '메모 추가', [
    field('제목', 'title', n?.title, { required: true, maxlength: 100 }),
    field('주소(선택)', 'url', n?.url, { type: 'url', placeholder: 'https://' }),
    field('보이는 첫날(선택)', 'start', n?.start, { type: 'date' }),
    field('보이는 마지막 날(선택)', 'end', n?.end, { type: 'date' }, '이날이 지나면 저절로 사라집니다.'),
  ], (f) => {
    if (f.start && f.end && f.start > f.end) throw new Error('종료일이 시작일보다 빠릅니다.');
    const next = { id: n?.id || newId(), title: f.title.trim(), url: checkUrl(f.url.trim()), start: f.start, end: f.end };
    if (n) arr[arr.indexOf(n)] = next; else arr.unshift(next);
    save();
  }, n && (() => { arr.splice(arr.indexOf(n), 1); save(); }));
}
function noticeState(n) {
  if (n.end && n.end < state.today) return '기간 끝남';
  if (n.start && n.start > state.today) return `${n.start}부터 보임`;
  return n.end ? `${n.end}까지 보임` : '계속 보임';
}
function screenTab() {
  const c = state.content;
  $('#view').replaceChildren(bar(),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '메모'), button('메모 추가', () => editNotice(), 'small')),
      c.notices.length ? c.notices.map((n, i) => el('div', { class: 'row' }, el('button', { type: 'button', class: 'open', onclick: () => editNotice(n) }, n.title, el('small', {}, noticeState(n))), arrows(c.notices, i, n.title))) : el('p', { class: 'hint' }, '적어 둔 메모가 없습니다.')),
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
    tick('메인 화면에서 숨기기', 'hidden', p?.hidden),
  ], (f) => {
    if (f.end && f.end < f.start) throw new Error('종료일이 시작일보다 빠릅니다.');
    const next = { id: p?.id || newId(), title: f.title.trim(), start: f.start, end: f.end, note: f.note.trim(), url: checkUrl(f.url.trim()), hidden: !!f.hidden };
    if (!next.title) throw new Error('이름을 입력해 주세요.');
    if (p) arr[arr.indexOf(p)] = next; else arr.push(next);
    save();
  }, p && (() => { arr.splice(arr.indexOf(p), 1); save(); }));
}
// 보여 줄 구글 캘린더를 고릅니다. 일정은 구글 캘린더에서 적고 고칩니다.
async function calendarPanel(box) {
  box.replaceChildren(el('p', { class: 'hint' }, '캘린더 목록을 불러오는 중입니다…'));
  const say = (text) => box.replaceChildren(el('p', {}, text), el('div', { class: 'actions' }, button('다시 시도', () => calendarPanel(box))));
  let got;
  try { got = await call('calendars'); } catch (e) { return say(e.message); }
  if (got.error) return say(got.error);
  const boxes = got.calendars.map((c) => [c, el('input', { type: 'checkbox', checked: c.shown })]);
  box.replaceChildren(el('div', { class: 'cals' }, boxes.map(([c, input]) => { const i = el('i', { class: 'dot', 'aria-hidden': 'true' }); if (c.color) i.style.setProperty('--dot', c.color); return el('label', {}, input, i, el('span', {}, c.name)); })),
    el('div', { class: 'actions' }, button('고른 캘린더 저장', attempt(async () => {
      await call('calendars/set', { ids: boxes.filter(([, i]) => i.checked).map(([c]) => c.id) });
      session.put('calendar', null);
      toast('저장했습니다. Plan 화면을 열면 고른 캘린더가 나옵니다.');
    }), 'main')));
}
function plansTab() {
  const sorted = [...state.content.plans].sort((a, b) => b.start.localeCompare(a.start));
  const step = (p) => (lastDay(p) < state.today ? '지난 계획' : p.start > state.today ? '예정' : '진행 중');
  const old = $('#view .cal-panel'), box = old || el('div', { class: 'cal-panel' }); // 다시 그려도 고르던 것이 남습니다
  $('#view').replaceChildren(bar(),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '보여 줄 구글 캘린더'), el('a', { class: 'btn small', href: 'https://calendar.google.com/calendar/r', target: '_blank', rel: 'noopener noreferrer' }, '구글 캘린더 열기')),
      el('p', { class: 'hint' }, '일정은 구글 캘린더에서 적고 고칩니다. 여기서는 읽기만 하며, 고친 일정은 10분 안에 나옵니다.'), box),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '직접 적은 Plan'), button('Plan 추가', () => editPlan(), 'small')),
      el('p', { class: 'hint' }, '구글 캘린더에 넣지 않을 계획만 적습니다. Plan 화면에 함께 나옵니다.'),
      sorted.length ? sorted.map((p) => el('div', { class: `row ${p.hidden ? 'off' : ''}` }, el('button', { type: 'button', class: 'open', onclick: () => editPlan(p) }, p.title,
        el('small', {}, `${period(p)} · ${step(p)}${p.hidden ? ' · 숨김' : ''}`)))) : el('p', { class: 'hint' }, '적어 둔 Plan이 없습니다.')));
  if (!old) calendarPanel(box);
}

// ---------- 이미지 제작 ----------
// 고친 적이 없으면 처음부터 들어 있던 그림 방식을 보여 주고, 처음 고칠 때 전체를 작업본에 옮겨 담습니다.
let basic = [];
const styles = () => (state.content.prompts?.length ? state.content.prompts : (state.content.prompts = structuredClone(basic)));
function editStyle(id) {
  const p = (state.content.prompts?.length ? state.content.prompts : basic).find((x) => x.id === id);
  editor(p ? '그림 방식 수정' : '그림 방식 추가', [
    field('이름', 'name', p?.name, { required: true, maxlength: 30 }), field('짧은 설명', 'hint', p?.hint, { maxlength: 60 }),
    el('label', { class: 'field' }, el('span', {}, '명령문'), el('textarea', { name: 'text', rows: 14, maxlength: 6000, required: true, value: p?.text || '' }), el('small', {}, '그림 비율과 추가 요청은 고른 대로 뒤에 붙습니다.')),
    tick('메인 화면에서 숨기기', 'hidden', p?.hidden),
  ], (f) => {
    const next = { id: p?.id || newId(), name: f.name.trim(), hint: f.hint.trim(), text: f.text.trim(), hidden: !!f.hidden };
    if (!next.name || !next.text) throw new Error('이름과 명령문을 입력해 주세요.');
    const arr = styles(), i = arr.findIndex((x) => x.id === next.id);
    if (i < 0) arr.push(next); else arr[i] = next;
    save();
  }, p && (() => { const arr = styles(); if (arr.length < 2) return toast('그림 방식은 하나 이상 있어야 합니다.'); arr.splice(arr.findIndex((x) => x.id === id), 1); save(); }));
}
async function studioTab() {
  if (!basic.length) basic = (await import('./prompts.js?v=20261226b')).PROMPTS;
  if (tab !== 'studio') return;
  const own = Boolean(state.content.prompts?.length), arr = own ? state.content.prompts : basic;
  const shift = (i, step) => { if (arr[i + step]) move(styles(), i, step); };
  $('#view').replaceChildren(bar(), el('section', { class: 'panel' },
    el('div', { class: 'panel-head' }, el('h2', {}, '그림 방식과 명령문'), button('그림 방식 추가', () => editStyle(), 'small'),
      own && button('처음 상태로', () => { if (confirm('고친 그림 방식을 모두 버리고 처음 상태로 되돌릴까요?')) { state.content.prompts = []; save(); } }, 'small danger')),
    el('p', { class: 'hint' }, '이미지 제작 화면에 이 순서대로 나옵니다. Plan 포스터는 다가오는 일정이 있으면 맨 뒤에 자동으로 붙습니다.'),
    arr.map((p, i) => el('div', { class: `row ${p.hidden ? 'off' : ''}` }, el('button', { type: 'button', class: 'open', onclick: () => editStyle(p.id) }, p.name, el('small', {}, [p.hint, p.hidden && '숨김'].filter(Boolean).join(' · '))),
      el('button', { type: 'button', class: 'icon', 'aria-label': `${p.name} 위로`, onclick: () => shift(i, -1) }, '▲'), el('button', { type: 'button', class: 'icon', 'aria-label': `${p.name} 아래로`, onclick: () => shift(i, 1) }, '▼')))));
}

// ---------- 로그인한 기기 ----------
async function devicesTab(given) {
  const { devices, logs } = given || await call('devices');
  if (tab !== 'devices') return;
  const kick = (id, question) => attempt(async () => { if (confirm(question)) { const next = await call('kick', { id }); toast('로그아웃했습니다.'); await devicesTab(next); } });
  $('#view').replaceChildren(
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, `로그인한 기기 ${devices.length}대`), devices.length > 1 && button('다른 기기 모두 로그아웃', kick('others', '이 기기만 남기고 모두 로그아웃할까요?'), 'small')),
      el('p', { class: 'hint' }, '모르는 기기가 있으면 로그아웃하고 비밀번호를 바꾸세요. 비밀번호를 바꾸면 모든 기기에서 로그아웃됩니다.'),
      devices.map((s) => el('div', { class: 'row' }, el('span', { class: 'open' }, s.device, el('small', {}, `${s.current ? '지금 이 기기 · ' : ''}${s.persistent ? '자동 접속' : '일반 접속'} · ${when(s.lastSeen)}`)), !s.current && button('로그아웃', kick(s.id, `${s.device}에서 로그아웃할까요?`), 'small')))),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '접속 기록')), el('p', { class: 'hint' }, '최근 300건을 보여 줍니다. 90일이 지난 기록은 자동으로 지워집니다.'),
      el('div', { class: 'scroll' }, el('table', { class: 'log' }, el('thead', {}, el('tr', {}, ['일시', '내용', '상세'].map((h) => el('th', {}, h)))),
        el('tbody', {}, logs.map((l) => el('tr', {}, el('td', {}, when(l.at)), el('td', { class: `status ${/실패/.test(l.kind) ? 'bad' : ''}` }, l.kind), el('td', {}, l.detail))))))));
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
  try { c = await call('claude', fresh === true ? { fresh: true } : {}); } catch (e) {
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
    k.status = (await call('claude/key', { id: k.id, status: stop ? 'inactive' : 'active' })).status;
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
  if (!confirm(`지금 내용은 그대로 두고 ${names} 묶음을 추가할까요?`)) return;
  const all = state.content.groups;
  for (const g of groups) { const i = all.findIndex((x) => x.id === g.id); if (i < 0) all.push(g); else all[i] = g; }
  tab = 'screen';
  await start(state); // 메인 화면 탭으로 옮깁니다
  await save(true);
  toast('묶음을 추가했습니다.');
}
// "arrange": true 가 든 파일은 지금 등록된 링크를 새 분류로 옮깁니다. 메모와 Plan은 건드리지 않습니다.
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
  if (!confirm(`링크를 ${keep.length}개 묶음으로 다시 나눌까요?\n${keep.map((g) => g.name).join(', ')}\n\n파일에 없는 링크 ${left}개는 원래 묶음에 남깁니다. 주소가 같은 링크는 하나로 합칩니다. 메모와 Plan은 그대로입니다.`)) return;
  state.content.groups = keep;
  tab = 'screen';
  await start(state);
  await save(true);
  toast('새 분류로 옮겼습니다. 되돌리려면 백업·되돌리기를 여세요.');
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
    if (!confirm('지금 내용을 이 파일의 내용으로 바꿀까요? 지금 내용은 백업·되돌리기에 남습니다.')) return;
    await saving;
    await call('save', { content, rev: state.rev, keep: true });
    session.put('home', null);
    tab = 'screen';
    await start();
    toast('불러왔습니다.');
  }) });
  $('#view').replaceChildren(
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '백업 파일'), button('내려받기', async () => {
      await saving;
      const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(state.content, null, 2)], { type: 'application/json' })), download: `7even-11even-백업-${state.today}.json` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }), button('불러오기', () => file.click()), file), el('p', { class: 'hint' }, '링크, 메모, 직접 적은 Plan, 그림 방식이 담깁니다. 구글 캘린더 일정은 들어가지 않습니다.')),
    el('section', { class: 'panel' }, el('div', { class: 'panel-head' }, el('h2', {}, '바꾸기 전 내용')), el('p', { class: 'hint' }, '내용을 바꾸면 바꾸기 전 것을 한 시간에 한 번씩, 스무 개까지 남깁니다.'),
      state.versions.length ? state.versions.map((v) => el('div', { class: 'row' }, el('span', { class: 'open' }, when(v.at), el('small', {}, v.note)),
        button('이 상태로 되돌리기', attempt(async () => { if (!confirm('메인 화면을 이 상태로 되돌릴까요? 지금 내용도 여기에 남습니다.')) return; await saving; await start(await call('revert', { id: v.id })); session.put('home', null); toast('되돌렸습니다.'); }), 'small'))) : el('p', { class: 'hint' }, '아직 남긴 내용이 없습니다.')));
}

async function open() {
  app.replaceChildren(el('p', { class: 'empty' }, '불러오는 중입니다…'));
  try { await start(); } catch (e) { app.replaceChildren(el('div', { class: 'empty' }, el('p', {}, e.message), el('div', { class: 'actions center' }, button('다시 시도', open), el('a', { class: 'btn', href: 'index.html' }, '메인 화면')))); }
}
if (session.token) open(); else leave();
