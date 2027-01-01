import { $, el, nest, showHome } from './common.js?v=20270101b';
import { sky } from './sky.js?v=20270101b';
import { showCalendar } from './calendar.js?v=20270101b';
import { showAgenda, todayBox } from './agenda.js?v=20270101b';

sky($('#sky'), $('#clock'));

// 구글 문서와 그 밖의 사이트를 다른 그림으로 구분합니다.
const SVG = 'http://www.w3.org/2000/svg';
const PATHS = { doc: 'M6 3h8l4 4v14H6zM9 12h6M9 16h6', site: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6' };
function icon(url) {
  const doc = /^https?:\/\/docs\.google\.com\//i.test(url), svg = document.createElementNS(SVG, 'svg'), path = document.createElementNS(SVG, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, role: 'img', 'aria-label': doc ? '구글 문서' : '외부 사이트' })) svg.setAttribute(k, v);
  path.setAttribute('d', PATHS[doc ? 'doc' : 'site']);
  svg.append(path);
  return svg;
}
const external = { target: '_blank', rel: 'noopener noreferrer' };

const FAV = 'fav'; // 맨 위에 전체 폭으로 놓는 '자주 쓰는 페이지' 묶음의 id

let data = null;
const today = el('section', { class: 'today-box', 'aria-label': '오늘일정', hidden: true }); // '자주 쓰는 페이지' 바로 위에 놓습니다
const isNew = (d) => d && (Date.parse(data.today) - Date.parse(d)) / 864e5 < 7;
function draw() {
  const groups = data.groups.map((g, i) => ({ ...g, tone: i % 7 })).filter((g) => g.links.length);
  // 맨 위의 '자주 쓰는 페이지'는 전체 폭을 쓰고, 나머지 묶음끼리 줄을 맞춥니다.
  const first = groups[0]?.id === FAV ? 1 : 0, n = groups.length, rest = (n - first) % 3;
  const shape = (g, i) => (i < first ? 'full' : rest === 1 && i === n - 1 ? 'full' : rest === 2 && i >= n - 2 ? 'half' : g.links.length > 6 ? 'many' : '');
  const link = (l) => el('a', { class: 'link', href: l.url, ...external }, icon(l.url), el('span', {}, l.label), isNew(l.updated) && el('span', { class: 'tag' }, 'new'));
  const cards = groups.map((g, i) => el('section', { class: `group tone${g.tone} ${shape(g, i)}` },
    el('h2', {}, g.name),
    el('div', { class: 'links' }, nest(g.links).map((l) => (l.subs.length ? el('div', { class: 'bundle' }, link(l), el('div', { class: 'subs', role: 'group', 'aria-label': `${l.label} 하위 페이지` }, l.subs.map(link))) : link(l))))));
  cards.splice(Math.max(0, groups.findIndex((g) => g.id === FAV)), 0, today);
  $('#groups').replaceChildren(...cards);
  $('#groups').hidden = !groups.length && today.hidden;
  $('#empty').hidden = groups.length > 0;
  $('#empty').textContent = '아직 등록된 링크가 없습니다.';
}
function show(next) {
  data = next;
  $('#greeting').textContent = data.greeting;
  $('#greeting').hidden = !data.greeting;
  $('#notices').hidden = !data.notices.length;
  $('#notices ul').replaceChildren(...data.notices.map((n) => el('li', {},
    n.url ? el('a', { href: n.url, ...external }, n.title) : el('span', {}, n.title),
    n.end && el('small', {}, `${+n.end.slice(5, 7)}월 ${+n.end.slice(8)}일까지`))));
  draw();
}

showHome(show);
// 오늘일정은 링크와 따로 받아, 문서가 늦거나 안 돼도 링크는 그대로 나옵니다.
showAgenda((got) => {
  today.hidden = !got || got.show === false || !(got.events.length || got.at);
  if (!today.hidden) todayBox(today, got.events);
  if (data) $('#groups').hidden = today.hidden && $('#groups').children.length < 2;
});
// 링크를 다 보여 준 뒤 한가할 때 캘린더를 미리 받아 두어 플랜 화면이 바로 열리게 합니다. 실패해도 이 화면에는 영향이 없습니다.
const later = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
const ahead = () => later(() => showCalendar(() => {}).catch(() => {}));
if (document.readyState === 'complete') setTimeout(ahead, 2000); else window.addEventListener('load', () => setTimeout(ahead, 2000));
