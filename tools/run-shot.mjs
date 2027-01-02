// Headless check of a whole Big Mountain race in real time on the game page, with nothing skipped:
// the callouts, the pause sheet in the middle of the race, and the way to the results.
// Usage: on-amd node tools/run-shot.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5201/?course=big-mountain';
const out = process.argv[3] ?? 'shots/run';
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
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const must = (ok, what) => ok || errors.push(`CHECK FAILED: ${what}`);
const get = (code) => page.evaluate(code);
const key = (k) => page.keyboard.press(k);
const where = () => get('({ ...window.kd.rider().pos, time: window.kd.race().time })');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

await page.goto(url);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
await page.waitForTimeout(2000);
await key('KeyM');
must((await page.textContent('#msg')) === 'Sound off', 'the gate still answers the sound key');
await key('KeyM');
await key('Enter');
await get('window.kd.auto(true)');

// Every callout that goes up, and everything the old line says, from here to the results.
await page.evaluate(() => {
  window.seen = [];
  const note = (who, text) => text && window.seen.push(`${window.kd.race().time.toFixed(0)} s ${who}: ${text}`);
  new MutationObserver((all) => {
    for (const m of all) for (const n of m.addedNodes) note('callout', [...(n.querySelector?.('.left')?.querySelectorAll('small, b') ?? [])].map((e) => e.textContent).join(' / '));
  }).observe(document.querySelector('.kd-calls'), { childList: true });
  new MutationObserver(() => note('line', document.getElementById('msg').textContent)).observe(document.getElementById('msg'), { childList: true });
});

await page.waitForTimeout(700);
await key('Escape');
const phase = await get('window.kd.race().phase');
await page.waitForTimeout(5000);
must(phase === 'countdown' && (await get('window.kd.race().phase')) === 'countdown', 'the countdown waits for a pause');
await key('Escape');
await page.waitForFunction("window.kd.race().phase === 'running'", null, { timeout: 30000 });
const f0 = await get('window.kd.frames()');
const t0 = Date.now();

await page.waitForTimeout(15000);
await key('Escape');
await page.waitForTimeout(100);
const held = await where();
for (const k of ['KeyT', 'KeyF', 'KeyR', 'Enter', 'KeyV', 'KeyV']) await key(k);
await page.waitForTimeout(1500);
await shot('0-pause');
must(same(held, await where()), 'nothing moves while the sheet is up');
must((await get('window.kd.stage()')) === 'race', 'game keys do nothing while the sheet is up');
await key('KeyH');
await page.waitForTimeout(300);
must(!same(held, await where()), 'teaching the keys again closes the sheet and rides on');

for (let i = 1; !(await get('window.kd.race().player.finishTime')) && i < 60; i++) {
  await page.waitForTimeout(8000);
  await shot(`1-race-${String(i).padStart(2, '0')}`);
}
console.log('fps', (((await get('window.kd.frames()')) - f0) * 1000) / (Date.now() - t0));
await page.waitForTimeout(500);
await shot('2-finish');
await page.waitForFunction("!document.getElementById('results').hidden", null, { timeout: 120000 }).catch(() => must(false, 'the results come up by themselves'));
await page.waitForTimeout(300);
await shot('3-results');
console.log((await get('window.seen')).join('\n'));
console.log(await page.evaluate(() => window.kd.race().results().map((r) => `${r.place} ${r.member.id} ${r.time?.toFixed(1)} ${r.crashes}`).join('\n')));
must(await page.evaluate(() => window.kd.race().results().every((r) => r.time !== null)), 'everyone gets down');
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
