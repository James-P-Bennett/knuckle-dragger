// Headless check of the cast viewer: lineup, then each face clean and fully beaten up.
// Usage: node tools/cast-shot.mjs <baseUrl> [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? 'shots/cast';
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
await page.goto(new URL('cast.html', base).href);
await page.waitForFunction('window.kdCast && window.kdCast.frames() > 5', null, { timeout: 30000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/lineup.png` });
const count = await page.evaluate(() => window.kdCast.count);
for (let i = 0; i < count; i++) {
  await page.evaluate((n) => { window.kdCast.select(n); window.kdCast.zoom(true); window.kdCast.damage(0); }, i);
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${out}/face-${i}-clean.png` });
  await page.evaluate(() => window.kdCast.damage(4));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/face-${i}-beaten.png` });
}
await browser.close();
if (errors.length) { console.error('PAGE ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('no page errors');
