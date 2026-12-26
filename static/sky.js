// 아침 7시부터 밤 11시까지의 하늘. 시각에 따라 하늘빛과 해(밤에는 달)의 자리가 바뀝니다.
const SVG = 'http://www.w3.org/2000/svg';
const make = (tag, props, ...kids) => { const n = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); n.append(...kids); return n; };
const at = (h) => { const a = Math.PI * (1 - Math.min(1, Math.max(0, (h - 7) / 16))); return [500 + 460 * Math.cos(a), 330 - 290 * Math.sin(a)]; };
// 땅 위의 마을. 늘 같은 비율로 그리고 화면이 좁으면 양옆만 잘려서, 휴대폰에서도 건물이 찌그러지지 않습니다.
// [폭, 높이, 색, 지붕, 창문 칸]  지붕: 0 평평, 1 세모, 2 비스듬, 3 둥근
const HOMES = [[74, 78, 3, 1, 2], [58, 112, 1, 0, 2], [86, 64, 2, 3, 3], [62, 96, 4, 2, 2], [80, 72, 0, 1, 2], [56, 120, 5, 3, 2], [90, 70, 6, 2, 3], [64, 92, 1, 1, 2]];
function home(x, [w, h, tone, roof, cols], n) {
  const y = 160 - h, g = make('g', { class: `tone${tone}` });
  const top = [`V${y}H${x + w}`, `V${y}L${x + w / 2} ${y - 24}L${x + w} ${y}`, `V${y}L${x + w} ${y - 16}`, `V${y + 14}Q${x} ${y} ${x + 14} ${y}H${x + w - 14}Q${x + w} ${y} ${x + w} ${y + 14}`][roof];
  g.append(make('path', { class: 'wall', d: `M${x} 160${top}V160z` }));
  const gap = (w - cols * 11) / (cols + 1);
  for (let row = 0; y + 18 + row * 24 < 124; row++) for (let c = 0; c < cols; c++) g.append(make('rect', { class: (n + row * 2 + c) % 3 ? 'lit' : 'lit dim', x: (x + gap + c * (11 + gap)).toFixed(1), y: y + 18 + row * 24, width: 11, height: 14, rx: 2 }));
  g.append(make('path', { class: 'door', d: `M${x + w / 2 - 6} 160v-17a6 6 0 0 1 12 0v17z` }));
  return g;
}
const tree = (x, h) => make('g', { class: 'tree' }, make('path', { class: 'trunk', d: `M${x - 1.5} 160v${-h * .5}h3v${h * .5}z` }), make('ellipse', { cx: x, cy: 160 - h * .62, rx: h * .3, ry: h * .4 }));
function town() {
  const W = 2600, far = [], near = [];
  for (let x = 0, i = 0; x < W; i++) { const w = 46 + (i * 29) % 48, h = 74 + (i * 47) % 62; far.push(`M${x} 160v${-h}h${w}v${h}z`); x += w + 6; }
  for (let x = 14, i = 0; x < W - 90; i++) { const b = HOMES[i % HOMES.length]; near.push(home(x, b, i)); x += b[0]; if (i % 2) { near.push(tree(x + 20, 40 + (i * 7) % 16)); x += 40; } else x += 10; }
  return make('svg', { class: 'town', viewBox: `0 0 ${W} 170`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true' }, make('path', { class: 'far', d: far.join('') }), ...near, make('path', { class: 'ground', d: `M0 159H${W}V170H0z` }));
}
export function sky(box, clock) {
  box.append(town());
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
