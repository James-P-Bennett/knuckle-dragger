// Headless check of a fight that goes over the cornice still locked, in a real race: first held
// all the way down, then let go with the real Shift key, then with a punch on the way down the 20 m cliff.
// Usage: on-amd node tools/air-fight-shot.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5201/';
const out = process.argv[3] ?? 'shots/air-fight';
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
const must = (ok, what) => (console.log(ok ? 'ok  ' : 'FAIL', what), ok || errors.push(`CHECK FAILED: ${what}`));
await page.goto(new URL('?course=big-mountain', url).href);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.keyboard.press('Digit6');

for (const [name, drop, lane, letGo, back = 42] of [['held', 12, -40, false], ['bailed', 12, -40, true], ['punch', 20, -27, false, 20]]) {
  if ((await page.evaluate('kd.stage()')) !== 'gate') await page.keyboard.press('KeyT');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForFunction("kd.race().phase === 'running'", null, { timeout: 30000 });
  const started = await page.evaluate(({ drop, lane, back }) => {
    kd.auto(true);
    kd.skip(6);
    kd.auto(false);
    const race = kd.race();
    const T = kd.land();
    const z = kd.course().cliffs.filter((c) => c.drop === drop)[0].edge[0].z - back;
    const me = race.player;
    const it = race.racers.find((r) => !r.isPlayer);
    window.it = it.index;
    window.got = [];
    const step = race.step.bind(race);
    race.step = (...a) => {
      step(...a);
      for (const e of race.events) if (e.type === 'fight' && [e.a, e.b].includes(me.index)) got.push(...e.events);
    };
    // The rival hangs on whatever happens, and punches nobody.
    it.temper.fists = () => ({ press: null, bail: false });
    [me, it].forEach((r, i) => {
      const x = T.centerX(z) + lane - i * 1.15;
      Object.assign(r.sim, { grounded: true, rail: null, crashed: 0, pit: null, yaw: 0, ghost: 0, airbag: 0 });
      r.sim.pos = { x, y: T.height(x, z), z };
      r.sim.vel = { x: 0, y: (T.height(x, z + 1) - T.height(x, z)) * 17, z: 17 };
    });
    window.crashes = me.crashes;
    return race.startFight(me.index, it.index);
  }, { drop, lane, back });
  must(started, `${name}: the grab starts`);
  let n = 0;
  let swung = false;
  for (let i = 0; i < 400; i++) {
    const s = await page.evaluate(() => {
      const f = kd.race().player.fight;
      const c = kd.camera();
      const r = kd.rider();
      return f && { off: f.off, phase: f.phase, mine: f.attacker === kd.race().player.side, word: document.getElementById('fight-word').textContent, far: Math.hypot(c.x - r.pos.x, c.y - r.pos.y, c.z - r.pos.z), up: c.y - r.pos.y };
    });
    if (!s) break;
    if (s.off > 0.1 && s.phase === 'ready' && s.mine && !swung) {
      swung = true;
      await page.keyboard.press('KeyA');
    }
    if (s.off > 0) {
      await page.screenshot({ path: `${out}/${name}-${String(n++).padStart(2, '0')}.png` });
      console.log(`  ${s.off.toFixed(2)} s off the snow, camera ${s.far.toFixed(1)} m away, ${s.up.toFixed(1)} up, "${s.word}"`);
      if (letGo && s.word.startsWith('SHIFT TO LET')) await page.keyboard.press('ShiftLeft');
    } else await page.waitForTimeout(15);
  }
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${name}-after.png` });
  await page.waitForTimeout(1200);
  const end = await page.evaluate(() => ({ got: window.got, me: kd.race().player.crashes - crashes, injuries: kd.race().player.injuries }));
  console.log(' ', end.got.join(', '), '|', end.injuries.join(', '));
  if (letGo) must(end.got.includes('bail') && end.me === 0, `${name}: Shift in the air saves the player`);
  else must(end.got.includes('pileUp') && end.me === 1 && end.injuries.at(-1) === 'landing', `${name}: landing locked puts the player down, and it counts as a landing`);
}
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
