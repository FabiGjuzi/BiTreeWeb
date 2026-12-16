'use strict';
/* Tests the pure game rules. The rules live between the LOGIC-START and LOGIC-END markers in index.html. */
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const block = src.split('//#LOGIC-START')[1].split('//#LOGIC-END')[0];
const L = new Function(block + ';return {OFFSET,MAX_SPEED,extractValue,genValues,speed,timing,earnedCoins,bezY,bezX,findS};')();

let s = 12345;
const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
let failed = 0;
const check = (cond, msg) => { if (!cond) { failed++; console.log('FAIL', msg); } };

// Value generation follows the original: +1 with 30%, -1 with 55%, -2 with 15%.
{
  const N = 200000, cnt = {};
  for (let i = 0; i < N; i++) { const v = L.extractValue(5, rnd); cnt[v] = (cnt[v] || 0) + 1; }
  const p = k => (cnt[k] || 0) / N;
  check(Math.abs(p(6) - 0.30) < 0.01 && Math.abs(p(4) - 0.55) < 0.01 && Math.abs(p(3) - 0.15) < 0.01, 'value distribution');
}
// Values stay in 0..9, and a pair is never [0,0].
for (let i = 0; i < 50000; i++) {
  const prev = Math.floor(rnd() * 10);
  const v = L.extractValue(prev, rnd);
  check(v >= 0 && v <= 9, 'range');
  const [a, b] = L.genValues(prev, rnd);
  check(!(a === 0 && b === 0), 'no [0,0] pair');
  check(a >= 0 && b >= 0 && a <= 9 && b <= 9, 'pair range');
}
// Speed rises with progress, never falls, and stops at the cap.
{
  let prev = 0;
  for (let l = 0; l < 500; l++) {
    const k = L.speed(l);
    check(k >= prev, 'speed monotone at ' + l);
    check(k <= L.MAX_SPEED + 1e-12, 'speed cap at ' + l);
    prev = k;
  }
  check(L.speed(0) === 1, 'starts at 1.0');
  check(L.speed(1000) === L.MAX_SPEED, 'reaches the cap');
  const first = L.timing(0), last = L.timing(1000);
  check(last.win < first.win && last.travel < first.travel, 'timings shrink');
  check(last.win >= 0.6, 'choice window at max speed stays playable: ' + last.win);
  check(last.travel >= 0.45, 'travel time at max speed stays playable: ' + last.travel);
  check(L.timing(1000).win === L.timing(2000).win, 'timings stop changing at the cap');
}
// Coins: floor(score / (25 * multiplier)).
check(L.earnedCoins(100, 1.0) === 4 && L.earnedCoins(100, 1.1) === 3 && L.earnedCoins(24, 1) === 0, 'coins');
// Tube geometry is monotone and findS inverts bezY.
{
  const y0 = 5, cy = y0 - 3.092;
  check(Math.abs(L.bezY(y0, cy, 0) - y0) < 1e-9 && Math.abs(L.bezY(y0, cy, 1) - cy) < 1e-9, 'bezier endpoints');
  let py = y0;
  for (let i = 1; i <= 100; i++) { const y = L.bezY(y0, cy, i / 100); check(y <= py + 1e-12, 'monotone'); py = y; }
  for (const t of [0, 0.3, 0.77, 1]) check(Math.abs(L.findS(y0, cy, L.bezY(y0, cy, t)) - t) < 1e-4, 'findS ' + t);
}
// A player who always picks the larger value is never forced into a zero.
{
  let alive = 0;
  for (let t = 0; t < 2000; t++) {
    let [l, r] = L.genValues(9, rnd), ok = true;
    for (let lvl = 0; lvl < 50; lvl++) { const pick = Math.max(l, r); if (pick === 0) { ok = false; break; } [l, r] = L.genValues(pick, rnd); }
    if (ok) alive++;
  }
  check(alive === 2000, 'larger-value strategy always survives');
}
console.log(failed ? failed + ' check(s) failed' : 'All logic tests passed');
process.exit(failed ? 1 : 0);
