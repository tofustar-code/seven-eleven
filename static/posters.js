// 여행포스터 만들기의 '저장한 여행'. 구글 서버에 쌓아 두고 불러와 고치거나 지웁니다.
// 입력 칸과 명령문은 tools/travel-poster.html이 맡고, 둘은 window.trip으로 이어집니다.
import { api, el, onReturn, session } from './common.js?v=20270101d';

const { trip } = window, $ = (id) => document.getElementById(id), FEW = 5;
let trips = session.get('posters')?.data.posters || [], all = false, busy = false, turn = 0;

const date = (ms) => { const d = new Date(ms); return `${d.getFullYear() === new Date().getFullYear() ? '' : `${d.getFullYear()}년 `}${d.getMonth() + 1}월 ${d.getDate()}일`; };
const newId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10).padEnd(8, '0')}`;
const nameOf = (t) => t.data.title || '제목 없는 여행';
const dirty = () => !!trip.file && trip.file.saved !== trip.text();

function say(text, bad, login) {
  $('boxMsg').className = `msg ${bad ? 'bad' : ''}`;
  $('boxMsg').replaceChildren(text, ...(login ? [' ', el('a', { href: '../login.html?next=travel' }, '로그인하기')] : []));
}
function explain(e, doing) {
  if (e.status === 401) { session.clear(); trips = []; draw(); say('로그인이 풀렸습니다. 적던 내용은 이 브라우저에 남아 있습니다.', true, true); return; }
  say(e.status === 404 ? '구글 서버 코드가 예전 것이라 저장한 여행을 쓸 수 없습니다. 새 Code.gs를 배포해 주세요.'
    : e.status === 409 ? `${e.message} 아래 목록에서 다시 불러오거나, '새 여행으로 따로 저장'을 눌러 주세요.`
    : e.status === 410 ? `${e.message} 저장하기를 누르면 새 여행으로 저장합니다.`
    : e.status === undefined ? `${doing} 문제가 생겼습니다. 화면을 새로 고쳐 주세요.` : e.message, true);
  if (e.status === undefined) console.error(e);
}

// ---------- 화면 ----------
function draw() {
  const on = !!session.token, word = $('find').value.replace(/\s/g, '').toLowerCase();
  $('count').textContent = on && trips.length ? `${trips.length}개` : '';
  $('find').hidden = !on || trips.length <= FEW;
  const found = word ? trips.filter((t) => `${t.data.title}${t.data.place}`.replace(/\s/g, '').toLowerCase().includes(word)) : trips;
  const list = all || word ? found : found.slice(0, FEW);
  $('trips').replaceChildren(...list.map((t) => {
    const now = trip.file?.id === t.id, when = trip.period(t.data);
    return el('li', { class: now ? 'now' : null },
      el('div', {}, el('b', {}, nameOf(t)), now && el('i', {}, '고치는 중'), el('small', {}, [when, t.data.place, `${date(t.at)} 저장`].filter(Boolean).join(' · '))),
      el('div', { class: 'ops' },
        el('button', { type: 'button', disabled: busy, 'aria-label': `${nameOf(t)} 불러오기`, onclick: () => open(t) }, '불러오기'),
        el('button', { type: 'button', disabled: busy, 'aria-label': `${nameOf(t)} 지우기`, onclick: () => erase(t) }, '지우기')));
  }));
  if (on && word && !found.length) $('trips').append(el('li', {}, '찾는 여행이 없습니다.'));
  $('bAll').hidden = !!word || trips.length <= FEW;
  $('bAll').textContent = all ? '최근 것만 보기' : `모두 보기(${trips.length}개)`;
  keepBar();
}
function keepBar() {
  const on = !!session.token, { file } = trip;
  $('keep').hidden = !on;
  $('bSave').textContent = busy ? '저장하는 중…' : file ? '고친 내용 저장' : '저장하기';
  $('bSave').disabled = busy || (!!file && !dirty());
  $('bCopyTrip').hidden = !file;
  $('bCopyTrip').disabled = busy;
  $('fileState').textContent = !file ? '아직 서버에 저장하지 않은 여행입니다.' : dirty() ? '고친 내용을 아직 서버에 저장하지 않았습니다.' : '서버에 저장된 내용과 같습니다.';
}

// ---------- 저장, 불러오기, 지우기 ----------
function put(t) { trips = [t, ...trips.filter((x) => x.id !== t.id)].sort((a, b) => b.at - a.at); keep(); }
function keep() { turn++; session.put('posters', { posters: trips }); }
async function work(doing, fn) {
  if (busy) return;
  busy = true; draw();
  try { await fn(); } catch (e) { explain(e, doing); } finally { busy = false; draw(); }
}
function save(asNew) {
  if (!trip.data.title.trim()) { $('fileState').textContent = '여행 제목을 적은 뒤 저장해 주세요.'; $('title').focus(); return; }
  return work('저장하는 중에', async () => {
    const text = trip.text(), data = JSON.parse(text);
    // 답을 못 받아 다시 눌러도 같은 여행이 두 번 쌓이지 않도록, 처음 저장할 때 정한 번호를 기억합니다.
    const file = !asNew && trip.file ? trip.file : { id: (!asNew && trip.pending) || newId(), rev: 0 };
    if (!asNew && !trip.file) trip.pending = file.id;
    try {
      const send = (rev) => api('poster/save', { id: file.id, rev, data });
      // 처음 저장한 답을 못 받은 뒤 더 고쳤으면, 서버에는 내가 보낸 첫 판이 있으므로 그 위에 저장합니다.
      const got = await send(file.rev).catch((e) => { if (e.status === 409 && !file.rev) return send(1); throw e; });
      trip.pending = '';
      trip.setFile({ id: got.id, rev: got.rev, saved: text });
      put({ ...got, data });
      say('');
      trip.toast(asNew ? '새 여행으로 저장했습니다.' : '저장했습니다.');
    } catch (e) {
      if (e.status === 410) { trip.setFile(null); trips = trips.filter((t) => t.id !== file.id); keep(); }
      if (e.status === 409) { busy = false; explain(e); refresh(true); return; }
      throw e;
    }
  });
}
function open(t) {
  trip.load(t.data, { id: t.id, rev: t.rev }, `'${nameOf(t)}' 여행을 불러왔습니다.`);
  say('');
}
function erase(t) {
  if (!confirm(`'${nameOf(t)}' 여행을 서버에서 지울까요?`)) return;
  return work('지우는 중에', async () => {
    await api('poster/delete', { id: t.id, rev: t.rev });
    trips = trips.filter((x) => x.id !== t.id);
    keep();
    if (trip.file?.id === t.id) trip.setFile(null); // 적힌 내용은 그대로 두어 다시 저장할 수 있습니다
    say('');
    trip.toast(`'${nameOf(t)}' 여행을 지웠습니다.`, () => { work('되살리는 중에', async () => { put({ ...(await api('poster/save', { id: t.id, rev: 0, data: t.data })), data: t.data }); }); });
  });
}
async function refresh(quiet) {
  if (!session.token) { trips = []; draw(); return say('로그인하면 여행을 서버에 저장하고, 나중에 불러와 다시 쓸 수 있습니다.', false, true); }
  const mine = turn;
  if (!trips.length && !quiet) say('저장한 여행을 불러오는 중입니다…');
  try {
    const got = await api('posters');
    if (mine !== turn) return; // 그사이 저장하거나 지웠으면 늦게 온 목록을 버립니다
    trips = got.posters;
    session.put('posters', got);
    if (!quiet) say(trips.length ? '' : "아직 저장한 여행이 없습니다. 아래에 적고 '저장하기'를 누르면 여기에 쌓입니다.");
    const { file } = trip, same = file && trips.find((t) => t.id === file.id);
    if (file && !same) { trip.setFile(null); say('적던 여행은 다른 기기나 창에서 지운 것입니다. 저장하기를 누르면 새 여행으로 저장합니다.', true); }
    else if (same && same.rev !== file.rev && !dirty()) trip.load(same.data, { id: same.id, rev: same.rev });
    draw();
  } catch (e) { explain(e, '불러오는 중에'); }
}

$('bSave').onclick = () => save(false);
$('bCopyTrip').onclick = () => save(true);
$('bAll').onclick = () => { all = !all; draw(); };
$('find').oninput = draw;
addEventListener('tripchange', draw);
$('box').hidden = false;
draw();
refresh();
onReturn(() => refresh(true));
