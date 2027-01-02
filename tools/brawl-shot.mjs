// Headless check of fights and items inside a real race, and of the trailer shot: Mabel punches
// Duke off the First Chair cornice. Usage: on-amd node tools/brawl-shot.mjs [url] [outDir] [lane]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5201/';
const out = process.argv[3] ?? 'shots/brawl';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const must = (ok, what) => ok || errors.push(`CHECK FAILED: ${what}`);
const KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' };

await page.goto(new URL('?course=big-mountain', url).href);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.keyboard.press('Digit6');
// One rider sits out every race. Ask for a new field until Duke is in it.
for (let i = 0; i < 20 && !(await page.evaluate("window.kd.race().racers.some((r) => r.member.id === 'duke')")); i++) {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(100);
}
await page.keyboard.press('Enter');
await page.waitForFunction("window.kd.race().phase === 'running'", null, { timeout: 30000 });
await page.evaluate('window.kd.auto(true); window.kd.skip(6); window.kd.auto(false)');
const lip = await page.evaluate(() => window.kd.course().cliffs.find((c) => c.drop === 12).edge[0].z);

/** Mabel grabs Duke this far before the lip, both at this speed. */
await page.evaluate(({ z, lane }) => {
  const race = window.kd.race();
  const me = race.player;
  const duke = race.racers.find((r) => r.member.id === 'duke');
  [me, duke].forEach((r, i) => {
    const c = window.kd.place(z);
    Object.assign(r.sim, { grounded: true, rail: null, crashed: 0, pit: null, yaw: 0, ghost: 0 });
    r.sim.pos = { ...c, x: c.x + lane - i * 1.15 };
    r.sim.vel = { x: 0, y: 0, z: 36 };
  });
  window.kd.skip(1 / 120);
  // For the film Duke takes every punch.
  duke.temper.fists = () => ({ press: null, bail: false });
  window.started = race.startFight(me.index, duke.index);
}, { z: lip - 100, lane: Number(process.argv[4] ?? -8) });
must(await page.evaluate('window.started'), 'the grab starts');
await page.waitForTimeout(50);
let shots = 0;
let last = '';
let n = 0;
for (let i = 0; i < 900; i++) {
  const f = await page.evaluate(() => {
    const { player: me } = window.kd.race();
    return me.fight && { phase: me.fight.phase, t: me.fight.t, mine: me.fight.attacker === me.side, dir: me.fight.dir, hits: [...me.fight.hits], z: me.sim.pos.z };
  });
  if (!f) break;
  if (f.phase !== last) {
    last = f.phase;
    if (shots < 12) await shot(`1-fight-${String(shots++).padStart(2, '0')}-${f.phase}`);
  }
  if (f.phase === 'ready' && f.mine && f.t >= 0.2) await page.keyboard.press(KEYS[['up', 'left', 'down', 'right'][n++ % 4]]);
  if (f.phase === 'windup' && !f.mine && f.t > 0.35) await page.keyboard.press(KEYS[f.dir]);
  await page.waitForTimeout(15);
}
for (let i = 0; i < 10; i++) {
  await shot(`2-after-${i}`);
  await page.waitForTimeout(100);
}
console.log(JSON.stringify(await page.evaluate((lip) => {
  const duke = window.kd.race().racers.find((r) => r.member.id === 'duke');
  const me = window.kd.race().player;
  return { mabel: { past: me.sim.pos.z - lip, teeth: me.teeth, injuries: me.injuries }, duke: { past: duke.sim.pos.z - lip, teeth: duke.teeth, injuries: duke.injuries } };
}, lip)));

// Now an item out of a crate, used with E.
await page.evaluate('window.kd.auto(true)');
await page.evaluate(() => { for (let i = 0; i < 6000 && !window.kd.race().player.item; i++) window.kd.skip(1 / 60); });
await page.waitForTimeout(250);
await shot('3-flip');
await page.waitForTimeout(900);
await shot('4-holding');
console.log('found', await page.evaluate('window.kd.race().player.item'));
await page.evaluate("window.kd.race().player.item = 'wax'");
await page.keyboard.press('KeyE');
await page.waitForTimeout(250);
await shot('5-used');
must(await page.evaluate('window.kd.race().player.item === null && window.kd.rider().wax > 0'), 'E uses the item');

// The rest of the race, counting what everyone gets up to.
const tally = await page.evaluate(() => {
  const count = {};
  const race = window.kd.race();
  for (let i = 0; i < 40000 && race.phase !== 'done'; i++) {
    window.kd.skip(1 / 120);
    for (const e of race.events) {
      const names = e.type === 'fight' ? e.events : e.type === 'item' ? [e.kind] : e.type === 'crate' ? ['crate'] : [];
      for (const k of names) count[k] = (count[k] ?? 0) + 1;
    }
  }
  return { count, results: race.results().map((r) => `${r.place} ${r.member.id} ${r.time?.toFixed(1)} teeth ${r.teeth} ${r.injuries.join(',')}`) };
});
console.log(JSON.stringify(tally.count), '\n' + tally.results.join('\n'));
await page.waitForTimeout(400);
await shot('6-results');
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
