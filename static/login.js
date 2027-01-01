import { $, api, session } from './common.js?v=20270101d';

const next = { admin: 'admin.html', travel: 'tools/travel-poster.html' }[new URLSearchParams(location.search).get('next')] || 'index.html';
if (session.token) location.replace(next);

const form = $('form'), error = $('#error'), button = $('form button');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  error.hidden = true;
  button.disabled = true;
  button.textContent = '확인하는 중…';
  try {
    const res = await api('login', { password: form.password.value, remember: form.remember.checked });
    session.save(res.token, form.remember.checked);
    session.put('home', res.home);
    location.replace(next);
  } catch (err) {
    // 예전 서버는 성명과 PIN을 달라고 답합니다
    error.textContent = /PIN을 입력/.test(err.message) ? '구글 서버 코드가 예전 것입니다. 새 Code.gs를 붙여 넣고 새 버전으로 배포해 주세요.' : err.message;
    error.hidden = false;
    button.disabled = false;
    button.textContent = '들어가기';
  }
});
