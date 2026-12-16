"""Plays the game in a headless Chrome and checks the rules through the page's test hook.

Usage: python3 tests/e2e.py [path-to-chrome]
Needs: pip install playwright (the browser itself is taken from the path you give, or CHROME_PATH).
"""
import asyncio, os, sys, pathlib
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CHROME = sys.argv[1] if len(sys.argv) > 1 else os.environ.get('CHROME_PATH', '/usr/bin/google-chrome')
STATE = """(()=>{const g=__bitree.G();const n=g.cur;return {mode:g.mode,phase:g.phase,t:g.t,level:g.level,
  win:g.win,trav:g.trav,score:g.score,l:n&&n.lv,r:n&&n.rv,
  nodes:g.nodes.map(x=>({rev:x.revealed,entered:x.entered,lv:x.lv,rv:x.rv}))}})()"""

fails = []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 400, 'height': 760})
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.add_init_script("window.__BITREE_TEST=true;localStorage.setItem('bitree.v1',JSON.stringify({coins:0,best:0,owned:['Standard'],sel:'Standard',sound:false,tut:true}))")
        await pg.goto((ROOT / 'index.html').as_uri())
        await pg.wait_for_timeout(500)
        await pg.click('#playBtn')

        # 1. while the ball is still dropping towards the root, the root has no children yet
        st = await pg.evaluate(STATE)
        check(st['phase'] == 'drop' and not st['nodes'][0]['rev'], 'root children are hidden while the ball is still dropping')

        seen_win, hidden_ok, instant_ok, levels = [], True, True, 0
        for _ in range(4000):
            st = await pg.evaluate(STATE)
            if st['mode'] != 'playing': break
            if st['phase'] == 'at':
                # 2. the node the ball is on has its children; any node not yet entered has none
                for nd in st['nodes']:
                    if not nd['entered'] and nd['rev']: hidden_ok = False
                if st['l'] is None or st['r'] is None: instant_ok = False
                if st['level'] > levels:
                    levels = st['level']; seen_win.append(st['win'])
                if st['t'] < 0.05:
                    await pg.keyboard.press('ArrowLeft' if st['l'] > st['r'] else 'ArrowRight')
                if levels >= 45: break
            await pg.wait_for_timeout(8)
        check(hidden_ok, 'a chosen node shows no children until the ball has reached it')
        check(instant_ok, 'children values exist the moment the ball is on the node')
        check(levels >= 45, f'played {levels} levels with the larger-value strategy')
        check(all(seen_win[i] >= seen_win[i+1] - 1e-9 for i in range(len(seen_win)-1)), 'choice window never grows')
        check(seen_win[0] > seen_win[-1], f'game speeds up: window {seen_win[0]:.2f}s -> {seen_win[-1]:.2f}s')
        check(abs(seen_win[-1] - seen_win[-8]) < 1e-9, 'speed stops rising at the cap')
        check(seen_win[-1] >= 0.6, f'capped window stays playable ({seen_win[-1]:.2f}s)')

        # 3. a keypress just before arrival is applied as soon as the node appears (input buffer)
        await pg.reload(); await pg.wait_for_timeout(400)
        await pg.click('#playBtn')
        pressed = False
        for _ in range(4000):
            st = await pg.evaluate(STATE)
            if st['phase'] == 'drop' and not pressed:
                t = await pg.evaluate("__bitree.G().t")
                if t > 0.52:
                    await pg.keyboard.press('ArrowRight'); pressed = True
            if st['phase'] != 'drop' and pressed:
                break
            await pg.wait_for_timeout(4)
        await pg.wait_for_timeout(60)
        st = await pg.evaluate(STATE)
        check(pressed and st['phase'] == 'tube', f"early keypress is picked up on arrival (phase now {st['phase']})")

        check(not errs, 'no page errors ' + str(errs))
        await b.close()
    sys.exit(1 if fails else 0)

asyncio.run(main())
