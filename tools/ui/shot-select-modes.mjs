// The rider select in the game page, in odd window shapes, with less motion, and how long a flip takes.
// Usage: on-amd node tools/ui/shot-select-modes.mjs [base url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5206';
const out = process.argv[3] ?? 'shots/ui-select-modes';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const errors = [];
const open = async (name, path, width, height, extra = {}) => {
  const page = await browser.newPage({ viewport: { width, height }, ...extra });
  page.on('pageerror', (e) => errors.push(`${name}: ${e.stack}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await page.goto(base + path);
  await page.waitForFunction('document.querySelector(".kd-select:not([hidden])")', null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/${name}.png` });
  return page;
};
await (await open('wide', '/ui.html', 2560, 1080)).close();
await (await open('square', '/ui.html', 1024, 768)).close();
await (await open('4k', '/ui.html', 3840, 2160)).close();
const calm = await open('calm', '/ui.html', 1280, 720, { reducedMotion: 'reduce' });
const a = await calm.locator('.kd-rider').screenshot();
await calm.waitForTimeout(700);
if (!a.equals(await calm.locator('.kd-rider').screenshot())) errors.push('CHECK FAILED: the poster rider moves with less motion on');
await calm.close();
const game = await open('game', '/index.html', 1280, 720);
// The longest gap between two frames after each key, first time around and second.
const flips = await game.evaluate(async () => {
  const lap = [];
  for (let i = 0; i < 18; i++) {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD' }));
    let last = performance.now();
    let worst = 0;
    for (let k = 0; k < 25; k++) {
      await new Promise(requestAnimationFrame);
      const t = performance.now();
      worst = Math.max(worst, t - last);
      last = t;
    }
    lap.push(Math.round(worst));
  }
  return lap;
});
console.log(`longest frame after a flip, ms: first lap ${flips.slice(0, 9).join(' ')}, second lap ${flips.slice(9).join(' ')}`);
await game.locator('.kd-select .ticket').nth(6).click();
await game.locator('.kd-select .note').nth(1).click();
const picked = await game.evaluate(() => `${document.querySelector('.kd-select h2').textContent}, ${window.kd.race().setup.mode}, ${window.kd.race().player.member.id}`);
if (picked !== 'Tori Maddox, tricks, tori') errors.push(`CHECK FAILED: clicks in the game gave ${picked}`);
await game.locator('.kd-select .enter').click();
await game.waitForTimeout(1200);
await game.screenshot({ path: `${out}/game-after-enter.png` });
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
