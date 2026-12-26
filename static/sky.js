// 아침 7시부터 밤 11시까지의 하늘. 시각에 따라 하늘빛과 해(밤에는 달)의 자리가 바뀝니다.
const SVG = 'http://www.w3.org/2000/svg';
const make = (tag, props, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); n.append(...kids); return n; };
const at = (h) => { const a = Math.PI * (1 - Math.min(1, Math.max(0, (h - 7) / 16))); return [500 + 460 * Math.cos(a), 330 - 290 * Math.sin(a)]; };
export function sky(box, clock) {
  const orb = make('g', { class: 'orb' }, make('circle', { r: 46, class: 'glow' }), make('circle', { r: 25 })), done = make('path', { class: 'done' });
  const marks = [7, 11, 15, 19, 23].map((h) => { const [x, y] = at(h), t = make('text', { x: x + (h === 7 ? 22 : h === 23 ? -22 : 0), y: y + (h === 7 || h === 23 ? 4 : 30), 'text-anchor': h === 7 ? 'start' : h === 23 ? 'end' : 'middle' }); t.textContent = h > 12 ? h - 12 : h; return make('g', {}, make('circle', { cx: x, cy: y, r: 4 }), t); });
  box.prepend(make('svg', { class: 'arc', viewBox: '0 0 1000 350', 'aria-hidden': 'true' }, make('path', { d: 'M40 330A460 290 0 0 1 960 330' }), done, ...marks, orb));
  const tick = () => {
    const now = new Date(), h = now.getHours() + now.getMinutes() / 60, [x, y] = at(h < 5 ? 23 : h);
    box.dataset.sky = h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 16.5 ? 'day' : h >= 16.5 && h < 19 ? 'dusk' : 'night';
    orb.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    done.setAttribute('d', `M40 330A460 290 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}`);
    if (clock) clock.textContent = now.toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', hour: 'numeric', minute: '2-digit' });
  };
  tick();
  setInterval(tick, 30000);
}
