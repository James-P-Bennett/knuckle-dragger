// Headless pictures of the podium on both courses.
// Usage: node tools/podium-shot.mjs [baseUrl] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5202/';
const out = process.argv[3] ?? 'shots/podium';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
for (const [id, z] of [['big-mountain', 6564], ['first-chair', 5082]]) {
  await page.goto(new URL(`course.html?course=${id}`, base).href);
  await page.waitForFunction('window.kdCourse && window.kdCourse.frames() > 3', null, { timeout: 60000 });
  await page.evaluate(() => window.kdCourse.ready);
  await page.keyboard.press('KeyH');
  await page.evaluate(() => window.kdCourse.podium());
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${id}.png` });
  for (const [name, at] of Object.entries({ near: [z - 6, 1, 1.2, z, 0, 2.2], side: [z - 9, 14, 4, z, 0, 1.5], arrive: [z - 70, 0, 5, z, 0, 3] })) {
    await page.evaluate((a) => window.kdCourse.look(...a), at);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/${id}-${name}.png` });
  }
}
console.log('page errors', errors.length, errors.join('\n'));
await browser.close();
