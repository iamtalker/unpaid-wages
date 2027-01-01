// 근무 기록으로 받아야 할 임금을 셈한다. 화면과 시험이 함께 쓴다.
// 한 줄: { date:'YYYY-MM-DD', start:'HH:MM', end:'HH:MM'(출근보다 이르면 다음 날), breakMin:분, holiday:참/거짓 }
(function (root) {
  // 시간급 최저임금(원). 최저임금위원회 '연도별 최저임금 결정현황'에서 2027-01-01에 확인.
  const MIN_WAGE = { 2023: 9620, 2024: 9860, 2025: 10030, 2026: 10320, 2027: 10700 };
  const DAY = 480, WEEK = 2400;

  function minutes(s) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(s || '');
    if (!m || +m[1] > 23 || +m[2] > 59) throw new Error('시각을 적어 주세요');
    return +m[1] * 60 + +m[2];
  }
  function dayNumber(date) { // 1970-01-01부터 센 날수. 없는 날짜는 거절한다.
    const t = /^\d{4}-\d{2}-\d{2}$/.test(date || '') ? Date.parse(date + 'T00:00:00Z') : NaN;
    if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== date) throw new Error('날짜를 확인해 주세요');
    return t / 864e5;
  }
  const weekKey = date => { const n = dayNumber(date); return new Date((n - (n + 3) % 7) * 864e5).toISOString().slice(0, 10); }; // 월요일
  const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));

  function shift(row) {
    const day = dayNumber(row.date), s = minutes(row.start);
    let e = minutes(row.end);
    if (e === s) throw new Error('출근과 퇴근 시각이 같습니다');
    if (e < s) e += 1440;
    const rest = row.breakMin === '' || row.breakMin == null ? 0 : Number(row.breakMin);
    if (!Number.isFinite(rest) || rest < 0 || rest >= e - s) throw new Error('쉰 시간을 확인해 주세요');
    const nightSpan = overlap(s, e, 0, 360) + overlap(s, e, 1320, 1800) + overlap(s, e, 2760, 3240); // 밤 10시~아침 6시
    return { date: row.date, from: day * 1440 + s, to: day * 1440 + e, work: e - s - rest, night: Math.min(nightSpan, e - s - rest), nightRest: nightSpan > 0 && rest > 0, holiday: !!row.holiday };
  }

  // wage: 시급, paid: 받은 돈, five: 상시 5명 이상, contract: 계약한 한 주 시간(없으면 실제 일한 시간), absent: 빠진 날이 있는 주의 월요일들
  // short: 같은 일을 하는 통상 근로자보다 짧게 일하기로 한 단시간근로자(기간제법 제6조 제3항의 가산을 넣는다)
  function calc(rows, { wage, paid = 0, five = true, contract = null, absent = [], applyMin = true, short = false }) {
    if (!(wage > 0)) throw new Error('시급을 적어 주세요');
    if (!(paid >= 0)) throw new Error('받은 돈을 확인해 주세요');
    if (contract !== null && !(contract > 0 && contract <= 168)) throw new Error('계약한 한 주 시간을 확인해 주세요');
    if (!rows.length) throw new Error('일한 날을 한 줄 이상 적어 주세요');
    const shifts = rows.map((r, i) => { try { return shift(r); } catch (e) { throw new Error(`${i + 1}번째 줄: ${e.message}`); } }).sort((a, b) => a.from - b.from);
    shifts.forEach((s, i) => { if (i && s.from < shifts[i - 1].to) throw new Error(`${s.date}의 시간이 다른 줄과 겹칩니다`); });

    const rate = date => applyMin ? Math.max(wage, MIN_WAGE[date.slice(0, 4)] || 0) : wage;
    const days = new Map(); // 하루에 여러 번 일해도 8시간은 합쳐서 센다
    for (const s of shifts) {
      const d = days.get(s.date) || { date: s.date, work: 0, night: 0, holiday: false, wage: rate(s.date) };
      d.work += s.work; d.night += s.night; d.holiday = d.holiday || s.holiday;
      days.set(s.date, d);
    }
    const weeks = new Map();
    for (const d of days.values()) {
      const k = weekKey(d.date), w = weeks.get(k) || { week: k, days: [], regular: 0, work: 0, base: 0, overtime: 0, night: 0, holiday: 0, weekly: 0, weeklyGap: 0, plain: 0, over: 0, short: 0 };
      weeks.set(k, w); w.days.push(d);
      const perMin = d.wage / 60;
      w.work += d.work; w.base += d.work * perMin;
      if (!d.holiday) {
        const within = Math.min(d.work, DAY), before = w.regular;
        w.regular += within;
        const over = d.work - within + Math.max(0, w.regular - WEEK) - Math.max(0, before - WEEK); // 하루 8시간, 한 주 40시간을 넘긴 만큼
        w.plain += d.work; w.over += over;
        if (five) w.overtime += over * 0.5 * perMin;
      } else if (five) w.holiday += (Math.min(d.work, DAY) * 0.5 + Math.max(0, d.work - DAY)) * perMin;
      if (five) w.night += d.night * 0.5 * perMin;
    }
    for (const w of weeks.values()) {
      // 약속한 한 주 시간을 넘긴 만큼에서 위에서 이미 가산한 시간을 뺀다. 하루마다 약속한 시간은 모르므로 적어도 이만큼이다.
      if (five && contract !== null && contract * 60 < WEEK) w.short = Math.max(0, w.plain - contract * 60 - w.over) * 0.5 * Math.min(...w.days.map(d => d.wage)) / 60;
      if (short) w.overtime += w.short;
      const base = contract === null ? w.regular : contract * 60;
      w.eligible = base >= 900 && w.regular > 0;
      if (w.eligible && !absent.includes(w.week)) {
        const hours = Math.min(base, WEEK) / WEEK * 8, rates = w.days.map(d => d.wage);
        w.weekly = hours * Math.min(...rates); // 해가 바뀌는 주는 적은 쪽으로 세고 차이를 알린다
        w.weeklyGap = hours * (Math.max(...rates) - Math.min(...rates));
      }
    }
    const list = [...weeks.values()], sum = k => list.reduce((a, w) => a + w[k], 0);
    const parts = { base: sum('base'), overtime: sum('overtime'), night: sum('night'), holiday: sum('holiday'), weekly: sum('weekly') };
    const total = Math.round(Object.values(parts).reduce((a, b) => a + b, 0));
    const dates = [...days.keys()];
    return {
      weeks: list, ...parts, total, paid, owed: Math.max(0, total - paid), first: dates[0], last: dates[dates.length - 1],
      raised: [...new Set(dates.filter(d => rate(d) > wage).map(d => d.slice(0, 4)))],
      unknownYears: applyMin ? [...new Set(dates.map(d => d.slice(0, 4)).filter(y => !MIN_WAGE[y]))] : [],
      weeklyGap: sum('weeklyGap'), shortGap: short ? 0 : sum('short'), nightRest: five && shifts.some(s => s.nightRest)
    };
  }
  root.Pay = { MIN_WAGE, calc, shift, weekKey, dayNumber };
  if (typeof module !== 'undefined') module.exports = root.Pay;
})(typeof window !== 'undefined' ? window : globalThis);
