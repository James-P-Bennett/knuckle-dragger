// Headless check of the items in a free ride against the sparring rival, and of a punch off the
// cornice. Usage: on-amd node tools/items-shot.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5201/';
const out = process.argv[3] ?? 'shots/items';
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
const close = (name) => page.screenshot({ path: `${out}/${name}.png`, clip: { x: 500, y: 300, width: 600, height: 500 } });
const must = (ok, what) => ok || errors.push(`CHECK FAILED: ${what}`);

/** Put both riders here: lanes off the center line, the rival ahead by this much. */
const place = (z, lane, ahead, side, speed = 20) =>
  page.evaluate(({ z, lane, ahead, side, speed }) => {
    const kd = window.kd;
    [kd.rider(), kd.rival()].forEach((r, i) => {
      const c = kd.place(z + (i ? ahead : 0));
      const x = c.x + lane + (i ? side : 0);
      Object.assign(r, { grounded: true, rail: null, crashed: 0, pit: null, yaw: 0, ghost: 0.5, wax: 0, airbag: 0, snowed: 0 });
      r.pos = { ...c, x };
      r.vel = { x: 0, y: 0, z: speed };
    });
    Object.assign(kd.fight(), { phase: 'apart', rest: 9 });
    kd.skip(0.05);
  }, { z, lane, ahead, side, speed });

await page.goto(new URL('?course=big-mountain', url).href);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.keyboard.press('KeyF');
await page.keyboard.press('KeyC');
await page.addStyleTag({ content: '.kd-help, .kd-arm { display: none !important; }' });
await page.waitForTimeout(500);

for (const kind of ['wax', 'snowball', 'airbag', 'rope']) {
  await place(60, 0, 40, 6, 12);
  await page.evaluate((k) => window.kd.hold(k), kind);
  await page.waitForTimeout(500);
  await close(`0-hold-${kind}`);
}
await page.evaluate('window.kd.hold(null)');

await place(60, 0, 40, 6);
await page.evaluate("window.kd.use('wax')");
await page.waitForTimeout(450);
await close('1-wax');
await place(60, 0, 40, 6);
await page.evaluate("window.kd.use('airbag')");
await page.waitForTimeout(500);
await close('2-airbag');

await place(60, 0, 22, 3);
await page.evaluate("window.kd.use('snowball')");
await page.waitForTimeout(250);
await shot('3-snowball');
await page.waitForFunction('window.kd.rival().snowed > 0', null, { timeout: 5000 }).catch(() => must(false, 'the snowball hits'));
await shot('4-splat');

await place(60, 0, 25, 4);
await page.evaluate("window.kd.use('rope')");
await page.waitForTimeout(250);
await shot('5-rope-out');
await page.waitForTimeout(450);
await shot('6-rope-pull');
await page.waitForFunction("window.kd.fight().phase !== 'apart'", null, { timeout: 5000 }).catch(() => must(false, 'the rope ends in a grab'));
await page.waitForTimeout(200);
await shot('7-rope-grab');

// The last blow lands just before the 12 m lip.
const lip = await page.evaluate(() => window.kd.course().cliffs.find((c) => c.drop === 12).edge[0].z);
await place(lip - 22, -40, 0, -1.15, 17);
await page.evaluate(() => Object.assign(window.kd.fight(), { phase: 'windup', t: 0, windup: 0.72, attacker: 0, dir: 'up', guess: 'down', hits: [2, 0], side: 1, rest: 0 }));
for (let i = 0; i < 14; i++) {
  await shot(`8-cornice-${String(i).padStart(2, '0')}`);
  await page.waitForTimeout(120);
}
must(await page.evaluate((z) => window.kd.rival().pos.z > z, lip), 'the loser goes over the lip');
await page.waitForTimeout(1500);
await shot('9-after');
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
