// Headless check of the course viewer: a picture in every section, then frame rate with eight riders.
// Usage: node tools/course-shot.mjs <baseUrl> [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5202/';
const out = process.argv[3] ?? 'shots/course';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => { errors.push(e.message); console.error(e.stack); });
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
await page.goto(new URL('course.html', base).href);
await page.waitForFunction('window.kdCourse && window.kdCourse.frames() > 5', null, { timeout: 30000 });
console.log('gpu', await page.evaluate(() => {
  const g = document.createElement('canvas').getContext('webgl2');
  return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
}));
await page.keyboard.press('KeyH');
await page.screenshot({ path: `${out}/00-start.png` });
await page.evaluate(() => window.kdCourse.auto(true));
for (const z of [180, 380, 900, 1100, 1480, 1850, 2390, 2660, 2800, 3050, 3400, 3560, 3760, 3880, 4240, 4480, 4560, 4760]) {
  await page.evaluate((v) => window.kdCourse.goTo(v), z);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/ride-${String(z).padStart(4, '0')}.png` });
}
const views = {
  'view-start': [-16, 9, 4, 40, 0, 2],
  'view-timber': [840, -10, 26, 1060, 0, 0],
  'view-jumps': [1830, -20, 22, 2100, 0, 0],
  'view-yard': [3545, 0, 20, 3760, 0, 0],
  'view-finale': [4470, 15, 18, 4640, 0, 4],
  'view-finish': [4880, -10, 9, 4985, 0, 5],
  'view-back': [4700, 20, 6, 4600, 0, 6],
};
await page.evaluate(() => window.kdCourse.pause(true));
for (const [name, v] of Object.entries(views)) {
  await page.evaluate((a) => window.kdCourse.look(...a), v);
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${out}/${name}.png` });
}
await page.evaluate(() => { window.kdCourse.pause(false); window.kdCourse.follow(); window.kdCourse.crowd(true); });
await page.evaluate(() => window.kdCourse.crowd(false));
await page.evaluate(() => window.kdCourse.solo(false));
await page.waitForTimeout(200);
console.log('scenery alone', await page.evaluate(() => window.kdCourse.stats()));
await page.evaluate(() => window.kdCourse.crowd(true));
for (const z of [0, 1000, 1900, 2900, 3600, 4500]) {
  await page.evaluate((v) => window.kdCourse.goTo(v), z);
  await page.waitForTimeout(400);
  const a = await page.evaluate(() => [window.kdCourse.frames(), performance.now()]);
  await page.waitForTimeout(2000);
  const b = await page.evaluate(() => [window.kdCourse.frames(), performance.now()]);
  console.log(`z ${z}: ${Math.round(((b[0] - a[0]) * 1000) / (b[1] - a[1]))} fps`, await page.evaluate(() => window.kdCourse.stats()));
}
await page.screenshot({ path: `${out}/crowd.png` });
await browser.close();
if (errors.length) { console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('no page errors');
