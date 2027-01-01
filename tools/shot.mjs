// Headless check: load the game in a real browser, ride for a few seconds, take screenshots,
// and fail on any page error. Usage: node tools/shot.mjs <url> [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? 'shots';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto(url);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 30000 });
await page.evaluate('window.kd.free()');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/0-start.png` });

const state = () =>
  page.evaluate(() => {
    const r = window.kd.rider();
    return {
      t: +r.time.toFixed(2),
      z: +r.pos.z.toFixed(1),
      kmh: Math.round(Math.hypot(r.vel.x, r.vel.y, r.vel.z) * 3.6),
      grounded: r.grounded,
      lastAir: +r.lastAir.toFixed(2),
      crashed: r.crashed > 0,
    };
  });

// Tuck straight down for a while, carve, then jump.
await page.keyboard.down('KeyW');
await page.waitForTimeout(4000);
console.log('after tuck', await state());
await page.screenshot({ path: `${out}/1-speed.png` });
await page.keyboard.down('KeyD');
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/2-carve.png` });
await page.keyboard.up('KeyD');
await page.keyboard.down('Space');
await page.waitForTimeout(600);
await page.keyboard.up('Space');
await page.waitForTimeout(350);
console.log('in the air', await state());
await page.screenshot({ path: `${out}/3-air.png` });
await page.waitForTimeout(2500);
console.log('later', await state());
await page.screenshot({ path: `${out}/4-later.png` });

// Put the rider high over open snow and try each kind of trick with real key presses.
const launch = (lit) =>
  page.evaluate((lit) => {
    const r = window.kd.rider();
    Object.assign(r, { grounded: false, rail: null, crashed: 0, airTime: 0, yaw: 0 });
    r.pos = { x: r.pos.x, y: r.pos.y + 6, z: r.pos.z };
    r.vel = { x: 0, y: 14, z: 20 };
    if (lit) Object.assign(r.score, { lit: 14, meter: 1 });
  }, lit);
const result = () => page.evaluate(() => ({ last: window.kd.rider().score.last, pot: window.kd.rider().score.pot, mult: window.kd.rider().score.mult, air: window.kd.rider().lastAir, spin: window.kd.rider().lastSpin, crashed: window.kd.rider().crashed > 0 }));
await page.keyboard.up('KeyW');
async function trick(name, keys, lit = false) {
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1200);
  await launch(lit);
  await page.waitForTimeout(80);
  for (const k of keys) await page.keyboard.down(k);
  await page.waitForTimeout(520);
  await page.screenshot({ path: `${out}/trick-${name}.png` });
  for (const k of keys) await page.keyboard.up(k);
  await page.waitForFunction('window.kd.rider().grounded', null, { timeout: 8000 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/trick-${name}-landed.png` });
  console.log(name, JSON.stringify(await result()));
}
await trick('grab', ['KeyJ']);
await trick('pretzel', ['KeyJ', 'KeyL']);
await trick('backflip', ['KeyS', 'KeyK']);
await trick('spin', ['KeyD']);
await trick('helicopter', ['KeyI'], true);
await trick('cannonball', ['KeyW', 'KeyI'], true);
await trick('nap', ['KeyS', 'KeyI'], true);

// Drop onto the first rail.
await page.keyboard.press('KeyT');
await page.evaluate(() => {
  const r = window.kd.rider();
  const [a, b] = window.kd.rails()[0].points;
  const l = Math.hypot(b.x - a.x, b.z - a.z);
  const d = { x: (b.x - a.x) / l, z: (b.z - a.z) / l };
  r.pos = { x: a.x + d.x * 2 + 0.05, y: a.y + 1, z: a.z + d.z * 2 };
  r.vel = { x: d.x * 15, y: -2, z: d.z * 15 };
  r.yaw = Math.atan2(d.x, d.z);
  r.grounded = false;
});
await page.waitForTimeout(700);
await page.keyboard.press('KeyK', { delay: 60 });
await page.waitForTimeout(250);
console.log('on rail', await page.evaluate(() => window.kd.rider().rail?.stance ?? null));
await page.screenshot({ path: `${out}/rail.png` });
const sound = () =>
  page.evaluate(() => {
    const a = window.kd.sound.audio;
    const bins = new Uint8Array(a.mixer.meter.frequencyBinCount);
    a.mixer.meter.getByteFrequencyData(bins);
    return { state: a.ctx.state, playing: a.mixer.count, loudest: Math.max(...bins), failed: a.bank.failed };
  });
console.log('sound on the rail', JSON.stringify(await sound()));
const goTo = (z) =>
  page.evaluate((z) => {
    const r = window.kd.rider();
    Object.assign(r, { grounded: false, rail: null, crashed: 0 });
    const p = window.kd.place(z);
    r.pos = { ...p, y: p.y + 0.2 };
    r.vel = { x: 0, y: 0, z: 22 };
    r.yaw = 0;
  }, z);
for (const z of [900, 1800, 3000, 3560, 4540]) {
  await goTo(z);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/course-${z}.png` });
}
console.log('sound on the snow', JSON.stringify(await sound()), JSON.stringify(await page.evaluate('window.kd.info()')));
await page.keyboard.press('KeyR');
await page.waitForTimeout(300);
console.log('back at checkpoint, z', await page.evaluate('Math.round(window.kd.rider().pos.z)'));
const f0 = await page.evaluate('window.kd.frames()');
await page.waitForTimeout(2000);
const f1 = await page.evaluate('window.kd.frames()');
console.log('fps', (f1 - f0) / 2);

await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('no page errors');
