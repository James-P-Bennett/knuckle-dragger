// Headless pictures of the mountain course: stills at race speed and a few fixed views.
// Usage: node tools/mountain-shot.mjs [baseUrl] [outDir] [course]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5202/';
const out = process.argv[3] ?? 'shots/mountain';
const course = process.argv[4] ?? 'big-mountain';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
await page.goto(new URL(`course.html?course=${course}`, base).href);
await page.waitForFunction('window.kdCourse && window.kdCourse.frames() > 3', null, { timeout: 60000 });
await page.evaluate(() => window.kdCourse.ready);
await page.keyboard.press('KeyH');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/00-gate.png` });
console.log('build', await page.evaluate(() => window.kdCourse.stats()));
await page.evaluate(() => window.kdCourse.auto(true));
for (const z of [100, 250, 340, 440, 560, 660, 740, 800, 900, 985, 1045, 1120, 1230, 1310, 1385, 1470, 1600]) {
  await page.evaluate((v) => window.kdCourse.goTo(v - 40), z);
  await page.waitForTimeout(1100);
  await page.screenshot({ path: `${out}/ride-${String(z).padStart(4, '0')}.png` });
  console.log(z, JSON.stringify(await page.evaluate(() => window.kdCourse.stats())));
}
await page.evaluate(() => window.kdCourse.pause(true));
const views = {
  'view-kicker': [735, -14, 5, 790, 0, 4],
  'view-cliff-back': [860, -10, 8, 794, 0, 8],
  'view-crevasse': [1000, 20, 9, 1050, -6, -8],
  'view-crevasse-side': [1046, -44, 9, 1048, 20, -4],
  'view-big-back': [1470, -24, 12, 1376, 0, 14],
  'view-shelf': [520, 4, 9, 640, -14, 2],
  'view-rail': [1252, -20, 3, 1290, -12, 1],
  'view-log': [592, 11, 3, 620, 7, 1],
  'view-bridge': [900, 14, 4, 1040, 14, 0],
  'view-knuckle': [1620, -10, 6, 1790, 50, 20],
};
for (const [name, v] of Object.entries(views)) {
  await page.evaluate((a) => window.kdCourse.look(...a), v);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${name}.png` });
}
await browser.close();
if (errors.length) { console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('no page errors');
