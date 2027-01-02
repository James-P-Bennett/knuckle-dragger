// Pictures of a staged scene at set seconds, next to where everyone is.
// Usage: on-amd node tools/stage-shot.mjs [url] [outDir] [scene] [times] [shots as JSON]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5203/';
const out = process.argv[3] ?? 'shots/stage';
const scene = process.argv[4] ?? 'cold-open';
const times = (process.argv[5] ?? '0,0.5,1,1.5,2,2.5,3,3.5,4').split(',').map(Number);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
await page.goto(new URL(`stage.html?clean&paused&scene=${scene}`, url).href);
await page.waitForFunction('window.stage && window.stage.ready()', null, { timeout: 60000 });
if (process.argv[6]) await page.evaluate((s) => void (window.stage.show.shots = s), JSON.parse(process.argv[6]));
for (const t of times) {
  const s = await page.evaluate(async (t) => {
    window.stage.seek(t);
    const n = window.stage.frames();
    while (window.stage.frames() < n + 3) await new Promise(requestAnimationFrame);
    return window.stage.state();
  }, t);
  await page.screenshot({ path: `${out}/${scene}-${t.toFixed(2)}.png` });
  console.log(t.toFixed(2), s.fight.map((f) => `${f.phase} ${f.hits}`).join(' '), s.riders.map((r) => `${r.who} z ${r.z.toFixed(1)} x ${r.x.toFixed(1)} up ${r.up.toFixed(1)}${r.crashed > 0 ? ' down' : ''}`).join(' | '));
}
// The same second twice must be the same to the last digit.
const twice = await page.evaluate((t) => [0, 1].map(() => (window.stage.seek(t), JSON.stringify(window.stage.state()))), times.at(-1));
if (twice[0] !== twice[1]) errors.push('CHECK FAILED: the scene does not repeat');
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
