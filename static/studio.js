// 이미지 제작: 사진과 그림 방식을 고르면 명령문을 만들어 ChatGPT나 제미나이로 넘깁니다.
// 고른 사진은 이 화면 안에서만 쓰고 서버로 보내지 않습니다.
import { $, el, period, showHome, toast } from './common.js?v=20261226b';
import { own, showCalendar, upcoming } from './calendar.js?v=20261226b';
import { PROMPTS } from './prompts.js?v=20261226b'; // 관리자 화면에서 고친 것이 없을 때 쓰는 기본 그림 방식

const SITES = [['ChatGPT', 'https://chatgpt.com/'], ['제미나이', 'https://gemini.google.com/app']];
const RATIOS = ['기본', '3:4', '4:5', '9:16', '1:1'];
const POSTER = { id: 'poster', name: 'Plan 포스터', hint: '다가오는 일정을 담은 포스터' };
const picked = { photo: null, style: null, ratio: RATIOS[0], extra: '', planId: '', open: false };
let plans = [], mine = [], events = [], ready = false, styles = PROMPTS;

const btn = (label, onclick, cls = '', props = {}) => el('button', { type: 'button', class: `btn ${cls}`, onclick, ...props }, label);
const plan = () => plans.find((p) => p.id === picked.planId) || plans[0];

// 다시 그린 뒤에도 누르던 자리에 머뭅니다.
function draw() {
  const id = document.activeElement?.id;
  $('#studio').replaceChildren(photoStep(), styleStep(), makeStep());
  if (id) document.getElementById(id)?.focus({ preventScroll: true });
}

// ---------- 1. 사진 ----------
function photoStep() {
  const input = el('input', { id: 'photo', class: 'unseen', type: 'file', accept: 'image/*', onchange: () => choosePhoto(input.files[0]) });
  const area = el('label', { class: 'photo', for: 'photo',
    ondragover: (e) => { e.preventDefault(); area.classList.add('over'); },
    ondragleave: () => area.classList.remove('over'),
    ondrop: (e) => { e.preventDefault(); area.classList.remove('over'); choosePhoto(e.dataTransfer.files[0]); } },
  picked.photo ? el('img', { src: picked.photo.url, alt: '고른 사진' }) : el('span', {}, el('strong', {}, '사진 고르기'), '눌러서 고르거나 끌어다 놓으세요'));
  return el('section', {}, el('h2', {}, '1. 사진 고르기'), input, area,
    picked.photo && el('div', { class: 'actions' }, btn('다른 사진', () => input.click()), btn('사진 빼기', () => { dropPhoto(); draw(); })),
    el('p', { class: 'hint' }, '사진은 이 사이트에 저장되지 않습니다. 함께 찍힌 분의 동의를 받은 사진만 써 주세요.'));
}
function dropPhoto() {
  if (picked.photo) URL.revokeObjectURL(picked.photo.url);
  picked.photo = null;
}
function choosePhoto(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) return toast('사진 파일을 골라 주세요.');
  dropPhoto();
  picked.photo = { file, url: URL.createObjectURL(file) };
  draw();
}

// ---------- 2. 그림 방식 ----------
function styleStep() {
  return el('section', {}, el('h2', {}, '2. 그림 방식 고르기'),
    el('div', { class: 'styles', role: 'group', 'aria-label': '그림 방식' }, [...styles, ...(plans.length ? [POSTER] : [])].map((s) =>
      el('button', { type: 'button', class: 'style', id: `style-${s.id}`, 'aria-pressed': String(s === picked.style), onclick: () => { picked.style = s; draw(); } },
        el('strong', {}, s.name), el('span', {}, s.hint)))));
}

// ---------- 3. 만들기 ----------
function makeStep() {
  const style = picked.style, title = el('h2', {}, '3. 만들기');
  if (!style) return el('section', {}, title, el('p', { class: 'hint' }, '그림 방식을 고르면 만들기 버튼이 나옵니다.'));
  const preview = el('pre', { class: 'prompt', tabindex: 0 }, promptText());
  const box = el('details', { class: 'prompt-box', open: picked.open, ontoggle: () => { picked.open = box.open; } }, el('summary', {}, '명령문 보기'), preview);
  const extra = el('input', { id: 'extra', maxlength: 200, placeholder: '예: 배경에 바다를 넣어 줘', value: picked.extra, oninput: () => { picked.extra = extra.value; preview.textContent = promptText(); } });
  const copy = async (done) => {
    try { await navigator.clipboard.writeText(promptText()); toast(done); return true; } catch {
      box.open = true; // 자동 복사가 막힌 브라우저에서는 명령문을 펼쳐 골라 둡니다
      getSelection().selectAllChildren(preview);
      toast('자동 복사가 막혀 있습니다. 선택된 명령문을 직접 복사해 주세요.');
      return false;
    }
  };
  const send = async (name, url) => {
    if (!await copy(`명령문을 복사했습니다. ${name}에 붙여 넣으세요.`)) return;
    const tab = window.open(url, '_blank');
    if (tab) tab.opener = null; else toast(`새 창이 막혔습니다. 명령문은 복사했으니 ${name}를 직접 열어 붙여 넣으세요.`);
  };
  const canShare = picked.photo && navigator.canShare?.({ files: [picked.photo.file] });
  return el('section', {}, title,
    style === POSTER && plans.length > 1 && el('label', { class: 'field' }, el('span', {}, '포스터에 담을 일정'),
      el('select', { id: 'plan', onchange: (e) => { picked.planId = e.target.value; preview.textContent = promptText(); } }, plans.map((p) => el('option', { value: p.id, selected: p === plan() }, `${p.title} (${period(p)})`)))),
    el('div', { class: 'ratios', role: 'group', 'aria-label': '그림 비율' }, RATIOS.map((r, i) => btn(r, () => { picked.ratio = r; draw(); }, '', { id: `ratio-${i}`, 'aria-pressed': String(r === picked.ratio) }))),
    el('label', { class: 'field' }, el('span', {}, '더 바라는 점(선택)'), extra),
    el('div', { class: 'actions' }, SITES.map(([name, url]) => btn(`${name}로 만들기`, () => send(name, url), 'main'))),
    el('ol', { class: 'howto' },
      el('li', {}, '버튼을 누르면 명령문이 복사되고 새 창이 열립니다.'),
      el('li', {}, '새 창의 대화 칸에 명령문을 붙여 넣습니다. (Ctrl+V 또는 길게 눌러 붙여넣기)'),
      el('li', {}, '사진을 첨부하고 보내면 그림이 만들어집니다.')),
    el('div', { class: 'actions' },
      canShare && btn('사진을 앱으로 보내기', () => sharePhoto(copy)),
      picked.photo && btn('사진 복사', copyPhoto),
      btn('명령문만 복사', () => copy('명령문을 복사했습니다.'))),
    box);
}

function promptText() {
  const { style, ratio, photo } = picked, extra = picked.extra.trim();
  const shape = ratio !== RATIOS[0] ? `그림 비율은 ${ratio}로 해 줘.` : ['diary', 'poster'].includes(style.id) ? '' : '그림 비율은 원본 사진과 같게 해 줘.';
  const end = `${photo || style !== POSTER ? '첨부한 사진으로 바로' : '바로'} 그림을 만들어 줘. 되묻거나 설명만 하지 말고 완성된 이미지를 보여 줘.`;
  return `${style === POSTER ? posterText() : style.text}\n\n${[shape, extra && `추가 요청: ${extra}`, end].filter(Boolean).join('\n')}`;
}
function posterText() {
  const p = plan();
  return ['아래 계획을 담은 포스터를 그려 줘.', `제목: ${p.title}`, `일정: ${period(p)}`, p.note && `내용: ${p.note}`,
    '스타일: 따뜻한 크림, 베이지, 테라코타, 세이지 색감의 다이어리 포스터. 제목과 일정이 또렷하게 보이게 해 줘.',
    picked.photo && '첨부한 사진의 인물과 분위기를 포스터에 담되 외모는 바꾸지 말아 줘.'].filter(Boolean).join('\n');
}

// 붙여 넣을 수 있도록 사진을 PNG로 바꿔 복사합니다.
async function copyPhoto() {
  const toPng = async () => {
    const photo = await createImageBitmap(picked.photo.file), scale = Math.min(1, 3000 / Math.max(photo.width, photo.height));
    const canvas = el('canvas', { width: Math.round(photo.width * scale), height: Math.round(photo.height * scale) });
    canvas.getContext('2d').drawImage(photo, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('변환 실패'))), 'image/png'));
  };
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng() })]);
    toast('사진을 복사했습니다. AI 대화 칸에 붙여 넣으세요.');
  } catch { toast('이 브라우저에서는 사진을 복사할 수 없습니다. AI 대화 칸에서 사진을 직접 첨부해 주세요.'); }
}
// 휴대전화에서는 공유 창으로 사진을 AI 앱에 바로 보냅니다. 명령문은 미리 복사해 둡니다.
async function sharePhoto(copy) {
  await copy('명령문도 복사했습니다. 앱에서 붙여 넣으세요.');
  try { await navigator.share({ files: [picked.photo.file] }); } catch (e) {
    if (e.name !== 'AbortError') toast('사진을 보내지 못했습니다. AI 앱에서 사진을 직접 첨부해 주세요.');
  }
}

function setPlans() { plans = upcoming([...events, ...mine], 50); }
showCalendar((got) => {
  events = got?.events || [];
  const before = JSON.stringify(plans);
  setPlans();
  if (!ready || JSON.stringify(plans) === before) return;
  if (picked.style === POSTER && !plans.length) picked.style = null;
  draw();
});
showHome((data) => {
  mine = own(data.plans);
  ready = true;
  styles = data.prompts?.length ? data.prompts : PROMPTS;
  setPlans();
  picked.style = picked.style === POSTER ? (plans.length ? POSTER : null) : styles.find((s) => s.id === picked.style?.id) || null;
  $('#empty').hidden = true;
  $('#studio').hidden = false;
  draw();
});
