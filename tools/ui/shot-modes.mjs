// Headless check of the other cases: a trick event with less motion, and the finish.
// Usage: on-amd node tools/ui/shot-modes.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5206/ui.html';
const out = process.argv[3] ?? 'shots/ui-modes';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const errors = [];
const must = (ok, what) => ok || errors.push(`CHECK FAILED: ${what}`);
async function ride(name, { tricks, calm, left = 1 }) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: calm ? 'reduce' : 'no-preference' });
  page.on('pageerror', (e) => errors.push(e.stack));
  await page.goto(url);
  await page.waitForFunction('window.kdUi && window.kdUi.frames() > 5', null, { timeout: 60000 });
  for (let i = 0; i < left; i++) await page.keyboard.press('KeyA');
  if (tricks) await page.keyboard.press('KeyE');
  await page.keyboard.press('Enter');
  await page.evaluate('window.kdUi.watch(true), window.kdUi.skip(25)');
  await page.waitForTimeout(1200); // the arm has slid in by then
  await page.evaluate('window.kdUi.ui.callouts.clear()');
  await page.keyboard.press('Digit4');
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/${name}.png` });
  const moving = await page.evaluate(() => document.getAnimations().length);
  must(!calm || moving === 0, 'nothing is animated with less motion on');
  must((await page.evaluate("document.querySelectorAll('.kd-call').length")) === 1, 'one callout at a time');
  for (let i = 0; i < 150 && (await page.evaluate('window.kdUi.race().player.finishTime')) === null; i++) await page.evaluate('window.kdUi.skip(1)');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}-finish.png` });
  must((await page.evaluate('window.kdUi.race().player.finishTime')) !== null, 'the run reaches the finish');
  await page.close();
}
await ride('race', { tricks: false, calm: false, left: 7 });
await ride('tricks-calm', { tricks: true, calm: true });
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
