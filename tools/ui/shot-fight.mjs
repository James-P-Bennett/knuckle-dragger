// Headless check of the run screen in a real race on the game page: the fight keys, callouts that
// stay off the fight prompts, teeth and brawls in the running order, items, and the filming switches.
// Usage: on-amd node tools/ui/shot-fight.mjs [url] [outDir] [width]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5206/';
const out = process.argv[3] ?? 'shots/ui-fight';
const width = Number(process.argv[4] ?? 1280);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width, height: (width * 9) / 16 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const must = (ok, what) => ok || errors.push(`CHECK FAILED: ${what}`);
// The very module the page uses: the dev server may have given it a longer address.
const ui = (code) => page.evaluate(async (code) => new Function('ui', code)((await import(performance.getEntriesByType('resource').find((r) => r.name.includes('/src/ui/run-screen.ts')).name)).runScreen()), code);
const seen = (sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].some((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'), sel);
/** Do any visible parts of these two touch? */
const touch = (a, b) =>
  page.evaluate(([a, b]) => {
    const rects = (s) => [...document.querySelectorAll(s)].filter((e) => e.textContent.trim() && getComputedStyle(e).visibility !== 'hidden').flatMap((e) => [...e.getClientRects()]).filter((r) => r.width && r.height);
    return rects(a).some((p) => rects(b).some((q) => p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom));
  }, [a, b]);
const PROMPTS = '#fight-pips, #fight-word, #fight-arrow';

await page.goto(new URL('?course=big-mountain', url).href);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
await page.keyboard.press('Enter');
await page.waitForFunction("window.kd.race().phase === 'running'", null, { timeout: 30000 });
await page.evaluate('window.kd.auto(true); window.kd.skip(8); window.kd.auto(false)');

/** The player and the first rival, side by side and already holding on. */
const grab = (z = 330) =>
  page.evaluate((z) => {
    const race = window.kd.race();
    const me = race.player;
    const foe = race.racers.find((r) => !r.isPlayer && r.partner === null && r.finishTime === null);
    [me, foe].forEach((r, i) => {
      const c = window.kd.place(z);
      Object.assign(r.sim, { grounded: true, rail: null, crashed: 0, pit: null, yaw: 0, ghost: 0 });
      r.sim.pos = { ...c, x: c.x + 5 - i * 1.15 };
      r.sim.vel = { x: 0, y: 0, z: 12 };
    });
    foe.temper.fists = () => ({ press: null, bail: false });
    return race.startFight(me.index, foe.index);
  }, z);
must(await grab(), 'the fight starts');
await page.waitForTimeout(800);
await shot('1-ready');
must(await page.evaluate(() => /Swing or block/.test(document.querySelector('.kd-help.on')?.textContent ?? '')), 'the fight keys are up');
must(!(await touch('.kd-help.on', PROMPTS)), 'the help stays off the prompts');
const CALLS = [
  { word: 'Milk Run', rank: 1, seconds: 9 },
  { word: 'Serenity had an airbag', rank: 1, seconds: 9 },
  { lead: 'Serenity throws like that?', word: 'Face full', rank: 2, face: 'serenity', bad: true, seconds: 9 },
  { lead: 'There goes 1,286,800', word: 'Mind the gap', rank: 3, bad: true, seconds: 9 },
];
for (const [i, c] of CALLS.entries()) {
  if (await page.evaluate('!window.kd.race().player.fight')) await grab();
  await ui(`ui.callouts.clear(); ui.callouts.push(${JSON.stringify(c)})`);
  await page.waitForTimeout(300);
  if (await page.evaluate("window.kd.race().player.fight?.phase === 'ready'")) await page.keyboard.press('KeyA');
  await page.waitForTimeout(150);
  await shot(`2-callout-${i}`);
  must(!(await touch('.kd-call:not(.torn)', `${PROMPTS}, .kd-corner, .kd-item`)), `callout ${i} covers nothing`);
  must(await page.evaluate(() => document.querySelector('.kd-call:not(.torn) .half').getBoundingClientRect().right <= innerWidth), `callout ${i} fits on the screen`);
}
await ui('ui.callouts.clear()');
// Swing until a blow has landed. The ground may break the grip first, and then it takes another go.
const foeHit = () => page.evaluate('window.kd.race().racers.some((r) => !r.isPlayer && r.teeth < 32)');
for (let i = 0; i < 200 && !(await foeHit()); i++) {
  if (await page.evaluate('!window.kd.race().player.fight')) await grab();
  if (await page.evaluate("window.kd.race().player.fight?.phase === 'ready'")) await page.keyboard.press('KeyW');
  await page.waitForTimeout(60);
}
for (let i = 0; i < 300 && (await page.evaluate('!!window.kd.race().player.fight')); i++) await page.waitForTimeout(30);
await page.waitForTimeout(250);
await shot('3-after');
must(!(await seen('.kd-call.side')), 'the words that end a fight are in the middle again');
must(!(await page.evaluate(() => /Swing or block/.test(document.querySelector('.kd-help.on')?.textContent ?? ''))), 'the fight keys go with the fight');
must(await seen('.face .lost'), 'lost teeth show in the running order');

// Two rivals at it, and a long list of dentist bills.
await page.evaluate(() => {
  const race = window.kd.race();
  race.racers.filter((r) => !r.isPlayer).slice(0, 5).forEach((r, i) => race.loseTeeth(r.index, 1 + i * 3));
  race.loseTeeth(race.player.index, 4);
});
await page.waitForTimeout(400);
await shot('4-teeth');

// Items the way the race hands them out.
const EVENTS = [['splat', true], ['splat', false], ['hook', true], ['pop', false]];
await page.evaluate(() => Object.assign(window.kd.race().player, { item: 'snowball', itemWait: 0.8 }));
await page.waitForTimeout(350);
await shot('5-flip');
await page.waitForFunction("document.querySelector('.kd-item.ready')", null, { timeout: 5000 }).catch(() => must(false, 'the card lands'));
must(await page.evaluate(() => document.querySelector('.kd-item span').textContent === 'Snowball'), 'the card lands on the right item');
await shot('5-held');
for (const [i, [kind, mine]] of EVENTS.entries()) {
  await ui('ui.callouts.clear()');
  await page.evaluate(({ kind, mine }) => {
    const race = window.kd.race();
    const foe = race.racers.find((r) => !r.isPlayer).index;
    const old = race.step.bind(race);
    race.step = (...a) => {
      old(...a);
      const [by, target] = mine ? [race.player.index, foe] : [foe, race.player.index];
      race.events.push({ type: 'item', kind, by, target });
      if (kind === 'splat') race.racers[target].sim.snowed = 1;
      race.step = old;
    };
  }, { kind, mine });
  await page.waitForTimeout(230);
  await shot(`6-${kind}-${mine ? 'mine' : 'theirs'}`);
  must(await seen('.kd-call .photo, .kd-call .art'), `a picture with the callout for ${kind}`);
}

// The filming switches.
await page.keyboard.press('F2');
await page.waitForTimeout(100);
must(!(await seen('.kd-help')) && (await seen('.kd-arm')), 'the first press takes only the help');
await page.keyboard.press('F2');
await page.waitForTimeout(150);
await shot('7-clean');
must(!(await seen('.kd-run')), 'the second press takes the whole screen');
await page.keyboard.press('F2');
must(await seen('.kd-run'), 'the third press brings it back');
await page.goto(new URL('?course=first-chair&film=clean', url).href);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
must(await page.evaluate("document.documentElement.classList.contains('film-clean')"), 'the address switches it off');
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
