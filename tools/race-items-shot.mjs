// Headless check of the player's four items in a real race: each one is put in the player's hand
// with a rival placed ahead, and used with the real E key.
// Usage: on-amd node tools/race-items-shot.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5201/';
const out = process.argv[3] ?? 'shots/race-items';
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
const must = (ok, what) => (console.log(ok ? 'ok  ' : 'FAIL', what), ok || errors.push(`CHECK FAILED: ${what}`));

await page.goto(new URL('?course=big-mountain', url).href);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
await page.waitForTimeout(1500);

/** A new race, 6 s in, with the player holding kind and one rival ahead on open snow. */
async function setUp(kind, ahead = 18, z = 1100) {
  if ((await page.evaluate('kd.stage()')) !== 'gate') await page.keyboard.press('KeyT');
  await page.waitForTimeout(300);
  await page.keyboard.press('Enter');
  await page.waitForFunction("kd.race().phase === 'running'", null, { timeout: 30000 });
  await page.evaluate(async ({ kind, ahead, z: from }) => {
    const { height } = kd.land();
    const race = kd.race();
    window.got = [];
    const step = race.step.bind(race);
    race.step = (...a) => {
      step(...a);
      for (const e of race.events) if (e.type === 'item') got.push(`${e.kind} ${e.by} ${e.target}`);
      else if (e.type === 'fight') for (const k of e.events) got.push(`${k} ${e.a} ${e.b}`);
      else if (e.type === 'bump') got.push(`bump ${e.a} ${e.b}`);
    };
    kd.auto(true);
    kd.skip(6);
    const me = race.player;
    const it = race.racers.find((r) => !r.isPlayer);
    window.me = me.index;
    window.it = it.index;
    const put = (r, x, z) => {
      const c = kd.place(z).x + x;
      Object.assign(r.sim, { grounded: true, rail: null, crashed: 0, pit: null, yaw: 0, ghost: 0, airTime: 0, airbag: 0, snowed: 0 });
      r.sim.pos = { x: c, y: height(c, z), z };
      // Along the snow, or they fly off the slope.
      r.sim.vel = { x: 0, y: (height(c, z + 1) - height(c, z)) * 20, z: 20 };
      r.mercy = 0;
      r.item = null;
    };
    // Everyone else goes far ahead, out of the way and out of range.
    race.racers.forEach((r, i) => r !== me && r !== it && put(r, -12 + i * 3, 3000));
    put(me, 0, from);
    put(it, 2, from + ahead);
    race.items.balls.length = race.items.ropes.length = 0;
    me.item = kind;
    me.itemWait = 0;
    got.length = 0;
  }, { kind, ahead, z });
  await page.waitForTimeout(250);
  await shot(`${kind}-0-held`);
}
const seen = (k) => page.evaluate((k) => got.includes(k.replace(/\bme\b/g, me).replace(/\bit\b/g, it)), k);
const calls = () => page.evaluate(() => [...document.querySelectorAll('.kd-calls .left b')].map((e) => e.textContent).join(', '));
const until = (k, ms) => page.waitForFunction((k) => got.includes(k.replace(/\bme\b/g, me).replace(/\bit\b/g, it)), k, { timeout: ms, polling: 'raf' }).then(() => true, () => false);

// Away from the rolls near z 1100: a low throw can hit the snow there, as it may in the game.
await setUp('snowball', 18, 1900);
await page.keyboard.press('KeyE');
await page.waitForTimeout(150);
must(await seen('throw me it'), 'E throws the snowball at the rival ahead');
await shot('snowball-1-thrown');
must(await until('splat me it', 4000), 'it hits');
await page.waitForTimeout(150);
await shot('snowball-2-hit');
must((await calls()).includes('Splat'), `the callout is right, got: ${await calls()}`);
must(await page.evaluate('kd.race().racers[it].sim.snowed > 0 && kd.race().racers[it].sim.crashed <= 0 && kd.race().player.item === null'), 'the rival is snowed on and still up, and the hand is empty');

console.log((await page.evaluate('got')).join(', '));

await setUp('rope', 18, 1900);
await page.keyboard.press('KeyE');
await page.waitForTimeout(250);
await shot('rope-1-out');
must(await until('hook me it', 2000), 'the rope hooks the rival');
await page.waitForTimeout(150);
await shot('rope-2-hooked');
must((await calls()).includes('Get back here'), `the callout is right, got: ${await calls()}`);
must(await until('reeled me it', 5000), 'it reels the player in');
await page.waitForTimeout(200);
must(await page.evaluate('kd.race().player.fight !== null && kd.race().player.partner === it'), 'and that starts a fight with that rival');
await shot('rope-3-fight');

console.log((await page.evaluate('got')).join(', '));

await setUp('airbag', 200);
await page.keyboard.press('KeyE');
await page.waitForTimeout(400);
must(await page.evaluate('kd.rider().airbag > 0'), 'E blows up the airbag');
await shot('airbag-1-on');
// Straight into the nearest tree.
await page.evaluate(async () => {
  const TERRAIN = kd.land();
  const { height } = TERRAIN;
  const s = kd.rider();
  const t = TERRAIN.trees.find((q) => q.z > 1110 && q.z < 1900 && Math.abs(q.x - TERRAIN.centerX(q.z)) < 45 && Math.abs(height(q.x, q.z - 8) - height(q.x, q.z)) < 6);
  s.pos = { x: t.x, y: height(t.x, t.z - 8), z: t.z - 8 };
  s.vel = { x: 0, y: (height(t.x, t.z - 7) - height(t.x, t.z - 8)) * 20, z: 20 };
  s.yaw = 0;
  s.grounded = true;
  window.crashes = kd.race().player.crashes;
});
must(await until('pop me me', 2000), 'a tree pops it');
await page.waitForTimeout(150);
await shot('airbag-2-popped');
must((await calls()).includes('Boing'), `the callout is right, got: ${await calls()}`);
must(await page.evaluate('kd.race().player.crashes === crashes && kd.rider().crashed <= 0 && kd.rider().airbag <= 0'), 'the player stays up, with no crash counted');

console.log((await page.evaluate('got')).join(', '));

await setUp('wax');
const before = await page.evaluate('kd.rider().vel.z');
await page.keyboard.press('KeyE');
await page.waitForTimeout(600);
await shot('wax-1');
must((await page.evaluate('kd.rider().vel.z')) > before + 5, 'Rocket Wax pushes');
must((await calls()).includes('Hot wax'), `the callout is right, got: ${await calls()}`);

await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
