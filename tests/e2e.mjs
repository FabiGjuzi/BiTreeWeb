// Plays the game in headless Chrome and checks the rules through the page's test hook.
// Usage: node tests/e2e.mjs [path-to-chrome]      (needs: npm install)
import { chromium } from 'playwright-core';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chrome = process.argv[2] || process.env.CHROME_PATH || '/usr/bin/google-chrome';
const NODE_R = 0.6;
const STATE = `(()=>{const g=__bitree.G(),n=g.cur,tn=g.tubeNext,tg=g.tubeTarget;
  return {mode:g.mode,phase:g.phase,t:g.t,level:g.level,win:g.win,side:g.tubeSide,
    l:n&&n.lv,r:n&&n.rv,root:{rev:g.nodes[0].revealed,lv:g.nodes[0].lv,rv:g.nodes[0].rv},
    tn:tn?{rev:tn.revealed,lv:tn.lv,rv:tn.rv}:null,
    rule:(tn&&tn.revealed&&g.tubeNode)?(()=>{const p=g.tubeNode,val=g.tubeVal,other=g.tubeSide==='L'?p.rv:p.lv,dir=val>=other?'up':'down';
      const cap=dir==='up'&&val===9;   // at the top the pair is a 9 plus an 8 or a 7
      const within=[tn.lv,tn.rv].every(x=>Math.abs(x-val)<=2)&&tn.lv!==tn.rv;
      const side=cap?([tn.lv,tn.rv].includes(9)):(dir==='up'?(tn.lv>=val&&tn.rv>=val):(tn.lv<=val&&tn.rv<=val));
      return {ok:tn.dir===dir&&within&&side,dir};})():null,
    dist:(tg&&g.phase==='tube')?Math.hypot(g.b.x-tg.x,g.b.y-tg.y):null,
    away:(g.tubeNode&&g.phase==='tube')?Math.hypot(g.b.x-g.tubeNode.x,g.b.y-g.tubeNode.y):null,
    nodes:g.nodes.map(x=>({rev:x.revealed,entered:x.entered})),
    clip:(()=>{const v=__bitree.view(),r=0.6*v.ppu;let worst=0;
      for(const x of [g.cur,g.phase==='tube'?g.tubeNext:null]){if(!x||!x.revealed||x.rt<1)continue;
        for(const cx of [x.x-2.039,x.x+2.12]){const sx=v.W/2+(cx-g.camX)*v.ppu;worst=Math.max(worst,Math.abs(sx-v.W/2)+r-v.W/2);}}
      return worst;})()}})()`;

let failed = 0;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed++; };
const sleep = (pg, ms) => pg.waitForTimeout(ms);

const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
const errs = [];
async function fresh() {
  const pg = await browser.newPage({ viewport: { width: 400, height: 760 } });
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.addInitScript(`window.__BITREE_TEST=true;localStorage.setItem('bitree.v1',JSON.stringify({coins:0,best:0,owned:['Standard'],sel:'Standard',sound:false,tut:true}))`);
  await pg.goto(pathToFileURL(path.join(root, 'index.html')).href);
  await sleep(pg, 400);
  return pg;
}

// 1. The first pair is on screen from the start, and a pick made while the ball is still dropping is kept.
{
  const pg = await fresh();
  await pg.click('#playBtn');
  let st = await pg.evaluate(STATE);
  check(st.phase === 'drop' && st.root.rev && Number.isInteger(st.root.lv) && Number.isInteger(st.root.rv),
    `first pair is visible while the ball is still dropping (${st.root.lv} / ${st.root.rv})`);
  await pg.keyboard.press('ArrowRight');
  for (let i = 0; i < 400; i++) { st = await pg.evaluate(STATE); if (st.phase !== 'drop') break; await sleep(pg, 4); }
  check(st.phase === 'tube' && st.side === 'R', `early pick is used the moment the ball reaches the root (phase ${st.phase}, side ${st.side})`);
  await pg.close();
}

// 2. Full playthrough with the larger-value strategy
{
  const pg = await fresh();
  await pg.click('#playBtn');
  const wins = []; let levels = 0, hiddenOk = true, revealOk = true, revealedInTube = 0, pickedEarly = 0, earlyOk = true;
  let expect = null, shownBeforeArrival = 0, worstClip = -1e9;
  for (let i = 0; i < 6000; i++) {
    const st = await pg.evaluate(STATE);
    if (st.mode !== 'playing') break;
    if (expect && st.level === expect.level + 1) {          // the ball just arrived after an early pick
      if (!(st.phase === 'tube' && st.side === expect.side)) earlyOk = false;
      pickedEarly++; expect = null;
    }
    if (st.level > levels) { levels = st.level; wins.push(st.win); }
    if (st.phase !== 'drop') worstClip = Math.max(worstClip, st.clip);
    if (levels >= 45) break;
    if (st.phase === 'at') {
      // no node that the ball has not entered may show its children
      for (const nd of st.nodes) if (!nd.entered && nd.rev) hiddenOk = false;
      if (st.t < 0.05) await pg.keyboard.press(st.l > st.r ? 'ArrowLeft' : 'ArrowRight');
    } else if (st.phase === 'tube' && st.tn) {
      if (st.tn.rev) {
        revealedInTube++;
        if (st.away < NODE_R - 0.06) revealOk = false;        // never while the ball is still inside the circle it came from
        if (st.dist > NODE_R + 0.15) shownBeforeArrival++;    // shown while the ball is still on its way to the chosen circle
        if (!expect && st.tn.lv !== null) {                   // pick right away, before the ball is at the center
          const side = st.tn.lv > st.tn.rv ? 'L' : 'R';
          await pg.keyboard.press(side === 'L' ? 'ArrowLeft' : 'ArrowRight');
          expect = { level: st.level, side };
        }
      }
    }
    await sleep(pg, 4);
  }
  check(levels >= 45, `played ${levels} levels`);
  check(hiddenOk, 'no pair is shown for a circle the ball has not been chosen towards');
  check(revealedInTube > 0 && revealOk, 'the pair appears only after the ball has left the circle it came from');
  check(shownBeforeArrival > 20, `the pair is on screen while the ball is still heading for the chosen circle (${shownBeforeArrival} samples)`);
  check(pickedEarly > 5 && earlyOk, `a pick made as soon as the pair appears is used on arrival (${pickedEarly} times)`);
  check(worstClip <= 1, `no shown circle is cut off by the screen edge (worst overflow ${worstClip.toFixed(1)} px)`);
  check(wins.every((w, i) => i === 0 || w <= wins[i - 1] + 1e-9), 'choice window never grows');
  check(wins[0] > wins.at(-1), `game speeds up: window ${wins[0].toFixed(2)}s to ${wins.at(-1).toFixed(2)}s`);
  check(Math.abs(wins.at(-1) - wins.at(-8)) < 1e-9, 'speed stops rising at the cap');
  check(wins.at(-1) >= 0.6, `capped window stays playable (${wins.at(-1).toFixed(2)}s)`);
  await pg.close();
}

// 3. The pair under a circle follows the pick: higher number gives equal or higher, lower number gives equal or lower.
{
  const pg = await fresh();
  const seen = { up: 0, down: 0 }; let bad = 0, games = 0, pairs = 0;
  for (let g = 0; g < 12; g++) {
    if (g > 0) { await pg.click('#againBtn', { timeout: 8000 }).catch(() => {}); }
    await pg.waitForSelector('#playBtn', { state: 'visible', timeout: 8000 });
    await pg.click('#playBtn'); games++;
    let lastKey = '';
    for (let i = 0; i < 4000; i++) {
      const st = await pg.evaluate(STATE);
      if (st.mode !== 'playing') break;
      if (st.rule) {
        const key = st.level + ':' + st.rule.dir;
        if (key !== lastKey) { lastKey = key; pairs++; seen[st.rule.dir]++; if (!st.rule.ok) bad++; }
      }
      if (st.phase === 'at') await pg.keyboard.press(Math.random() < 0.5 ? 'ArrowLeft' : 'ArrowRight');
      await sleep(pg, 4);
    }
    await sleep(pg, 1100);                              // wait for the end screen
  }
  check(bad === 0, `the pair always follows the pick (${pairs} pairs over ${games} random games)`);
  check(seen.up > 10 && seen.down > 10, `both kinds of pick were played (higher ${seen.up}, lower ${seen.down})`);
  await pg.close();
}

check(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
await browser.close();
process.exit(failed ? 1 : 0);
