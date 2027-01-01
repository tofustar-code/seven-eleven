// 화면 파일을 못 읽었을 때 '불러오는 중'에서 멈추지 않게 합니다.
// 브라우저에 남은 예전 파일과 새 파일이 섞이면 파일을 새로 받아 한 번 다시 엽니다. 그래도 안 되면 안내와 버튼을 보여 줍니다.
(() => {
  'use strict';
  const KEY = 'seveneleven-heal', ready = () => document.documentElement.dataset.ready;
  let busy = false;
  async function refresh() {
    try { for (const k of await caches.keys()) if (k.startsWith('seveneleven-files-')) await caches.delete(k); } catch { /* 기기에 보관한 것이 없습니다 */ }
    const list = [location.pathname, ...[...document.querySelectorAll('link[rel=modulepreload],link[rel=stylesheet],script[src]')].map((n) => n.href || n.src).filter((u) => u.startsWith(location.origin))];
    await Promise.race([Promise.allSettled(list.map((u) => fetch(u, { cache: 'reload' }))), new Promise((r) => setTimeout(r, 15000))]);
    location.reload();
  }
  function tell() {
    if (ready()) return;
    const box = document.querySelector('#empty,#app,form') || document.body, p = document.createElement('p'), b = document.createElement('button');
    if (document.querySelector('.guard')) return;
    p.className = 'empty guard';
    p.setAttribute('role', 'alert');
    p.append('화면 파일을 받지 못했습니다. 인터넷 연결을 확인해 주세요.', document.createElement('br'));
    b.type = 'button'; b.className = 'btn'; b.textContent = '새로 받아 열기';
    b.onclick = () => { b.disabled = true; b.textContent = '받는 중…'; refresh(); };
    p.append(b);
    if (box.id === 'empty') box.replaceWith(p); else box.prepend(p);
  }
  function heal() {
    if (ready() || busy) return;
    busy = true;
    let again = true;
    try { again = Date.now() - +sessionStorage.getItem(KEY) < 120000; sessionStorage.setItem(KEY, Date.now()); } catch { /* 저장소가 막히면 안내만 합니다 */ }
    if (again) tell(); else refresh();
  }
  window.addEventListener('error', (e) => { if (e instanceof ErrorEvent || e.target?.tagName === 'SCRIPT') heal(); }, true);
  setTimeout(tell, 15000);
})();
