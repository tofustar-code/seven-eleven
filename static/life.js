// 인생 후반전: 퇴직까지 남은 날, 올해의 목표, 1년 한 장, 하고 싶은 일, 웹페이지 인계 지도, 학년말 자료 정리
import { $, api, day as dayText, dialog, el, leave, onReturn, session, toast } from './common.js?v=20261230b';

const RETIRE = 2036; // 퇴직 날짜를 정하기 전에 쓰는 어림한 해
// 퇴직까지 남은 해에 따라 할 일. [남은 해가 이보다 크거나 같으면, 이름, 할 일]
const STAGES = [[9, '알아보기', '퇴직 날짜와 연금을 확인하고, 한 해 생활비를 재 봅니다.'], [7, '작게 해 보기', '하고 싶은 일 세 가지를 주말과 방학에 시험해 봅니다.'], [4, '쌓기', '고른 일로 책, 강의, 웹페이지처럼 보여 줄 것을 만듭니다.'], [2, '넓히기', '만든 것을 밖에서 써 보고, 예상 생활비로 한 해를 살아 봅니다.'], [-Infinity, '넘기기', '웹페이지와 자료를 넘기고, 학생 자료를 지웁니다.']];
const PAGE = [['work', '수업과 일'], ['group', '모임과 사람'], ['travel', '여행'], ['money', '돈', '금액은 가계부에 있으니 느낌만 적습니다.'], ['health', '몸과 마음'], ['learned', '배운 것'], ['next', '내년에 꼭 할 한 가지']];
const PLANS = { '': '아직 정하지 않음', give: '이어 주기', close: '닫기', take: '가져가기' };
// 처음 보이는 제안. 고르면 고른 것이 남습니다.
const ADVICE = { 'seven-eleven': 'take', stock: 'take', gagyebu: 'take', jinhak: 'take', moim: 'take', 'happy-journey': 'give', 'cheonan-goip': 'give', deobureosup: 'give', 'casg-honors': 'give', 'Baekdok-Club': 'give', dream: 'give', Career_Counseling: 'close', 'my-dream-story': 'close' };
const TIDY = ['진로 플랫폼: 졸업생과 지난 학생의 회원 정보, 상담 기록 지우기', '백독도서관: 지난 기수의 회원과 글 정리하기', '드림낙서2: 활동을 마친 저자의 접속 막기', '고입지원단, 더불어숲: 떠난 교직원의 접속 막기', '구글 문서의 공유를 하나씩 열어 "제한됨"인지 보기', '외장하드의 비공개 폴더에서 지난 학생 자료 지우기', '지운 자료가 남지 않게 PC와 구글 드라이브의 휴지통 비우기', '모든 사이트의 백업을 새로 받고 오래된 백업 지우기', '이 사이트의 로그인한 기기 정리하기'];

// 하고 싶은 일의 예시. 누르면 내 목록에 담깁니다.
const IDEAS = {
  '일과 나눔': ['진로상담 이야기를 책으로 내기', '청소년 진로 강의 다니기', '작은 도서관에서 상담 봉사하기', '후배 교사의 멘토 되기', '이웃에게 웹페이지 만드는 법 가르치기'],
  '배움': ['외국어 하나로 여행 대화하기', '악기 하나를 배워 한 곡 연주하기', '그림이나 붓글씨 배우기', '관심 있던 분야의 자격증 따기', '대학이나 평생교육원 강의 듣기'],
  '여행': ['제주에서 한 달 살기', '외국 한 도시에서 한 달 살기', '걷는 길 하나를 끝까지 걷기', '기차로 전국의 작은 역 다니기', '가족과 해마다 한 번 여행하기'],
  '몸과 마음': ['일주일에 세 번 운동하기', '집 가까운 산을 철마다 오르기', '10km 달리기 대회에 나가기', '아침마다 일기 쓰기', '한 달에 하루 휴대폰 없이 지내기'],
  '사람': ['오래 못 만난 친구 찾아가기', '모임 친구들과 1박 여행 가기', '부모님이나 가족의 이야기를 글로 남기기', '고마운 사람 열 명에게 편지 쓰기', '새 모임 하나 시작하기'],
  '집과 취미': ['텃밭 가꾸기', '한 달에 책 네 권 읽기', '제철 요리 열 가지 익히기', '사진을 골라 가족 앨범 만들기', '물건을 절반으로 줄이기'],
};

let data = null, rev = 0, links = [], today = '', saving = Promise.resolve(), pending = 0;
const newId = () => crypto.randomUUID().slice(0, 8);
const button = (label, onclick, cls = 'small') => el('button', { type: 'button', class: `btn ${cls}`, onclick }, label);
const year = () => +today.slice(0, 4);
const fill = (d) => ({ v: 1, day: '', goals: [], years: [], wishes: [], sites: [], ...d, tidy: { day: '', items: null, done: [], ...d?.tidy } });
const items = () => data.tidy.items || TIDY.map((text, i) => ({ id: `t${i}`, text }));

// ---------- 저장 ----------
// 바꾸면 바로 저장합니다. 연달아 바꾸면 차례로 보내고, 실패하면 서버의 내용으로 되돌립니다.
function change(fn, message) {
  fn(data);
  draw();
  const content = structuredClone(data);
  pending++;
  saving = saving.then(async () => {
    rev = (await api('life/save', { data: content, rev })).rev;
    session.put('life', { today, rev, data: content, links });
    if (message) toast(message);
  }).catch(async (e) => {
    if (e.status === 401) return leave();
    toast(old(e));
    await receive().catch(() => {});
  }).finally(() => { pending--; });
  return saving;
}
const old = (e) => (e.status === 404 ? '구글 서버 코드가 예전 것입니다. 새 Code.gs를 붙여 넣고 새 버전으로 배포해 주세요.' : e.message);
window.addEventListener('beforeunload', (e) => { if (pending) e.preventDefault(); });
async function receive() {
  const r = await api('life');
  session.put('life', r);
  take(r);
}
function take(r) { ({ rev, links, today } = r); data = fill(r.data); $('#empty').hidden = true; draw(); }

// ---------- 입력 창 ----------
function ask(title, fields, onsave, ondelete) {
  const form = el('form', { onsubmit: (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(form)); for (const k in f) f[k] = f[k].trim(); d.close(); onsave(f); } }, fields.flat(),
    el('div', { class: 'actions' }, ondelete && button('삭제', () => { if (confirm('삭제할까요?')) { d.close(); ondelete(); } }, 'danger left'), button('취소', () => d.close(), ''), el('button', { class: 'btn main' }, '저장')));
  const d = dialog(title, form);
}
const input = (label, name, value, props = {}, hint) => el('label', { class: 'field' }, el('span', {}, label), el(props.rows ? 'textarea' : 'input', { name, value: value || '', ...props }), hint && el('small', {}, hint));
const remove = (list, x) => list.splice(list.indexOf(x), 1);
const step = (title, ...more) => el('div', { class: 'step' }, el('h2', {}, title), more);
const calendar = (title, d) => { const next = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10).replaceAll('-', ''); return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${d.replaceAll('-', '')}/${next}` })}`; };

// ---------- 한눈에 ----------
function left() {
  const [y, m, d] = data.day.split('-').map(Number), [ty, tm, td] = today.split('-').map(Number);
  let months = (y - ty) * 12 + m - tm;
  if (d < td) months--;
  return { days: Math.round((Date.parse(data.day) - Date.parse(today)) / 864e5), years: Math.floor(months / 12), months: months % 12 };
}
const editDay = () => ask('퇴직 날짜', [input('퇴직하는 날', 'day', data.day, { type: 'date' }, '아직 모르면 비워 둡니다. 정년 날짜는 행정실에서 확인하세요.')], (f) => change(() => { data.day = f.day; }));
const stageOf = (y, end) => STAGES.findIndex(([n]) => end - y >= n);
function countdown() {
  const end = data.day ? +data.day.slice(0, 4) : RETIRE, from = Math.max(1950, Math.min(year(), end - 9)), at = stageOf(year(), end), l = data.day && left(), past = l && l.days <= 0;
  const list = Array.from({ length: Math.min(40, Math.max(1, end - from + 1)) }, (_, i) => from + i);
  return el('section', { class: 'count' },
    el('p', { class: 'count-label' }, past ? '퇴직한 지' : '퇴직까지'),
    el('p', { class: 'count-num' }, !l ? `약 ${Math.max(0, end - year())}년` : past ? `${(-l.days).toLocaleString('ko-KR')}일` : [l.years && `${l.years}년`, l.months && `${l.months}개월`].filter(Boolean).join(' ') || `${l.days}일`),
    el('p', { class: 'count-day' }, l ? past ? dayText(data.day) : `${dayText(data.day)}까지 ${l.days.toLocaleString('ko-KR')}일 남았습니다.` : '퇴직 날짜를 정하면 남은 날을 셉니다.', button(data.day ? '날짜 고치기' : '날짜 정하기', editDay)),
    !past && el('ol', { class: 'road', 'aria-label': '퇴직까지의 해' }, list.map((y) => { const s = stageOf(y, end); return el('li', { class: `s${s}${y === year() ? ' here' : ''}`, 'aria-current': y === year() && 'step' }, el('b', {}, String(y)), (y === from || stageOf(y - 1, end) !== s) && el('span', {}, STAGES[s][1])); })),
    !past && el('p', { class: 'count-now' }, el('b', {}, STAGES[at][1]), STAGES[at][2]));
}
function goalForm(g, y) {
  ask(g ? '목표 고치기' : `${y}년 목표 추가`, [input('목표', 'text', g?.text, { maxlength: 200, required: true }), input('해', 'year', String(g?.year || y), { type: 'number', min: 1950, max: 2150, required: true })],
    (f) => f.text && change(() => { if (g) Object.assign(g, { text: f.text, year: +f.year }); else data.goals.push({ id: newId(), year: +f.year, text: f.text, done: false }); }), g && (() => change(() => remove(data.goals, g))));
}
function goals(y) {
  const list = data.goals.filter((g) => g.year === y);
  return el('section', {}, step(`${y}년 목표`, button('목표 추가', () => goalForm(null, y))),
    list.length ? el('ul', { class: 'ticks' }, list.map((g) => el('li', { class: g.done && 'done' }, el('label', {}, el('input', { type: 'checkbox', checked: g.done, onchange: () => change(() => { g.done = !g.done; }) }), el('span', {}, g.text)), button('고치기', () => goalForm(g, y))))) : el('p', { class: 'hint' }, '적어 둔 목표가 없습니다. 세 가지를 넘기지 않으면 지키기 쉽습니다.'));
}
function nowPart() {
  const y = year(), december = +today.slice(5, 7) === 12, mine = [...data.years].sort((a, b) => b.year - a.year);
  return [countdown(), goals(y), (december || data.goals.some((g) => g.year === y + 1)) && goals(y + 1),
    el('section', {}, step('해마다 돌아보기', button(data.years.some((p) => p.year === y) ? `${y}년 고치기` : `${y}년 한 장 쓰기`, () => pageForm(y))),
      mine.length ? mine.map((p) => el('a', { class: 'past', href: `#years/${p.year}` }, el('b', {}, `${p.year}년`), el('span', {}, PAGE.map(([k]) => p[k]).find(Boolean) || ''))) : el('p', { class: 'hint' }, '한 해를 한 쪽으로 남깁니다. 열 장이 모이면 책의 뼈대가 됩니다.'))];
}

// ---------- 1년 한 장 ----------
function pageForm(y) {
  const p = data.years.find((x) => x.year === y);
  ask(`${y}년 한 장`, [el('p', { class: 'hint' }, '한 칸에 두세 문장이면 넉넉합니다. 비워 두어도 됩니다. 학생과 동료의 이름은 적지 않습니다.'), PAGE.map(([k, label, hint]) => input(label, k, p?.[k], { rows: 3, maxlength: 500 }, hint))],
    (f) => { if (!p && !Object.values(f).some(Boolean)) return toast('적은 내용이 없어 저장하지 않았습니다.'); location.hash = `years/${y}`; change(() => { if (p) Object.assign(p, f); else data.years.push({ year: y, ...f }); }, '저장했습니다.'); }, p && (() => change(() => remove(data.years, p))));
}
function yearsPart(pick) {
  const list = [...data.years].sort((a, b) => b.year - a.year), p = list.find((x) => x.year === +pick) || list[0], y = year();
  const other = () => ask('다른 해 쓰기', [input('해', 'year', String(y - 1), { type: 'number', min: 1950, max: 2150, required: true })], (f) => pageForm(+f.year));
  const goalsOf = p && data.goals.filter((g) => g.year === p.year);
  return [el('section', {}, step('1년 한 장', !data.years.some((x) => x.year === y) && button(`${y}년 쓰기`, () => pageForm(y), 'small main'), button('다른 해 쓰기', other)),
    p ? el('nav', { class: 'chips', 'aria-label': '해 고르기' }, list.map((x) => el('a', { class: 'btn small', href: `#years/${x.year}`, 'aria-current': x === p && 'true' }, `${x.year}년`))) : el('p', { class: 'hint' }, '아직 쓴 해가 없습니다. 해마다 12월에 한 장씩 씁니다.')),
  p && el('article', { class: 'paper' }, el('h2', {}, `${p.year}년`), el('dl', {}, PAGE.filter(([k]) => p[k]).map(([k, label]) => el('div', {}, el('dt', {}, label), el('dd', {}, p[k]))), goalsOf.length > 0 && el('div', {}, el('dt', {}, '그해의 목표'), el('dd', {}, goalsOf.map((g) => `${g.done ? '✓' : '·'} ${g.text}`).join('\n'))))),
  p && el('div', { class: 'actions' }, button('고치기', () => pageForm(p.year), ''), button('인쇄, PDF로 저장', () => print(), 'main'))];
}

// ---------- 하고 싶은 일 ----------
function wishesPart() {
  const picked = data.wishes.filter((w) => w.pick).length, box = el('input', { name: 'text', maxlength: 200, required: true, 'aria-label': '하고 싶은 일', placeholder: '예: 제주에서 한 달 살기', autocomplete: 'off' });
  const edit = (w) => ask('하고 싶은 일 고치기', [input('하고 싶은 일', 'text', w.text, { maxlength: 200, required: true })], (f) => f.text && change(() => { w.text = f.text; }), () => change(() => remove(data.wishes, w)));
  return el('section', {}, step('하고 싶은 일', el('span', { class: 'count-of' }, `${data.wishes.length} / 30, 고른 것 ${picked} / 3`)),
    el('p', { class: 'hint' }, '떠오르는 대로 30가지를 적고, 그 가운데 먼저 해 볼 세 가지를 고릅니다.'),
    el('form', { class: 'quick', onsubmit: (e) => { e.preventDefault(); const text = box.value.trim(); if (!text) return; if (data.wishes.length >= 100) return toast('100가지까지 적을 수 있습니다.'); change(() => data.wishes.push({ id: newId(), text, pick: false })); $('.quick input')?.focus(); } }, box, el('button', { class: 'btn main' }, '더하기')),
    data.wishes.length > 0 && el('p', { class: 'hint' }, '왼쪽 네모를 누르면 먼저 해 볼 일로 고릅니다.'),
    data.wishes.length > 0 && el('ol', { class: 'ticks wishes' }, data.wishes.map((w) => el('li', { class: w.pick && 'pick' }, el('label', {}, el('input', { type: 'checkbox', checked: w.pick, onchange: (e) => { if (!w.pick && picked >= 3) { e.target.checked = false; return toast('세 가지까지 고를 수 있습니다. 먼저 하나를 풀어 주세요.'); } change(() => { w.pick = !w.pick; }); } }), el('span', {}, w.text)), button('고치기', () => edit(w))))),
    ideas());
}
// 담은 예시는 목록에서 빠지고, 내 목록에서 지우면 다시 나옵니다.
let ideasOpen = null;
function ideas() {
  const have = new Set(data.wishes.map((w) => w.text)), rest = Object.entries(IDEAS).map(([k, list]) => [k, list.filter((t) => !have.has(t))]).filter(([, list]) => list.length), n = rest.reduce((sum, [, list]) => sum + list.length, 0);
  if (!n) return null;
  const add = (text) => { if (data.wishes.length >= 100) return toast('100가지까지 적을 수 있습니다.'); const top = $('.ideas').getBoundingClientRect().top; change(() => data.wishes.push({ id: newId(), text, pick: false }), '내 목록에 담았습니다.'); const now = $('.ideas'); if (now) { scrollBy(0, now.getBoundingClientRect().top - top); $('.ideas summary').focus({ preventScroll: true }); } }; // 목록이 길어져도 예시는 제자리에 둡니다
  return el('details', { class: 'ideas', open: ideasOpen ?? data.wishes.length < 30, ontoggle: (e) => { ideasOpen = e.target.open; } }, el('summary', {}, `예시에서 담기 (${n}가지)`),
    el('p', { class: 'hint' }, '마음에 드는 것을 누르면 내 목록에 들어갑니다. 담은 뒤 고치기에서 내 말로 바꿀 수 있습니다.'),
    rest.map(([k, list]) => el('div', { class: 'idea-row' }, el('h3', {}, k), el('div', {}, list.map((t) => el('button', { type: 'button', class: 'btn small', 'aria-label': `${t} 담기`, onclick: () => add(t) }, `+ ${t}`))))));
}

// ---------- 웹페이지 인계 지도 ----------
// 같은 저장소의 링크는 한 줄로 모읍니다. 메인 화면에 링크를 더하면 여기에도 나옵니다.
function sites() {
  const map = new Map();
  for (const l of links) {
    const u = new URL(l.url), key = u.pathname.split('/')[1];
    if (!key) continue;
    if (!map.has(key)) map.set(key, { key, url: `${u.origin}/${key}/`, names: [] });
    const name = l.name.split('>')[0].trim();
    if (!/관리자$/.test(name) && !map.get(key).names.includes(name)) map.get(key).names.push(name);
  }
  return [...map.values()].map((s) => ({ ...s, name: s.names.length > 2 ? `${s.names.slice(0, 2).join(', ')} 외 ${s.names.length - 2}개` : s.names.join(', ') || s.key, my: data.sites.find((x) => x.key === s.key) || { key: s.key, plan: '', who: '', wipe: '', note: '' } }));
}
function siteForm(s) {
  const now = s.my.plan || ADVICE[s.key] || '';
  ask(s.name, [el('label', { class: 'field' }, el('span', {}, '퇴직하거나 학교를 옮길 때'), el('select', { name: 'plan' }, Object.entries(PLANS).map(([v, t]) => el('option', { value: v, selected: v === now }, t)))),
    input('맡을 사람이나 자리', 'who', s.my.who, { maxlength: 60 }, '이름 대신 "다음 진로부장"처럼 자리로 적으면 바뀌어도 고치지 않아도 됩니다.'), input('자료 지울 때', 'wipe', s.my.wipe, { maxlength: 100, placeholder: '예: 해마다 2월, 졸업한 학년' }), input('메모', 'note', s.my.note, { rows: 3, maxlength: 300 }, '비밀번호와 복구 코드는 적지 않습니다.')],
  (f) => change(() => { const had = data.sites.find((x) => x.key === s.key); if (had) Object.assign(had, f); else data.sites.push({ key: s.key, ...f }); }));
}
function sitesPart() {
  const list = sites(), decided = list.filter((s) => s.my.plan).length;
  return el('section', {}, step('웹페이지 인계 지도', el('span', { class: 'count-of' }, `${list.length}곳 가운데 ${decided}곳 정함`)),
    el('p', { class: 'hint' }, '웹페이지마다 이어 줄지, 닫을지, 가져갈지 미리 정해 둡니다. 이어 줄 때는 저장소뿐 아니라 구글 시트와 서버의 주인도 함께 바꿔야 합니다.'),
    list.length ? el('ul', { class: 'handover' }, list.map((s) => el('li', {}, el('div', {}, el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.name), el('small', {}, [s.my.who && `맡을 사람: ${s.my.who}`, s.my.wipe && `자료 지울 때: ${s.my.wipe}`, s.my.note].filter(Boolean).join(' · '))),
      el('span', { class: `plan ${s.my.plan || 'none'}` }, s.my.plan ? PLANS[s.my.plan] : ADVICE[s.key] ? `제안: ${PLANS[ADVICE[s.key]]}` : '정하지 않음'), button('정하기', () => siteForm(s))))) : el('p', { class: 'hint' }, '등록된 웹페이지가 없습니다.'),
    list.length > 0 && el('div', { class: 'actions' }, button('인쇄, PDF로 저장', () => print(), '')));
}

// ---------- 학년말 자료 정리의 날 ----------
function tidyPart() {
  const y = data.tidy.day && data.tidy.day >= `${year()}-01-01` ? +data.tidy.day.slice(0, 4) : +today.slice(5, 7) > 2 ? year() + 1 : year(), list = items(), did = (i) => data.tidy.done.some((x) => x.id === i.id && x.year === y), n = list.filter(did).length;
  const own = () => { data.tidy.items ||= items(); return data.tidy.items; }, set = data.tidy.day.startsWith(String(y));
  const setDay = () => ask('자료 정리의 날', [input('날짜', 'day', set ? data.tidy.day : `${y}-02-`, { type: 'date' }, '봄방학 가운데 하루를 권합니다.')], (f) => change(() => { data.tidy.day = f.day; }));
  const form = (i) => ask(i ? '정리할 일 고치기' : '정리할 일 추가', [input('할 일', 'text', i?.text, { maxlength: 200, required: true })], (f) => f.text && change(() => { const all = own(); if (i) all.find((x) => x.id === i.id).text = f.text; else all.push({ id: newId(), text: f.text }); }), i && (() => change(() => { data.tidy.items = own().filter((x) => x.id !== i.id); data.tidy.done = data.tidy.done.filter((x) => x.id !== i.id); })));
  return el('section', {}, step(`${y}년 자료 정리의 날`, el('span', { class: 'count-of' }, `${list.length}가지 가운데 ${n}가지 마침`)),
    el('p', { class: 'day-line' }, set ? dayText(data.tidy.day) : '아직 날을 정하지 않았습니다.', button(set ? '날짜 고치기' : '날짜 정하기', setDay), set && el('a', { class: 'btn small', href: calendar('학년말 자료 정리의 날', data.tidy.day), target: '_blank', rel: 'noopener noreferrer' }, '구글 캘린더에 넣기')),
    el('p', { class: 'hint' }, '지우기 전에 남겨야 하는 기록인지 학교의 보존 기간을 확인합니다. 여기서 표시해도 자료가 지워지지는 않습니다.'),
    el('ul', { class: 'ticks' }, list.map((i) => el('li', { class: did(i) && 'done' }, el('label', {}, el('input', { type: 'checkbox', checked: did(i), onchange: () => change(() => { if (did(i)) data.tidy.done = data.tidy.done.filter((x) => !(x.id === i.id && x.year === y)); else data.tidy.done.push({ id: i.id, year: y }); }) }), el('span', {}, i.text)), button('고치기', () => form(i))))),
    el('div', { class: 'actions' }, button('할 일 추가', () => form(null), '')));
}

// ---------- 백업 ----------
function backup() {
  const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify({ life: data }, null, 2)], { type: 'application/json' })), download: `인생후반전-백업-${today}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const file = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
  const f = file.files[0];
  let got = null;
  try { got = JSON.parse(await f.text()).life; } catch { /* 아래에서 안내 */ }
  file.value = '';
  if (got?.v !== 1) return toast('인생 후반전의 백업 파일이 아닙니다.');
  if (confirm('지금 내용을 백업 파일의 내용으로 모두 바꿀까요?')) change(() => { data = fill(got); }, '백업 파일의 내용으로 바꿨습니다.');
} });

// ---------- 화면 ----------
const PARTS = { now: nowPart, years: yearsPart, wishes: wishesPart, sites: sitesPart, tidy: tidyPart };
function draw() {
  if (!data) return;
  const [name, more] = location.hash.slice(1).split('/'), part = PARTS[name] ? name : 'now';
  for (const a of document.querySelectorAll('.parts a')) if (a.hash === `#${part}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  $('#view').replaceChildren(...[PARTS[part](more)].flat().filter(Boolean), el('p', { class: 'keep' }, '이 화면의 내용은 관리 화면의 백업에 들어가지 않습니다.', button('백업 내려받기', backup), button('백업 불러오기', () => file.click()), file));
}
window.addEventListener('hashchange', draw);
async function open(again) {
  if (!session.token) return leave();
  const last = session.get('life');
  if (last && !again) try { take(last.data); } catch (e) { console.error(e); }
  try { if (!pending) { const r = await api('life'); session.put('life', r); if (!pending && !$('dialog[open]')) take(r); else rev = Math.max(rev, r.rev); } } catch (e) {
    if (e.status === 401) return leave();
    if (e.status === undefined) console.error(e);
    if (data) return toast(old(e));
    $('#empty').replaceChildren(old(e), el('br'), button('다시 시도', () => { $('#empty').textContent = '불러오는 중입니다…'; open(true); }, ''));
  }
}
open();
onReturn(() => open(true));
