// Headless check of the item cards, the item callouts and the loading card.
// Usage: on-amd node tools/ui/shot-items.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5206/ui.html';
const out = process.argv[3] ?? 'shots/ui-items';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
// Notes when the loading card comes and goes, and holds the first one so it can be seen.
await page.addInitScript(() => {
  window.card = [];
  new MutationObserver(() => {
    const c = document.querySelector('.kd-load');
    const on = !!c && !c.hidden;
    if (on !== (window.card.length % 2 === 1)) window.card.push(performance.now());
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
});
await page.goto(url);
await page.waitForFunction('window.kdUi && window.kdUi.frames() > 5', null, { timeout: 60000 });
await page.waitForTimeout(500);
await page.keyboard.press('KeyQ');
await page.waitForFunction('window.card.length === 4', null, { timeout: 30000 });
const t = await page.evaluate('window.card.map(Math.round)');
console.log(`loading card up for ${t[1] - t[0]} ms at the start and ${t[3] - t[2]} ms on a course change`);
if (await page.evaluate("!document.querySelector('.kd-load').hidden")) errors.push('CHECK FAILED: the loading card stays up');
// The build is over too fast to photograph, so the card is put back by hand.
for (const gate of [false, true]) {
  await page.evaluate(async (gate) => (await import('/src/ui/loading.ts')).showLoading(gate ? 'First Chair' : 'Big Mountain', gate), gate);
  await page.waitForTimeout(1500);
  await shot(gate ? 'loading-gate' : 'loading-start');
  await page.evaluate(async () => (await import('/src/ui/loading.ts')).hideLoading());
}
await page.keyboard.press('Enter');
await page.waitForFunction("window.kdUi.race().phase === 'running'", null, { timeout: 20000 });
await page.evaluate('window.kdUi.watch(true); window.kdUi.skip(6)');
for (let i = 0; i < 4; i++) {
  await page.keyboard.press('Digit7');
  if (i === 0) {
    await page.waitForTimeout(200);
    await shot('item-rolling');
  }
  await page.waitForTimeout(150); // until the next frame has seen the new item
  await page.waitForFunction('window.kdUi.ui.itemReady', null, { timeout: 10000 });
  await page.waitForTimeout(250);
  await shot(`item-${i}`);
}
await page.keyboard.press('KeyE');
await page.waitForTimeout(200);
if (await page.evaluate("!document.querySelector('.kd-item').hidden")) errors.push('CHECK FAILED: the card stays after the item is used');
for (let i = 0; i < 6; i++) {
  await page.evaluate('window.kdUi.ui.callouts.clear()');
  await page.keyboard.press('Digit8');
  await page.waitForTimeout(260);
  await shot(`call-${i}`);
}
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
