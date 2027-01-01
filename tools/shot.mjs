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
