// Pictures of the comic book trial on Air Mail, old and new from the same spots, and what it costs.
// Usage: node tools/comic-shot.mjs [baseUrl] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5202/';
const out = process.argv[3] ?? 'shots/comic';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
// Timing a frame has to wait for the card, and the driver grumbles about that.
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GPU stall due to ReadPixels') && errors.push(m.text().slice(0, 1500)));
await page.goto(new URL('course.html', base).href);
await page.waitForFunction('window.kdCourse && window.kdCourse.frames() > 5', null, { timeout: 60000 });
await page.evaluate(() => kdCourse.auto(true));
const settle = async (mode) => {
  const from = await page.evaluate((m) => (kdCourse.comic(m), kdCourse.frames()), mode);
  await page.waitForFunction((f) => kdCourse.frames() > f + 4, from, { timeout: 30000 });
};
for (const z of [1735, 1850, 2000, 2150]) {
  await page.evaluate((v) => { kdCourse.pause(false); kdCourse.goTo(v); }, z);
  await page.waitForTimeout(900);
  await page.evaluate(() => kdCourse.pause(true));
  for (const mode of ['old', 'new']) {
    await settle(mode);
    await page.screenshot({ path: `${out}/${z}-${mode}.png` });
  }
}
// Old and new take turns, so anything else using the card slows both alike. The middle run counts.
for (const z of [1850, 2150, 2450]) {
  await page.evaluate((v) => kdCourse.goTo(v), z);
  await settle('new');
  const ms = await page.evaluate(() => {
    const t = { old: [], new: [] };
    for (let i = 0; i < 9; i++) for (const m of ['old', 'new']) t[m].push(kdCourse.cost(m));
    for (const m of ['old', 'new']) t[m] = +t[m].sort((a, b) => a - b)[4].toFixed(2);
    return t;
  });
  console.log(`z ${z}: old ${ms.old} ms, new ${ms.new} ms a frame at 1920 by 1080`, JSON.stringify(await page.evaluate(() => kdCourse.stats())));
}
await page.evaluate(() => kdCourse.goTo(2150));
await settle('split');
await page.screenshot({ path: `${out}/split.png` });
await browser.close();
console.log(errors.length ? 'PAGE ERRORS:\n' + [...new Set(errors)].join('\n') : 'no page errors');
process.exit(errors.length ? 1 : 0);
