import { $, el, lastDay, period, setupAccount, showHome } from './common.js';

const external = { target: '_blank', rel: 'noopener noreferrer' };
const plain = (s) => s.normalize('NFC').toLowerCase().replace(/\s/g, '');

let data = null;
const isNew = (d) => d && (Date.parse(data.today) - Date.parse(d)) / 864e5 < 7;
function draw(query) {
  const q = plain(query);
  const groups = data.groups.map((g, i) => ({ ...g, tone: i % 7, links: q ? g.links.filter((l) => plain(g.name + l.name).includes(q)) : g.links })).filter((g) => g.links.length);
  $('#groups').replaceChildren(...groups.map((g) => el('section', { class: `group tone${g.tone}` },
    el('h2', {}, g.name),
    el('div', { class: 'links' }, g.links.map((l) => el('a', { class: 'link', href: l.url, ...external }, el('span', {}, l.name), isNew(l.updated) && el('span', { class: 'tag' }, '새로 바뀜')))))));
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
