import { $, api, el, leave, showHome } from './common.js?v=20261226b';
import { addDays, dayName, dot, endOf, own, showCalendar, sorted, span, todayKst, upcoming } from './calendar.js?v=20261226b';

const WEEK = '일월화수목금토';
let base = null, plans = [], day = todayKst(), month = day.slice(0, 7), note = '';
const extra = new Map(); // 처음 받은 기간 밖의 달
const inBase = (m) => base && m >= base.from && m <= base.to;
const events = (m) => sorted([...(inBase(m) ? base.events : extra.get(m)?.events || []), ...own(plans)]);
const shift = (m, n) => { const i = +m.slice(0, 4) * 12 + +m.slice(5) - 1 + n; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; };
const on = (list, d) => list.filter((e) => e.start <= d && endOf(e) >= d);

function item(e, withDay) {
  return el('article', { class: 'event' }, dot(e), el('div', {}, el('h3', {}, e.title),
    el('p', { class: 'when' }, withDay && !e.end ? `${dayName(e.start)} · ${span(e)}` : span(e), e.place && ` · ${e.place}`),
    e.note && el('p', { class: 'memo' }, e.note), e.url && el('a', { href: e.url, target: '_blank', rel: 'noopener noreferrer' }, '관련 자료 열기'), el('small', {}, e.cal)));
}
function draw() {
  const list = events(month), today = todayKst(), first = `${month}-01`, from = addDays(first, -new Date(first).getUTCDay()), focused = document.activeElement?.dataset?.day;
  const last = addDays(`${shift(month, 1)}-01`, -1), weeks = Math.ceil((new Date(first).getUTCDay() + +last.slice(8)) / 7);
  $('#title').textContent = `${+month.slice(0, 4)}년 ${+month.slice(5)}월`;
  document.title = `${$('#title').textContent} Plan | 7even-11even`;
  $('#google').href = `https://calendar.google.com/calendar/r/month/${+month.slice(0, 4)}/${+month.slice(5)}/1`;
  $('#note').textContent = note; $('#note').hidden = !note;
  $('#month').replaceChildren(...[...WEEK].map((w) => el('b', { 'aria-hidden': 'true' }, w)), ...Array.from({ length: weeks * 7 }, (_, i) => {
    const d = addDays(from, i), mine = on(list, d);
    return el('button', { type: 'button', 'data-day': d, class: `day ${d.slice(0, 7) === month ? '' : 'other'} ${d === today ? 'today' : ''}`, 'aria-pressed': String(d === day), 'aria-label': `${dayName(d)}, 일정 ${mine.length}개`, onclick: () => { day = d; if (d.slice(0, 7) !== month) go(d.slice(0, 7)); else draw(); } },
      el('span', { class: 'num' }, String(+d.slice(8))), mine.slice(0, 3).map((e) => el('span', { class: 'chip' }, dot(e), el('span', {}, e.time && e.start === d ? `${e.time} ${e.title}` : e.title))), mine.length > 3 && el('span', { class: 'more' }, `+${mine.length - 3}`));
  }));
  if (focused) document.querySelector(`[data-day="${focused}"]`)?.focus({ preventScroll: true });
  const chosen = on(list, day), soon = upcoming([...(base?.events || []), ...own(plans)], 12), next = addDays(day, 1).replaceAll('-', '');
  $('#list').replaceChildren(
    el('section', {}, el('div', { class: 'step' }, el('h2', {}, dayName(day)), el('a', { class: 'btn small', href: `https://calendar.google.com/calendar/render?action=TEMPLATE&dates=${day.replaceAll('-', '')}/${next}`, target: '_blank', rel: 'noopener noreferrer' }, '이날 일정 추가')),
      chosen.length ? chosen.map((e) => item(e)) : el('p', { class: 'hint' }, '일정이 없습니다.')),
    soon.length ? el('section', {}, el('div', { class: 'step' }, el('h2', {}, '다가오는 일정')), soon.map((e) => item(e, true))) : '');
}
// 처음 받은 기간(지난달부터 여섯 달 뒤까지) 밖의 달은 넘길 때 받습니다.
async function go(m, fresh) {
  month = m;
  if (day.slice(0, 7) !== m) day = todayKst().slice(0, 7) === m ? todayKst() : `${m}-01`;
  if (!base || inBase(m) || (extra.has(m) && !fresh)) { if (base) note = ''; return draw(); }
  note = '이 달의 일정을 불러오는 중입니다…';
  draw();
  try {
    const got = await api('calendar', { month: m, ...(fresh ? { fresh: true } : {}) });
    if (!got.error) extra.set(m, got);
    if (month === m) note = got.error || (got.missed.length ? `읽지 못한 캘린더가 있습니다: ${got.missed.join(', ')}` : '');
  } catch (e) { if (e.status === 401) return leave(); if (month === m) note = e.message; }
  if (month === m) draw();
}
const show = (data, message) => { base = data; note = message; draw(); };

$('#prev').onclick = () => go(shift(month, -1));
$('#next').onclick = () => go(shift(month, 1));
$('#today').onclick = () => { day = todayKst(); go(day.slice(0, 7)); };
$('#refresh').onclick = async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  extra.clear();
  await Promise.all([showCalendar(show, { again: true, fresh: true }), showHome(setPlans, true)]);
  if (!inBase(month)) await go(month, true);
  b.disabled = false;
};
function setPlans(data) { plans = data.plans; draw(); }
showHome(setPlans);
showCalendar(show);
