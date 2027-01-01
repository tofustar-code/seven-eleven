// 구글 문서에서 읽은 일정. 메인 화면의 오늘일정과 일정 화면이 함께 씁니다.
// 일정: { d: 첫날, e: 마지막 날(하루면 비움), t: 제목, note, kind: '' 개인 | 'school' 학교 | 'class' 수업, part: 부서, time, till, off: 줄을 그어 끝낸 일 }
import { api, el, leave, onReturn, reloaded, session } from './common.js?v=20270101b';
import { addDays, todayKst } from './calendar.js?v=20270101b';
import { holidayOf } from './days.js?v=20270101b';

export const KINDS = { '': '개인', school: '학교', class: '수업' };
export const WEEK = '일월화수목금토';
export const shortDay = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일(${WEEK[new Date(d).getUTCDay()]})`;
export const lastOf = (e) => e.e || e.d;
const squeeze = (s) => s.replace(/\s/g, '');
// 공휴일 이름은 날짜 옆에 따로 나오므로 일정에서 뺍니다.
const isRest = (e) => !e.kind && holidayOf(e.d) && (squeeze(e.t) === squeeze(holidayOf(e.d)) || /^(설날|추석|대체공휴일|신정|크리스마스|석가탄신일)(연휴)?$/.test(squeeze(e.t)));
export const tidy = (list) => list.filter((e) => !isRest(e));
export const on = (list, d) => list.filter((e) => e.d <= d && lastOf(e) >= d).sort((a, b) => a.time.localeCompare(b.time));
export const clock = (e) => (e.time ? `${e.time}${e.till ? `~${e.till}` : ''}` : '');
export const until = (e, d) => (e.e && e.e > d ? `${+e.e.slice(5, 7)}월 ${+e.e.slice(8)}일까지` : '');

// 오늘 줄은 늘 보이고, 나머지 날은 단추를 눌러 폅니다. 주말에는 다음 주까지 보여 줍니다.
let open = false;
const plan = (e, d) => el('span', { class: `do ${e.off ? 'off' : ''}`, 'data-kind': e.kind || 'own' }, clock(e) && el('b', {}, clock(e)), e.part && el('i', {}, e.part), e.t, e.note && !/\n/.test(e.note) && !/^https?:/.test(e.note) && el('small', {}, e.note), until(e, d) && el('small', {}, until(e, d)));
export function todayBox(box, list) {
  const now = todayKst(), w = new Date(now).getUTCDay(), end = addDays(now, w === 6 ? 8 : (7 - w) % 7 || 7), all = tidy(list), later = [];
  const row = (label, d, items, cls) => el('li', { class: cls }, el('span', { class: 'when' }, label, holidayOf(d) && el('small', {}, holidayOf(d))), el('div', {}, items.length ? items.map((e) => plan(e, d)) : el('span', { class: 'none' }, '등록된 일정이 없습니다.')));
  for (let d = addDays(now, 1); d <= end; d = addDays(d, 1)) { const items = all.filter((e) => e.d === d); if (items.length || holidayOf(d)) later.push(row(shortDay(d), d, items)); }
  box.replaceChildren(el('h2', {}, el('a', { href: 'schedule.html' }, '오늘일정')), el('ul', {}, row(shortDay(now), now, on(all, now), 'now'), ...(open ? later : [])),
    el('p', {}, later.length > 0 && el('button', { type: 'button', 'aria-expanded': String(open), onclick: () => { open = !open; todayBox(box, list); box.querySelector('button').focus(); } }, open ? '오늘만 보기' : `${w % 6 ? '이번 주' : '다음 주'} 일정 더 보기`), el('a', { href: 'schedule.html' }, '전체 일정')));
}

// draw(자료, 안내): 지난번에 받은 것을 먼저 보여 주고, 새로 받으면 다시 부릅니다. 받은 지 3분이 안 됐으면 다시 묻지 않습니다.
export async function showAgenda(draw, { again = false, fresh = false } = {}) {
  if (!session.token) return;
  if (!again) onReturn(() => showAgenda(draw, { again: true }));
  const last = session.get('schedule'), data = last?.data;
  if (!again) {
    draw(data || null, data ? '' : '일정 문서를 불러오는 중입니다…');
    if (data && !reloaded() && Math.abs(Date.now() - last.at) < 180000) return;
  }
  try {
    const next = await api('schedule', fresh ? { fresh: true } : {});
    if (next.error) return draw(data ? { ...data, url: next.url, show: next.show } : { events: [], url: next.url, show: next.show }, data ? `${next.error} 지난번 일정을 보여 드립니다.` : next.error);
    session.put('schedule', next);
    draw(next, '');
  } catch (e) {
    if (e.status === 401) return leave();
    draw(data || null, e.status === 404 ? '구글 서버 코드가 예전 것이라 일정을 읽지 못합니다. 새 Code.gs를 배포해 주세요.' : data ? '구글 문서에 연결하지 못해 지난번 일정을 보여 드립니다.' : e.message);
  }
}
