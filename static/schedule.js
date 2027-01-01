// 일정: 구글 문서의 달력을 월간, 주간, 전체로 한눈에 보여 줍니다. 고치는 일은 문서에서 합니다.
import { $, el, leave, session, toast } from './common.js?v=20270101d';
import { addDays, dayName, todayKst } from './calendar.js?v=20270101d';
import { clock, KINDS, lastOf, on, shortDay, showAgenda, tidy, until, WEEK } from './agenda.js?v=20270101d';
import { holidayOf } from './days.js?v=20270101d';

const LONG = 14; // 이보다 긴 일정은 달력에 첫날과 마지막 날만 적습니다
let data = null, note = '', all = [], view = 'month', day = todayKst(), kind = 'all', word = '';
const weekday = (d) => new Date(d).getUTCDay(), sunday = (d) => addDays(d, -weekday(d));
const days = (e) => Math.round((Date.parse(lastOf(e)) - Date.parse(e.d)) / 864e5) + 1;
const tone = (d) => (holidayOf(d) || !weekday(d) ? 'red' : '');
const shown = () => all.filter((e) => kind === 'all' || e.kind === kind);

// 주소 끝의 #week/2027-03-02로 보던 자리를 기억합니다.
function readHash() { const m = /^#(month|week|all)\/(\d{4}-\d\d-\d\d)$/.exec(location.hash); if (m && !isNaN(Date.parse(m[2]))) { view = m[1]; day = m[2]; } }

const mark = (e) => el('i', { class: 'dot', 'data-kind': e.kind || 'own', 'aria-hidden': 'true' });
// 글 속의 주소는 눌러서 열 수 있게 합니다.
const words = (text) => text.split(/(https?:\/\/[^\s]+)/).map((s, i) => (i % 2 ? el('a', { href: s, target: '_blank', rel: 'noopener noreferrer' }, s) : s));
function item(e, d, extra) {
  const lines = e.note ? e.note.split('\n') : [], when = [e.e ? `${shortDay(e.d)} ~ ${shortDay(e.e)}` : extra && shortDay(e.d), extra, clock(e)].filter(Boolean).join(' · ');
  return el('article', { class: `event ${e.off ? 'off' : ''}` }, mark(e), el('div', {}, el('h3', {}, e.part && el('span', { class: 'part' }, e.part), e.t), when && el('p', { class: 'when' }, when),
    lines.length > 4 ? el('details', {}, el('summary', {}, lines[0]), el('p', { class: 'memo' }, words(lines.slice(1).join('\n')))) : lines.length > 0 && el('p', { class: 'memo' }, words(e.note))));
}
const chip = (e, d) => el('span', { class: `chip ${e.e && d > e.d ? 'on' : ''} ${e.off ? 'off' : ''}`, 'data-kind': e.kind || 'own' }, el('span', {}, clock(e) && d === e.d ? `${e.time} ` : '', e.t));

function monthView() {
  const list = shown(), m = day.slice(0, 7), first = `${m}-01`, from = sunday(first), next = addDays(`${m}-28`, 4).slice(0, 7), weeks = Math.ceil((weekday(first) + +addDays(`${next}-01`, -1).slice(8)) / 7), today = todayKst();
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const d = addDays(from, i), mine = on(list, d), seen = mine.filter((e) => days(e) <= LONG || d === e.d || d === e.e), lessons = seen.filter((e) => e.kind === 'class');
    const rest = lessons.length > 1 ? seen.filter((e) => e.kind !== 'class') : seen, max = lessons.length > 1 ? 3 : 4; // 수업은 모아서 셉니다
    return el('button', { type: 'button', 'data-day': d, class: `day ${d.slice(0, 7) === m ? '' : 'other'} ${d === today ? 'today' : ''}`, 'aria-pressed': String(d === day), 'aria-label': `${dayName(d)}${holidayOf(d) ? `, ${holidayOf(d)}` : ''}, 일정 ${mine.length}개`, onclick: () => pick(d) },
      el('span', { class: `num ${tone(d)}` }, String(+d.slice(8))), holidayOf(d) && el('span', { class: 'rest' }, holidayOf(d)), rest.slice(0, max).map((e) => chip(e, d)), lessons.length > 1 && el('span', { class: 'chip', 'data-kind': 'class' }, el('span', {}, `수업 ${lessons.length}개`)), rest.length > max && el('span', { class: 'more' }, `+${rest.length - max}`));
  });
  const soon = list.filter((e) => e.kind !== 'class' && !e.off && e.d > today).slice(0, 8), left = (d) => `D-${Math.round((Date.parse(d) - Date.parse(today)) / 864e5)}`, chosen = on(list, day);
  return [el('div', { class: 'month plans' }, [...WEEK].map((w) => el('b', { 'aria-hidden': 'true' }, w)), cells),
    el('div', { class: 'two' }, el('section', { id: 'chosen' }, el('div', { class: 'step' }, el('h2', {}, dayName(day)), holidayOf(day) && el('span', { class: 'red' }, holidayOf(day))), chosen.length ? chosen.map((e) => item(e, day)) : el('p', { class: 'hint' }, '등록된 일정이 없습니다.')),
      el('section', {}, el('div', { class: 'step' }, el('h2', {}, '다가오는 일정')), soon.length ? soon.map((e) => item(e, e.d, left(e.d))) : el('p', { class: 'hint' }, '다가오는 일정이 없습니다.')))];
}
function weekView() {
  const week = shown().filter((e) => e.d <= addDays(sunday(day), 6) && lastOf(e) >= sunday(day)), from = sunday(day), long = week.filter((e) => days(e) > LONG), list = week.filter((e) => days(e) <= LONG); // 긴 일정은 날마다 되풀이하지 않고 맨 위에 한 번만 적습니다
  return [el('div', { class: 'week' }, long.length > 0 && el('section', { class: 'long' }, el('h2', {}, '이어지는 일정'), el('div', {}, long.map((e) => item(e)))), Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i), mine = on(list, d);
    return el('section', { class: d === todayKst() ? 'now' : '' }, el('h2', { class: tone(d) }, shortDay(d), holidayOf(d) && el('small', {}, holidayOf(d))), el('div', {}, mine.length ? mine.map((e) => item(e, d)) : el('p', { class: 'hint' }, '등록된 일정이 없습니다.'))); }))];
}
const line = (e) => el('li', { class: lastOf(e) < todayKst() ? 'gone' : null }, el('b', { class: tone(e.d) }, `${+e.d.slice(8)}(${WEEK[weekday(e.d)]})`), el('span', { class: `chip ${e.off ? 'off' : ''}`, 'data-kind': e.kind || 'own' }, el('span', {}, clock(e) && `${clock(e)} `, e.part && `[${e.part}] `, e.t, until(e, e.d) && el('small', {}, ` ${until(e, e.d)}`))));
// 문서에 적힌 모든 달. 되풀이되는 수업은 수업만 골라 볼 때 나옵니다.
function allView(list = shown().filter((e) => kind === 'class' || e.kind !== 'class')) {
  const months = [...new Set(list.map((e) => e.d.slice(0, 7)))];
  return [el('div', { class: 'cards' }, months.map((m, i) => el('section', { class: `group tone${i % 7}` }, el('h2', {}, el('button', { type: 'button', onclick: () => { view = 'month'; day = m === todayKst().slice(0, 7) ? todayKst() : `${m}-01`; $('#find').value = word = ''; draw(); scrollTo(0, 0); } }, `${+m.slice(0, 4)}년 ${+m.slice(5)}월`)), el('ul', {}, list.filter((e) => e.d.startsWith(m)).map(line)))))];
}
const title = () => (view === 'all' ? '전체일정' : view === 'week' ? `${shortDay(sunday(day)).slice(0, -3)} ~ ${shortDay(addDays(sunday(day), 6)).slice(0, -3)}` : `${+day.slice(0, 4)}년 ${+day.slice(5, 7)}월`);
function draw() {
  history.replaceState(null, '', `#${view}/${day}`);
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === view));
  for (const b of document.querySelectorAll('[data-only]')) b.setAttribute('aria-pressed', String(b.dataset.only === kind));
  const found = word && shown().filter((e) => `${e.part} ${e.t} ${e.note}`.replace(/\s/g, '').toLowerCase().includes(word.replace(/\s/g, '').toLowerCase()));
  $('#title').textContent = word ? `찾은 일정 ${found.length}개` : title();
  document.title = `${title()} 일정 | 7even-11even`;
  $('.cal-move').hidden = view === 'all' || !!word;
  $('#note').textContent = note; $('#note').hidden = !note;
  if (!data) return;
  const focused = document.activeElement?.dataset?.day;
  $('#view').replaceChildren(...(word ? allView(found) : view === 'week' ? weekView() : view === 'all' ? allView() : monthView()));
  if (focused) document.querySelector(`[data-day="${focused}"]`)?.focus({ preventScroll: true });
  $('#doc').hidden = !/^https:\/\/docs\.google\.com\//.test(data.url || '');
  if (!$('#doc').hidden) $('#doc').href = data.url;
  $('#state').textContent = data.at ? `${new Date(data.at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}에 문서에서 읽은 내용입니다. 문서를 고치면 3분 안에 바뀝니다.` : '';
}
function pick(d) { day = d; draw(); if (matchMedia('(max-width: 860px)').matches) $('#chosen').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
function shift(n) {
  if (view === 'week') day = addDays(day, n * 7);
  else { const i = +day.slice(0, 4) * 12 + +day.slice(5, 7) - 1 + n, m = `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`, now = todayKst(); day = now.startsWith(m) ? now : `${m}-01`; }
  draw();
}
function show(next, message) { data = next; note = message; all = next ? tidy(next.events) : []; draw(); }

$('#prev').onclick = () => shift(-1);
$('#next').onclick = () => shift(1);
$('#today').onclick = () => { day = todayKst(); draw(); };
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => { view = b.dataset.view; $('#find').value = word = ''; draw(); };
$('#kinds').append(...[['all', '모두'], ...Object.entries(KINDS)].map(([k, name]) => el('button', { type: 'button', 'data-only': k, onclick: () => { kind = k; draw(); } }, k !== 'all' && el('i', { class: 'dot', 'data-kind': k || 'own', 'aria-hidden': 'true' }), name)));
$('#find').oninput = (e) => { word = e.target.value.trim(); draw(); };
$('#refresh').onclick = async (e) => { const b = e.currentTarget; b.disabled = true; await showAgenda(show, { again: true, fresh: true }); b.disabled = false; if (!note) toast('문서를 다시 읽었습니다.'); };
addEventListener('hashchange', () => { readHash(); draw(); });

readHash();
if (session.token) showAgenda(show); else leave();
