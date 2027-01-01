// Frame times for the course with eight riders, with the processor slowed down to stand in for an
// older PC. Usage: node tools/course-perf.mjs <baseUrl> [slowdown]
import { chromium } from 'playwright-core';

const base = process.argv[2] ?? 'http://localhost:5202/';
const slow = Number(process.argv[3] ?? 4);
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(new URL('course.html', base).href);
await page.waitForFunction('window.kdCourse && window.kdCourse.frames() > 5');
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
for (const crowd of [false, true]) {
  await page.evaluate((c) => { window.kdCourse.auto(true); window.kdCourse.crowd(c); }, crowd);
  for (const z of [10, 850, 1900, 2900, 3600, 4300]) {
    await page.evaluate((v) => window.kdCourse.goTo(v), z);
    await page.waitForTimeout(500);
    const r = await page.evaluate(() => new Promise((done) => {
      const t = [];
      let last = performance.now();
      const f = () => {
        const n = performance.now();
        t.push(n - last);
        last = n;
        if (t.length < 300) requestAnimationFrame(f);
        else {
          t.sort((a, b) => a - b);
          done({ middle: +t[150].toFixed(1), slowest1in20: +t[285].toFixed(1), worst: +t[299].toFixed(1), ...window.kdCourse.stats() });
        }
      };
      requestAnimationFrame(f);
    }));
    console.log(crowd ? 'eight riders' : 'one rider', 'z', z, JSON.stringify(r));
  }
}
await browser.close();
