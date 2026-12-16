// Checks how the game fills different screens: phones (portrait and landscape), a tablet, and a desktop window.
// Usage: node tests/layout.mjs [path-to-chrome]      (needs: npm install)
import { chromium } from 'playwright-core';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chrome = process.argv[2] || process.env.CHROME_PATH || '/usr/bin/google-chrome';
const url = pathToFileURL(path.join(root, 'index.html')).href;
let failed = 0;
const check = (cond, msg) => { console.log((cond ? 'ok   ' : 'FAIL ') + msg); if (!cond) failed++; };
const near = (a, b, tol = 1) => Math.abs(a - b) <= tol;

const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
const errs = [];

async function open(opts) {
  const ctx = await browser.newContext(opts);
  const pg = await ctx.newPage();
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.addInitScript(`window.__BITREE_TEST=true;localStorage.setItem('bitree.v1',JSON.stringify({coins:300,best:0,owned:['Standard'],sel:'Standard',sound:false,tut:true}))`);
  await pg.goto(url);
  await pg.waitForTimeout(400);
  return { ctx, pg };
}
const rect = (pg, sel) => pg.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, sel);
const inside = (r, W, H) => r.x >= -0.5 && r.y >= -0.5 && r.r <= W + 0.5 && r.b <= H + 0.5;

async function screenChecks(name, pg, W, H, expectStage) {
  const st = await rect(pg, '#stage');
  check(near(st.w, expectStage.w, 1.5) && near(st.h, H) && near(st.x, expectStage.x, 1.5) && near(st.y, 0),
    `${name}: game area is ${st.w.toFixed(0)} x ${st.h.toFixed(0)} at x=${st.x.toFixed(0)} (expected ${expectStage.w.toFixed(0)} x ${H} at x=${expectStage.x.toFixed(0)})`);
  const scroll = await pg.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth }));
  check(scroll.sh <= scroll.ih + 1 && scroll.sw <= scroll.iw + 1, `${name}: the page does not scroll`);
  const cvs = await pg.evaluate(() => { const c = document.getElementById('c'), r = c.getBoundingClientRect(), d = Math.min(3, devicePixelRatio); return { w: c.width, h: c.height, ew: Math.round(r.width * d), eh: Math.round(r.height * d) }; });
  check(Math.abs(cvs.w - cvs.ew) <= 1 && Math.abs(cvs.h - cvs.eh) <= 1, `${name}: canvas is sharp, ${cvs.w} x ${cvs.h} pixels for the screen`);
  const play = await rect(pg, '#playBtn'), foot = await rect(pg, '#home .foot');
  check(inside(play, W, H) && inside(foot, W, H), `${name}: menu is fully on screen`);
  const rows = await rect(pg, '#home .row'), title = await rect(pg, '#home h1'), best = await rect(pg, '#bestLine');
  const footShown = await pg.evaluate(() => getComputedStyle(document.querySelector('#home .foot')).display !== 'none');
  const hit = (p, q) => p.x < q.r && q.x < p.r && p.y < q.b && q.y < p.b;
  check(!hit(play, title) && !hit(play, best) && !hit(rows, best) && !(footShown && hit(foot, rows)) && !(footShown && hit(foot, best)),
    `${name}: menu items do not overlap each other`);
}

// Desktop window: unchanged, a 520 px column in the middle
{
  const { ctx, pg } = await open({ viewport: { width: 1280, height: 800 } });
  await screenChecks('desktop 1280x800', pg, 1280, 800, { w: 520, x: 380 });
  await ctx.close();
}
// Phone, portrait: fills the whole screen
{
  const { ctx, pg } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  await screenChecks('phone portrait 390x844', pg, 390, 844, { w: 390, x: 0 });
  await pg.click('#playBtn');
  await pg.waitForTimeout(300);
  const sc = await rect(pg, '#score'), hud = await rect(pg, '.hud');
  check(inside(sc, 390, 844) && inside(hud, 390, 844), 'phone portrait: score and coins are on screen while playing');
  await pg.screenshot({ path: '/tmp/layout_portrait.png' });
  await ctx.close();
}
// Small phone: shop fits
{
  const { ctx, pg } = await open({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await screenChecks('small phone 360x640', pg, 360, 640, { w: 360, x: 0 });
  await pg.click('#shopBtn'); await pg.waitForTimeout(200);
  const card = await rect(pg, '#shop .card');
  check(inside(card, 360, 640), 'small phone: ball shop fits on the screen');
  await ctx.close();
}
// Phone, landscape: full height, game column in the middle
{
  const { ctx, pg } = await open({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const w = Math.min(844, 390 * 0.75);
  await screenChecks('phone landscape 844x390', pg, 844, 390, { w, x: (844 - w) / 2 });
  await pg.screenshot({ path: '/tmp/layout_landscape.png' });
  await ctx.close();
}
// Tablet, portrait: whole width
{
  const { ctx, pg } = await open({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await screenChecks('tablet 820x1180', pg, 820, 1180, { w: 820, x: 0 });
  await ctx.close();
}
check(errs.length === 0, 'no page errors ' + JSON.stringify(errs));
await browser.close();
process.exit(failed ? 1 : 0);
