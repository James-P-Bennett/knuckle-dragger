// Headless pictures of the mountain course: stills at race speed and a few fixed views.
// Usage: node tools/mountain-shot.mjs [baseUrl] [outDir] [sections, as numbers from 1, comma between] [meters between stills]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5202/';
const out = process.argv[3] ?? 'shots/mountain';
const only = (process.argv[4] ?? '1,2,3,4,5,6').split(',').map(Number);
const step = Number(process.argv[5] ?? 75);
mkdirSync(out, { recursive: true });
// z, x, height, then the spot looked at. z counts from the start of the section.
const VIEWS = {
  1: { gate: [-14, 5, 5, 60, 0, 0], cornice: [735, -30, 3, 690, -8, 10], under: [712, 24, 4, 690, -10, 8] },
  2: { fork: [170, 2, 7, 300, 6, 6], shelf: [470, 22, 4, 590, 14, 1], rejoin: [680, -8, 5, 590, 10, 10] },
  3: { bridge: [800, 14, 4, 940, 14, 0], crevasse: [946, -44, 9, 948, 20, -4], big: [1370, -24, 12, 1276, 0, 14], knuckle: [1500, -10, 6, 1700, 50, 20] },
  4: { mouth: [140, 2, 5, 200, 0, 8], inside: [235, 4, 3, 330, 0, 6], hole: [205, -8, 2, 232, 4, 14], out: [470, 10, 6, 428, 0, 8], cat: [488, 14, 3, 505, 24, 2], fall: [70, 0, 3, 96, -32, 9] },
  5: { boxes: [50, 8, 4, 100, 17, 2], cable: [222, -8, 6, 300, -15, 5], under: [300, -9, 2, 250, -17, 5], sheds: [262, 6, 7, 320, 20, 3], station: [180, -20, 4, 214, -38, 5], mill: [250, 24, 5, 296, 46, 7], crane: [340, 0, 3, 400, -8, 16] },
  6: { ledge: [175, -30, 4, 132, -10, 7], gorge: [480, 30, 12, 540, 0, -14], bridge: [492, 27, 3, 540, 27, 1], below: [540, -60, 6, 530, 24, 34], stand: [880, 20, 5, 930, 52, 4], finish: [1060, 0, 6, 1230, 0, 12] },
};
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
await page.goto(new URL('course.html?course=big-mountain', base).href);
await page.waitForFunction('window.kdCourse && window.kdCourse.frames() > 3', null, { timeout: 60000 });
await page.evaluate(() => window.kdCourse.ready);
await page.keyboard.press('KeyH');
await page.waitForTimeout(500);
console.log('build', await page.evaluate(() => window.kdCourse.stats()));
const sections = await page.evaluate(() => window.kdCourse.sections());
for (const n of only) {
  const { z: from, end } = sections[n - 1];
  await page.evaluate(() => (window.kdCourse.follow(), window.kdCourse.pause(false), window.kdCourse.auto(true)));
  for (let z = from + 20; z < end; z += step) {
    await page.evaluate((v) => window.kdCourse.goTo(v), Math.max(6, z - 36));
    await page.waitForTimeout(1100);
    await page.screenshot({ path: `${out}/${n}-ride-${String(z - from).padStart(4, '0')}.png` });
    console.log(n, z - from, JSON.stringify(await page.evaluate(() => window.kdCourse.stats())));
  }
  await page.evaluate(() => window.kdCourse.pause(true));
  for (const [name, v] of Object.entries(VIEWS[n] ?? {})) {
    await page.evaluate((a) => window.kdCourse.look(...a), [v[0] + from, v[1], v[2], v[3] + from, v[4], v[5]]);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/${n}-view-${name}.png` });
  }
}
await browser.close();
if (errors.length) { console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('no page errors');
