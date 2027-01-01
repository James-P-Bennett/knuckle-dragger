// Headless check of the race page: menu, countdown, pictures down the course, results.
// Usage: node tools/race-shot.mjs <baseUrl> [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5202/';
const out = process.argv[3] ?? 'shots/race';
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
await page.goto(new URL('race.html', base).href);
await page.waitForFunction('window.kdRace && window.kdRace.frames() > 5', null, { timeout: 30000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/0-menu.png` });
await page.keyboard.press('KeyW');
await page.evaluate(() => window.kdRace.watch(true));
await page.keyboard.press('Enter');
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/1-count.png` });
for (const t of [3, 12, 35, 55, 64, 80, 97, 120, 127]) {
  await page.evaluate((v) => window.kdRace.skipTo(v), t);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/2-t${String(t).padStart(3, '0')}.png` });
}
await page.evaluate(() => window.kdRace.skipTo(143));
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/3-finish.png` });
if (await page.evaluate(() => document.getElementById('results').hidden)) await page.keyboard.press('Enter');
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/4-results.png` });
console.log(await page.evaluate(() => window.kdRace.race().results().map((r) => `${r.place} ${r.member.id} ${r.time?.toFixed(1)} ${r.score}`).join('\n')));
await browser.close();
if (errors.length) { console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('no page errors');
