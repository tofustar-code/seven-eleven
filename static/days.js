// 공휴일. 설날과 추석도 해마다 저절로 셈하므로 해가 바뀌어도 고칠 것이 없습니다. 더불어숲의 days.js에서 가져왔습니다.
const addDay = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const weekDay = (d) => new Date(d).getUTCDay();

// 음력 날짜를 양력으로 바꿉니다. 브라우저에 들어 있는 한국 음력(dangi)을 씁니다.
const moon = new Map();
function lunar(y) {
  if (moon.has(y)) return moon.get(y);
  const out = {};
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-dangi', { timeZone: 'UTC', month: 'numeric', day: 'numeric' });
    if (f.resolvedOptions().calendar === 'dangi') for (const [name, m, d, from, to] of [['seol', '1', '1', '01-19', '02-22'], ['buddha', '4', '8', '04-26', '06-01'], ['chuseok', '8', '15', '09-05', '10-10']]) {
      for (let day = `${y}-${from}`; day <= `${y}-${to}`; day = addDay(day, 1)) {
        const p = Object.fromEntries(f.formatToParts(new Date(day)).map((x) => [x.type, x.value]));
        if (p.month === m && p.day === d) { out[name] = day; break; }
      }
    }
  } catch { /* 음력을 모르는 오래된 브라우저에서는 설날과 추석을 건너뜁니다 */ }
  moon.set(y, out);
  return out;
}
// 그해의 공휴일 { 날짜: 이름 }. 대체공휴일은 2027년 월력요항의 규칙을 따릅니다. 임시공휴일과 선거일은 들어 있지 않습니다.
const kept = new Map();
function holidays(y) {
  if (kept.has(y)) return kept.get(y);
  const out = {}, moved = [], l = lunar(y), put = (d, name) => { if (out[d]) moved.push(d); else out[d] = name; };
  const next = (d) => { do d = addDay(d, 1); while (out[d] || weekDay(d) % 6 === 0); return d; };
  const block = (d, name) => { if (d) for (const i of [-1, 0, 1]) out[addDay(d, i)] = i ? `${name} 연휴` : name; };
  block(l.seol, '설날'); block(l.chuseok, '추석');
  put(`${y}-01-01`, '새해 첫날'); put(`${y}-06-06`, '현충일');
  const swap = [['03-01', '삼일절'], ...(y > 2026 ? [['05-01', '노동절']] : []), ['05-05', '어린이날'], ...(y > 2025 ? [['07-17', '제헌절']] : []), ['08-15', '광복절'], ['10-03', '개천절'], ['10-09', '한글날'], ['12-25', '성탄절']].map(([d, n]) => [`${y}-${d}`, n]);
  if (l.buddha) swap.push([l.buddha, '부처님 오신 날']);
  for (const [d, n] of swap) put(d, n);
  for (const d of [l.seol, l.chuseok]) if (d && [-1, 0, 1].some((i) => weekDay(addDay(d, i)) === 0)) out[next(addDay(d, 1))] = '대체공휴일';
  for (const d of [...moved.filter((x) => x !== `${y}-01-01` && x !== `${y}-06-06`), ...swap.filter(([x]) => !moved.includes(x) && weekDay(x) % 6 === 0).map(([x]) => x)].sort()) out[next(d)] = '대체공휴일';
  kept.set(y, out);
  return out;
}
export const holidayOf = (d) => holidays(+d.slice(0, 4))[d] || '';
