import { $, el, lastDay, period, setupAccount, showHome } from './common.js';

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

let data = null;
const isNew = (d) => d && (Date.parse(data.today) - Date.parse(d)) / 864e5 < 7;
function draw(query) {
  const q = plain(query);
  const groups = data.groups.map((g, i) => ({ ...g, tone: i % 7, links: q ? g.links.filter((l) => plain(g.name + l.name).includes(q)) : g.links })).filter((g) => g.links.length);
  const n = groups.length, rest = n % 3;
  const shape = (g, i) => (rest === 1 && i === n - 1 ? 'full' : rest === 2 && i >= n - 2 ? 'half' : g.links.length > 6 ? 'many' : '');
  $('#groups').replaceChildren(...groups.map((g, i) => el('section', { class: `group tone${g.tone} ${shape(g, i)}` },
    el('h2', {}, g.name),
    el('div', { class: 'links' }, g.links.map((l) => el('a', { class: 'link', href: l.url, ...external }, icon(l.url), el('span', {}, l.name), isNew(l.updated) && el('span', { class: 'tag' }, '새로 바뀜')))))));
  $('#groups').hidden = !groups.length;
  $('#empty').hidden = groups.length > 0;
  $('#empty').textContent = q ? `"${query.trim()}"에 맞는 링크가 없습니다.` : '아직 등록된 링크가 없습니다.';
}
function show(next) {
  data = next;
  setupAccount(data.me);
  $('#greeting').textContent = data.greeting;
  $('#greeting').hidden = !data.greeting;
  $('#notices').hidden = !data.notices.length;
  $('#notices ul').replaceChildren(...data.notices.map((n) => el('li', {},
    n.url ? el('a', { href: n.url, ...external }, n.title) : el('span', {}, n.title),
    n.end && el('small', {}, `${+n.end.slice(5, 7)}월 ${+n.end.slice(8)}일까지`))));
  const plans = data.plans.filter((p) => lastDay(p) >= data.today).slice(0, 3);
  $('#next').hidden = !plans.length;
  $('#next ul').replaceChildren(...plans.map((p) => el('li', {}, el('span', {}, p.title), el('small', {}, period(p)))));
  draw($('#search').value);
}
$('#search').addEventListener('input', (e) => { if (data) draw(e.target.value); });

showHome(show);
