const test = require('node:test'), a = require('node:assert'), { calc, shift, weekKey, MIN_WAGE } = require('../pay.js');
const d = (date, start, end, breakMin = 0, holiday = false) => ({ date, start, end, breakMin, holiday });
const dec = (days, s, e, b) => days.map(x => d('2026-12-' + x, s, e, b));
const near = (x, y) => a.ok(Math.abs(x - y) < 1e-6, `${x} ≠ ${y}`);
const plain = { wage: 12000 };

test('일한 시간과 밤 시간', () => {
  const f = (...x) => { const s = shift(d('2026-12-14', ...x)); return [s.work, s.night]; };
  a.deepEqual(f('09:00', '18:00', 60), [480, 0]);
  a.deepEqual(f('18:00', '03:00', 60), [480, 300]);
  a.deepEqual(f('04:00', '10:00'), [360, 120]);
  a.deepEqual(f('22:00', '06:00'), [480, 480]);
  a.deepEqual(f('05:00', '23:00'), [1080, 120]);
});
test('밤 시간: 1분씩 세어 본 것과 같다', () => {
  const hm = m => String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  for (let s = 0; s < 1440; s += 35) for (let e = 0; e < 1440; e += 35) {
    if (s === e) continue;
    let n = 0; for (let t = s; t < (e < s ? e + 1440 : e); t++) { const h = (t % 1440) / 60; if (h >= 22 || h < 6) n++; }
    a.equal(shift(d('2026-12-14', hm(s), hm(e))).night, n);
  }
});
test('한 주는 월요일에 시작한다', () => {
  a.equal(weekKey('2026-12-14'), '2026-12-14'); a.equal(weekKey('2026-12-20'), '2026-12-14'); a.equal(weekKey('2027-01-01'), '2026-12-28');
});
test('닷새 8시간: 기본 40시간과 주휴 8시간', () => {
  const r = calc(dec([14, 15, 16, 17, 18], '09:00', '18:00', 60), plain);
  a.equal(r.base, 480000); a.equal(r.weekly, 96000); a.equal(r.overtime + r.night + r.holiday, 0); a.equal(r.total, 576000);
});
test('연장, 야간, 휴일을 따로 더한다', () => {
  let r = calc([d('2026-12-14', '14:00', '00:00')], plain); near(r.overtime, 12000); near(r.night, 12000);
  r = calc([d('2026-12-20', '09:00', '19:00', 0, true)], plain); near(r.holiday, 72000); a.equal(r.overtime, 0);
});
test('하루에 두 번 나누어 일해도 8시간을 합쳐서 센다', () => {
  const one = calc([d('2026-12-14', '08:00', '20:00')], plain), two = calc([d('2026-12-14', '06:00', '12:00'), d('2026-12-14', '14:00', '20:00')], plain);
  near(one.overtime, 24000); near(two.overtime, 24000);
});
test('한 주 40시간을 넘긴 만큼은 연장이고, 하루 초과와 겹쳐 세지 않는다', () => {
  near(calc(dec([14, 15, 16, 17, 18, 19], '09:00', '17:00'), plain).overtime, 48000);
  near(calc(dec([14, 15, 16, 17, 18], '09:00', '19:00'), plain).overtime, 60000);
  near(calc(dec([14, 15, 16, 17, 18, 19], '09:00', '16:00'), plain).overtime, 12000);
});
test('5명 미만이면 가산은 없고 주휴는 있다', () => {
  const r = calc(dec([14, 15, 16, 17, 18], '14:00', '00:00'), { ...plain, five: false });
  a.equal(r.overtime + r.night + r.holiday, 0); a.equal(r.weekly, 96000);
});
test('주휴: 15시간부터, 계약 시간이 있으면 그것으로, 빠진 주는 빼고', () => {
  a.equal(calc(dec([14, 15], '09:00', '16:00'), plain).weekly, 0);
  near(calc(dec([14, 15, 16], '09:00', '14:00'), plain).weekly, 36000);
  a.equal(calc(dec([14, 15, 16], '09:00', '17:00'), { ...plain, contract: 12 }).weekly, 0);
  near(calc(dec([14, 15, 16], '09:00', '17:00'), { ...plain, contract: 20 }).weekly, 48000);
  a.equal(calc(dec([14, 15, 16], '09:00', '17:00'), { ...plain, absent: ['2026-12-14'] }).weekly, 0);
});
test('최저임금: 그 해 값으로 올리고, 모르는 해는 알린다', () => {
  a.deepEqual(MIN_WAGE, { 2023: 9620, 2024: 9860, 2025: 10030, 2026: 10320, 2027: 10700 });
  let r = calc([d('2024-03-04', '09:00', '17:00')], { wage: 9000 }); a.equal(r.base, 78880); a.deepEqual(r.raised, ['2024']);
  r = calc([d('2030-01-07', '09:00', '17:00')], { wage: 9000 }); a.equal(r.base, 72000); a.deepEqual(r.unknownYears, ['2030']);
});
test('해가 바뀌는 주: 적은 차례와 상관없이 같고, 주휴 차이를 알린다', () => {
  const rows = [...dec([28, 29, 30, 31], '09:00', '17:00'), d('2027-01-02', '09:00', '17:00')];
  const x = calc(rows, { wage: 10000 }), y = calc([...rows].reverse(), { wage: 10000 });
  a.deepEqual(x, y); a.equal(x.base, 4 * 82560 + 85600); a.equal(x.weekly, 82560); a.equal(x.weeklyGap, 3040);
});
test('받은 돈을 빼고, 더 받았으면 0', () => {
  a.equal(calc(dec([14], '09:00', '17:00'), { ...plain, paid: 50000 }).owed, 46000);
  a.equal(calc(dec([14], '09:00', '17:00'), { ...plain, paid: 500000 }).owed, 0);
});
test('잘못 적은 것은 셈하지 않고 알린다', () => {
  const bad = (rows, o, re) => a.throws(() => calc(rows, o), re);
  bad([d('2026-02-30', '09:00', '17:00')], plain, /1번째 줄: 날짜/);
  bad([d('2026-12-14', '', '17:00')], plain, /시각/);
  bad([d('2026-12-14', '09:00', '09:00')], plain, /같습니다/);
  bad([d('2026-12-14', '09:00', '10:00', 60)], plain, /쉰 시간/);
  bad([d('2026-12-14', '09:00', '10:00', '한 시간')], plain, /쉰 시간/);
  bad([d('2026-12-14', '22:00', '06:00'), d('2026-12-15', '05:00', '09:00')], plain, /겹칩니다/);
  bad([d('2026-12-14', '09:00', '17:00')], { wage: 0 }, /시급/); bad([], plain, /한 줄/);
});
test('시간제: 약속한 한 주 시간을 넘긴 만큼 절반을 더한다', () => {
  const o = { ...plain, contract: 20 }, six = dec([14, 15, 16, 17, 18], '09:00', '15:00'); // 30시간, 10시간 넘김
  let r = calc(six, o); a.equal(r.overtime, 0); near(r.shortGap, 60000);
  r = calc(six, { ...o, short: true }); near(r.overtime, 60000); a.equal(r.shortGap, 0); near(r.total, 360000 + 60000 + 48000);
  // 하루 10시간씩 사흘: 넘긴 10시간 가운데 6시간은 하루 8시간을 넘겨 이미 더했다
  r = calc(dec([14, 15, 16], '09:00', '19:00'), { ...o, short: true }); near(r.overtime, 60000);
  // 한 주 48시간: 40시간을 넘긴 8시간과 겹쳐 세지 않는다
  near(calc(dec([14, 15, 16, 17, 18, 19], '09:00', '17:00'), { ...o, short: true }).overtime, 28 * 6000);
});
test('시간제 가산이 없는 때: 4명 이하, 계약 시간 없음, 40시간 계약, 넘기지 않음, 휴일에 일한 몫', () => {
  const six = dec([14, 15, 16, 17, 18], '09:00', '15:00'), ot = (rows, o) => { const r = calc(rows, { ...plain, short: true, ...o }); return [r.overtime, r.shortGap]; };
  for (const o of [{ contract: 20, five: false }, {}, { contract: 40 }, { contract: 30 }]) a.deepEqual(ot(six, o), [0, 0]);
  a.deepEqual(ot([...six, d('2026-12-20', '09:00', '15:00', 0, true)], { contract: 30 }), [0, 0]);
});
