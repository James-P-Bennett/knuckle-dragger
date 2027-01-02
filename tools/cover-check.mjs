// Where does scenery stand between the chase camera and the rider? Rides many lanes and lists the spots.
// Usage: node tools/cover-check.mjs [baseUrl] [course] [outFile]
import { chromium } from 'playwright-core';
import { writeFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5202/';
const course = process.argv[3] ?? 'big-mountain';
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
page.setDefaultTimeout(600000);
page.on('pageerror', (e) => console.log('page error', e.message));
await page.goto(new URL(`course.html?course=${course}`, base).href);
await page.waitForFunction('window.kdCourse && window.kdCourse.frames() > 3');
await page.evaluate(() => window.kdCourse.ready);
await page.evaluate(() => window.kdCourse.pause(true));
const sections = await page.evaluate(() => window.kdCourse.sections());
const all = [];
let looks = 0;
for (const s of sections) for (let lane = -24; lane <= 24; lane += 4) {
  const { looks: n, out: hits } = await page.evaluate(([l, a, b]) => window.kdCourse.covered(l, a, b), [lane, Math.max(s.z, 10), s.end]);
  looks += n;
  all.push(...hits.map((h) => ({ section: s.name, lane, ...h })));
}
// One line for each thing in the way, worst first.
const spots = new Map();
for (const h of all) {
  const key = `${h.section} | ${h.what} | z ${Math.round(h.at[2] / 10) * 10} x ${Math.round(h.at[0] / 5) * 5}`;
  const q = spots.get(key) ?? { frames: 0, full: 0, up: h.at[1], lanes: new Set() };
  q.frames++;
  if (h.share >= 0.6) q.full++;
  q.lanes.add(h.lane);
  spots.set(key, q);
}
console.log(`${looks} looks, ${all.length} with something in the way, ${all.filter((h) => h.share >= 0.6).length} mostly covered, 0.1 s apart`);
for (const [k, q] of [...spots].sort((a, b) => b[1].full - a[1].full || b[1].frames - a[1].frames).slice(0, 70)) console.log(`${q.full}/${q.frames} ${k} up ${q.up} lanes ${[...q.lanes]}`);
if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify(all));
await browser.close();
