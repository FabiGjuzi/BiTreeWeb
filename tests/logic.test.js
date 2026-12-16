'use strict';
/* Tests the pure game rules. The rules live between the LOGIC-START and LOGIC-END markers in index.html. */
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const block = src.split('//#LOGIC-START')[1].split('//#LOGIC-END')[0];
const L = new Function(block + ';return {OFFSET,MAX_SPEED,ROOT_VALUE,genPair,pickDir,speed,timing,earnedCoins,bezY,bezX,findS};')();

let s = 12345;
const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
let failed = 0;
const check = (cond, msg) => { if (!cond) { failed++; console.log('FAIL', msg); } };

// A pair under a circle follows the pick: 'up' gives values >= the circle's value, 'down' gives values <= it.
{
  const N = 100000;
  for (const dir of ['up', 'down']) {
    for (let v = 1; v <= 9; v++) {
      const cnt = [0, 0, 0];
      let distinct = 0;
      for (let i = 0; i < N; i++) {
        const [a, b] = L.genPair(v, dir, rnd);
        for (const x of [a, b]) {
          check(Number.isInteger(x) && x >= 0 && x <= 9, `${dir} ${v}: value in 0..9`);
          const capped = dir === 'up' && v === 9;     // at the top the pair is a 9 plus an 8 or a 7
          if (!capped) check(dir === 'up' ? x >= v : x <= v, `${dir} ${v}: value ${x} on the wrong side`);
          check(Math.abs(x - v) <= 2, `${dir} ${v}: value ${x} more than 2 away`);
        }
        check(!(a === 0 && b === 0), `${dir} ${v}: pair is [0,0]`);
        if (a !== b) distinct++;
        if (dir === 'up' && v === 9) check((a === 9 && (b === 8 || b === 7)) || (b === 9 && (a === 8 || a === 7)), `up 9: pair is 9 with an 8 or a 7, got ${a},${b}`);
        for (const x of [a, b]) cnt[Math.abs(x - v)]++;
      }
      const room = dir === 'up' ? 9 - v : v;       // steps available in that direction
      check(distinct === N, `${dir} ${v}: pair always has two different numbers`);
      if (room >= 2) {                              // odds of 0, 1, 2 steps away: about 20 / 45 / 35 percent
        const t = cnt[0] + cnt[1] + cnt[2], p = cnt.map(c => c / t);
        check(p[1] > p[0] && p[2] > p[0], `${dir} ${v}: bigger steps are more likely than a repeat (${p.map(x => x.toFixed(2))})`);
      }
    }
  }
  { // at the top, both the 8 and the 7 show up, and each about half of the time
    let eight = 0, seven = 0;
    for (let i = 0; i < 20000; i++) { const p = L.genPair(9, 'up', rnd); if (p.includes(8)) eight++; if (p.includes(7)) seven++; }
    check(eight > 9000 && seven > 9000 && eight + seven === 20000, `a 9 is paired with an 8 or a 7 about equally often (${eight} / ${seven})`);
  }
  check(L.pickDir(5, 3) === 'up' && L.pickDir(3, 5) === 'down' && L.pickDir(4, 4) === 'up', 'higher pick is up, lower pick is down, a tie counts as up');
}
// Walks through the tree. Always taking the higher number never meets a zero, always taking the lower one does.
{
  function walk(strategy, steps) {
    let [l, r] = L.genPair(L.ROOT_VALUE, 'up', rnd), seenZeroPair = false;
    for (let i = 0; i < steps; i++) {
      const hi = Math.max(l, r), lo = Math.min(l, r);
      const picked = strategy === 'higher' ? hi : lo, other = strategy === 'higher' ? lo : hi;
      if (picked === 0) return { died: true, steps: i, seenZeroPair };
      if (lo === 0) seenZeroPair = true;
      [l, r] = L.genPair(picked, L.pickDir(picked, other), rnd);
    }
    return { died: false, steps, seenZeroPair };
  }
  let diedHigher = 0, maxLowerSteps = 0, zeroSeenHigher = 0, lowerDiedAll = true;
  for (let t = 0; t < 20000; t++) {
    const h = walk('higher', 200); if (h.died) diedHigher++; if (h.seenZeroPair) zeroSeenHigher++;
    const lw = walk('lower', 200); if (!lw.died) lowerDiedAll = false; maxLowerSteps = Math.max(maxLowerSteps, lw.steps);
  }
  check(diedHigher === 0, 'always picking the higher number never ends in a zero');
  check(zeroSeenHigher === 0, 'a zero never even shows up when always picking the higher number');
  check(lowerDiedAll, 'always picking the lower number always ends in a zero');
  check(maxLowerSteps <= 9, `the lower number leads to a zero within 9 picks (longest ${maxLowerSteps})`);
  // Mixed play can recover: after a lower pick, the higher pick of the next pair goes back up.
  let recovered = 0;
  for (let t = 0; t < 5000; t++) {
    let [l, r] = L.genPair(5, 'down', rnd);                 // a circle worth 5, reached by the lower pick
    const hi = Math.max(l, r), lo = Math.min(l, r);
    const [a, b] = L.genPair(hi, L.pickDir(hi, lo), rnd);   // pick the higher one of that pair
    if (a >= hi && b >= hi) recovered++;
  }
  check(recovered === 5000, 'picking the higher number after a lower pick turns the values upwards again');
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
console.log(failed ? failed + ' check(s) failed' : 'All logic tests passed');
process.exit(failed ? 1 : 0);
