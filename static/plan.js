import { $, el, lastDay, period, setupAccount, showHome } from './common.js';

function item(p, cls) {
  return el('article', { class: `plan ${cls}` }, el('time', {}, period(p)), el('div', {}, el('h3', {}, p.title), p.note && el('p', {}, p.note),
    p.url && el('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, '관련 자료 열기')));
}
function show(data) {
  setupAccount(data.me);
  const { plans, today } = data;
  const steps = [
    ['진행 중', 'now', plans.filter((p) => p.start <= today && lastDay(p) >= today)],
    ['예정', '', plans.filter((p) => p.start > today)],
    ['지난 계획', 'past', plans.filter((p) => lastDay(p) < today).reverse()],
  ];
  $('#list').replaceChildren(...steps.filter((s) => s[2].length).map(([name, cls, list]) => el('section', {}, el('h2', { class: 'step' }, name), list.map((p) => item(p, cls)))));
  $('#empty').textContent = '아직 등록된 Plan이 없습니다.';
  $('#empty').hidden = plans.length > 0;
}

showHome(show);
