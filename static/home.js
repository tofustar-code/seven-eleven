import { $, el, nest, showHome } from './common.js?v=20261226b';
import { dayName, dot, own, showCalendar, span, upcoming } from './calendar.js?v=20261226b';
import { sky } from './sky.js?v=20261226b';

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
const plain = (s) => s.normalize('NFC').toLowerCase().replace(/\s/g, '');

const FAV = 'fav'; // 맨 위에 전체 폭으로 놓는 '자주 쓰는 페이지' 묶음의 id

let data = null;
const isNew = (d) => d && (Date.parse(data.today) - Date.parse(d)) / 864e5 < 7;
function draw(query) {
  const q = plain(query);
  const groups = data.groups.map((g, i) => ({ ...g, tone: i % 7, links: q ? g.links.filter((l) => plain(g.name + l.name).includes(q)) : g.links })).filter((g) => g.links.length);
  // 맨 위의 '자주 쓰는 페이지'는 전체 폭을 쓰고, 나머지 묶음끼리 줄을 맞춥니다.
  const first = groups[0]?.id === FAV ? 1 : 0, n = groups.length, rest = (n - first) % 3;
  const shape = (g, i) => (i < first ? 'full' : rest === 1 && i === n - 1 ? 'full' : rest === 2 && i >= n - 2 ? 'half' : g.links.length > 6 ? 'many' : '');
  const link = (l) => el('a', { class: 'link', href: l.url, ...external }, icon(l.url), el('span', {}, l.label), isNew(l.updated) && el('span', { class: 'tag' }, '새로 바뀜'));
  $('#groups').replaceChildren(...groups.map((g, i) => el('section', { id: `g${i}`, class: `group tone${g.tone} ${shape(g, i)}` },
    el('h2', {}, g.name),
    el('div', { class: 'links' }, nest(g.links).map((l) => (l.subs.length ? el('div', { class: 'bundle' }, link(l), el('div', { class: 'subs', role: 'group', 'aria-label': `${l.label} 하위 페이지` }, l.subs.map(link))) : link(l)))))));
  // 분류마다 집 한 채. 창문은 링크 수만큼 납니다.
  if (!q) $('#town').replaceChildren(...groups.map((g, i) => el('a', { href: `#g${i}`, class: `house tone${g.tone} roof${i % 3}`, onclick: (e) => { e.preventDefault(); $(`#g${i}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } }, el('span', { class: 'wall', 'aria-hidden': 'true' }, Array.from({ length: Math.min(12, Math.max(3, g.links.length)) }, () => el('i'))), el('b', {}, g.id === FAV ? '즐겨찾기' : g.name))));
  $('#groups').hidden = !groups.length;
  $('#empty').hidden = groups.length > 0;
  $('#empty').textContent = q ? `"${query.trim()}"에 맞는 링크가 없습니다.` : '아직 등록된 링크가 없습니다.';
}
function show(next) {
  data = next;
  $('#greeting').textContent = data.greeting;
  $('#greeting').hidden = !data.greeting;
  $('#notices').hidden = !data.notices.length;
  $('#notices ul').replaceChildren(...data.notices.map((n) => el('li', {},
    n.url ? el('a', { href: n.url, ...external }, n.title) : el('span', {}, n.title),
    n.end && el('small', {}, `${+n.end.slice(5, 7)}월 ${+n.end.slice(8)}일까지`))));
  drawNext();
  draw($('#search').value);
}
// 다가오는 일정 다섯 개. 링크 화면과 따로 받아 그립니다.
let calendar = null, note = '';
function drawNext() {
  const list = upcoming([...(calendar?.events || []), ...own(data?.plans || [])], 5), say = $('#next p');
  $('#next ul').replaceChildren(...list.map((e) => el('li', {}, dot(e), el('span', {}, e.title), el('small', {}, e.end ? span(e) : `${dayName(e.start)}${e.time ? ` ${e.time}` : ''}`))));
  say.textContent = note || (list.length ? '' : '다가오는 일정이 없습니다.');
  say.hidden = !say.textContent;
  $('#next').hidden = false;
}
$('#search').addEventListener('input', (e) => { if (data) draw(e.target.value); });

showHome(show);
showCalendar((got, message) => { calendar = got; note = message; drawNext(); });
