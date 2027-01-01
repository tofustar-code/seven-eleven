// 업무 도구 목록. 도구는 tools 폴더의 HTML 파일이고, 저마다 따로 돌아갑니다. 목록은 관리 화면에서 바꿉니다.
import { $, el, session, showHome } from './common.js?v=20270101c';
import { TOOLS } from './tool-list.js?v=20270101c';

const TONES = [4, 2, 0, 1, 3, 5, 6];
function show(data) {
  const list = data?.tools || TOOLS;
  if (data?.words?.lead) $('.tools-lead').textContent = data.words.lead;
  $('.tool-cards').replaceChildren(...list.map((t, i) => el('a', { class: `tool-card tone${TONES[i % 7]}`, href: t.url, ...(/^https?:/i.test(t.url) ? { target: '_blank', rel: 'noopener noreferrer' } : {}) },
    el('h2', {}, t.name), t.note && el('p', {}, t.note), el('span', {}, '열기'))));
  if (!list.length) $('.tool-cards').append(el('p', { class: 'hint' }, '보이는 도구가 없습니다.'));
}
if (session.token) show(session.get('home')?.data); // 서버의 답을 기다리지 않고 먼저 보여 줍니다
showHome(show);
