// minute.py가 만든 무작위 근무표와 답을 pay.js의 셈과 견준다
const P = require('../pay.js'), C = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8')); let bad = 0;
for (const c of C) { const r = P.calc(c.rows, c.opt); for (const k in c.want) if (Math.abs(r[k] - c.want[k]) > 1e-4) { bad++; console.log(k, r[k], c.want[k], JSON.stringify(c)); } }
console.log(`근무표 ${C.length}개 가운데 다른 것 ${bad}개`); process.exitCode = bad ? 1 : 0;
