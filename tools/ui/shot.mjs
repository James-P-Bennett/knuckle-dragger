// Headless check of the interface demo: every part of the run screen, during a real race.
// Usage: on-amd node tools/ui/shot.mjs [url] [outDir] [width] [height]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5206/ui.html';
const out = process.argv[3] ?? 'shots/ui';
const [width, height] = [Number(process.argv[4] ?? 1280), Number(process.argv[5] ?? 720)];
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width, height } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('request', (r) => !/^(http:\/\/localhost|data:|blob:)/.test(r.url()) && errors.push(`outside request ${r.url()}`));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const key = (k) => page.keyboard.press(k);

await page.goto(url);
await page.waitForFunction('window.kdUi && window.kdUi.frames() > 5', null, { timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
await shot('0-gate');
await key('Enter');
await page.waitForTimeout(1500);
await shot('1-count');
await page.waitForFunction("window.kdUi.race().phase === 'running'", null, { timeout: 20000 });
await page.waitForTimeout(250);
await shot('2-go');
await page.waitForTimeout(1600);
await shot('2-steer-lesson');
await page.evaluate('window.kdUi.watch(true)');
for (const s of [8, 14]) {
  await page.evaluate((s) => window.kdUi.skip(s), s);
  await page.waitForTimeout(700);
  await shot(`3-after-${s}`);
}
// A chain in the middle of a run, with values set by hand so the picture is always the same.
await page.evaluate(() => {
  const s = window.kdUi.race().player.sim.score;
  Object.assign(s, { pot: 12400, mult: 7, clock: 2.2, meter: 0.68, last: { name: 'Backflip + Snack Reach', points: 900, repeat: 1 } });
  window.kdUi.race().player.sim.events.push('trick');
  window.kdUi.hud.events(window.kdUi.race().player.sim);
  window.kdUi.ui.callouts.clear();
});
await page.waitForTimeout(150);
await shot('4-chain');
for (const n of [1, 2, 3, 4, 5, 6]) {
  await page.evaluate('window.kdUi.ui.callouts.clear()');
  await key(`Digit${n}`);
  await page.waitForTimeout(260);
  await shot(`5-callout-${n}`);
}
// Stop the tear halfway, since a screenshot alone would miss it.
await page.evaluate(() => {
  const c = window.kdUi.ui.callouts;
  c.clear();
  c.push({ lead: 'There goes 86,800', word: 'Wipeout', rank: 3, bad: true, seconds: 0.3 });
  c.step(0.4);
  document.getAnimations().forEach((a) => (a.pause(), (a.currentTime = 130)));
});
await shot('6-tear');
await page.evaluate(() => {
  document.getAnimations().forEach((a) => a.play());
  Object.assign(window.kdUi.race().player.sim.score, { meter: 1, lit: 14 });
});
await page.waitForTimeout(400);
await shot('7-lit');
// The level only needs a number, so show it without waiting for a rail.
await page.evaluate(() => {
  const u = window.kdUi.ui;
  const set = u.balance;
  u.balance = () => set(0.45);
});
await page.waitForTimeout(200);
await shot('8-balance');
// Frame rate depends on what else the machine is doing, so count the browser's own work instead.
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const work = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
const count = () => page.evaluate('window.kdUi.frames()');
const [w0, f0] = [await work(), await count()];
await page.waitForTimeout(4000);
const [w1, f1] = [await work(), await count()];
const per = (name) => (((w1[name] - w0[name]) * 1000) / (f1 - f0)).toFixed(3);
console.log(`ms per frame over ${f1 - f0} frames: interface script ${(await page.evaluate('window.kdUi.cost()')).toFixed(3)}, style ${per('RecalcStyleDuration')}, layout ${per('LayoutDuration')}`);
await key('Escape');
await page.waitForTimeout(200);
await shot('9-pause');
const t0 = await page.evaluate('window.kdUi.race().time');
await page.waitForTimeout(300);
if ((await page.evaluate('window.kdUi.race().time')) !== t0) errors.push('CHECK FAILED: the race runs on while paused');
await key('Escape');
console.log('fonts', await page.evaluate(() => [...document.fonts].map((f) => `${f.family} ${f.status}`).join(', ')));
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
