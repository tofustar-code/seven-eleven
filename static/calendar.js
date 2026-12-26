// 구글 캘린더 일정. 링크와 따로 받아, 캘린더가 늦거나 안 돼도 다른 화면은 그대로 나옵니다.
import { api, el, leave, onReturn, reloaded, session } from './common.js?v=20261226b';

export const todayKst = () => new Date(Date.now() + 324e5).toISOString().slice(0, 10);
export const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
export const endOf = (e) => e.end || e.start;
export const dayName = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8)}일 ${'일월화수목금토'[new Date(d).getUTCDay()]}요일`;
// 여러 날 일정은 날짜를, 하루 일정은 시각을 보여 줍니다.
export const span = (e) => (e.end ? `${dayName(e.start)}${e.time ? ` ${e.time}` : ''} ~ ${dayName(e.end)}${e.till ? ` ${e.till}` : ''}` : e.time ? `${e.time}${e.till ? ` ~ ${e.till}` : ''}` : '하루 종일');
// 관리 화면에서 직접 적은 Plan도 같은 모양으로 바꿔 함께 보여 줍니다.
export const own = (plans) => plans.map((p) => ({ id: p.id, title: p.title, start: p.start, end: p.end && p.end !== p.start ? p.end : '', time: '', till: '', place: '', note: p.note, url: p.url, cal: '직접 적은 Plan', color: '' }));
export const sorted = (list) => list.sort((a, b) => a.start.localeCompare(b.start) || a.time.localeCompare(b.time));
// 오늘부터의 일정. 되풀이되는 일정은 가장 가까운 한 번만 넣습니다.
export function upcoming(list, max) {
  const t = todayKst(), now = new Date(Date.now() + 324e5).toISOString().slice(11, 16), seen = new Set();
  return sorted(list.filter((e) => endOf(e) >= t && !(endOf(e) === t && e.till && e.till !== '00:00' && e.till <= now))).filter((e) => !seen.has(e.id) && seen.add(e.id)).slice(0, max);
}
export const dot = (e) => { const n = el('i', { class: 'dot', 'aria-hidden': 'true' }); if (e.color) n.style.setProperty('--dot', e.color); return n; };

// draw(자료, 안내): 지난번에 받은 것을 먼저 보여 주고 새로 받으면 다시 부릅니다. 받은 지 5분이 안 됐으면 다시 묻지 않습니다.
export async function showCalendar(draw, { again = false, fresh = false } = {}) {
  if (!session.token) return;
  if (!again) onReturn(() => showCalendar(draw, { again: true }));
  const last = session.get('calendar'), data = last?.data;
  if (!again) {
    draw(data || null, data ? '' : '구글 캘린더를 불러오는 중입니다…');
    if (data && !reloaded() && Math.abs(Date.now() - last.at) < 300000 && data.from <= todayKst().slice(0, 7)) return;
  }
  try {
    const next = await api('calendar', fresh ? { fresh: true } : {});
    if (next.error) return draw(data || null, next.error);
    session.put('calendar', next);
    draw(next, next.missed.length ? `읽지 못한 캘린더가 있습니다: ${next.missed.join(', ')}` : '');
  } catch (e) {
    if (e.status === 401) return leave();
    draw(data || null, e.status === 404 ? '구글 서버 코드가 예전 것이라 캘린더를 읽지 못합니다.' : data ? '구글 캘린더에 연결하지 못해 지난번 일정을 보여 드립니다.' : e.message);
  }
}
