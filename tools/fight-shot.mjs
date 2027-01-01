// Headless check of the fight: bring the rival in, get a grip, throw and take blows, and take
// screenshots of each. Usage: node tools/fight-shot.mjs <url> [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5201/';
const out = process.argv[3] ?? 'shots/fight';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 30000 });
const fight = () => page.evaluate(() => ({ ...window.kd.fight(), events: undefined, crashed: [window.kd.rider().crashed > 0, window.kd.rival().crashed > 0] }));
const KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' };
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });

await page.keyboard.press('KeyF');
await page.keyboard.down('KeyW');
await page.waitForTimeout(3000);
await shot('0-beside');
// Steer into him until someone has a grip.
for (let i = 0; i < 200 && (await fight()).phase === 'apart'; i++) {
  const key = await page.evaluate(() => {
    const a = window.kd.rider();
    return window.kd.rival().pos.x < a.pos.x ? 'KeyD' : 'KeyA';
  });
  await page.keyboard.press(key, { delay: 90 });
}
await page.keyboard.up('KeyW');
await page.waitForTimeout(350);
await shot('1-grab');
const want = ['up', 'left', 'down', 'right'];
const seen = {};
let n = 0;
let answer = 0;
for (let i = 0; i < 700; i++) {
  const f = await fight();
  if (f.phase === 'apart') break;
  if (f.phase === 'ready' && f.attacker === 0 && f.t > 0.3) await page.keyboard.press(KEYS[want[n++ % 4]]);
  if (f.phase === 'windup' && f.t > f.windup * 0.5) {
    const name = `${f.attacker === 0 ? 'mine' : 'his'}-${f.dir}`;
    if (!seen[name]) {
      seen[name] = true;
      await shot(`2-windup-${name}`);
    }
    // Block two out of three.
    if (f.attacker === 1 && answer !== f.windup + f.hits[0] + f.hits[1] && Math.random() < 0.66) await page.keyboard.press(KEYS[f.dir]);
  }
  for (const p of ['hit', 'block']) {
    if (f.phase === p && !seen[p] && f.t > 0.05) {
      seen[p] = true;
      await shot(`3-${p}`);
    }
  }
  await page.waitForTimeout(25);
}
console.log('ended', JSON.stringify(await fight()), 'saw', Object.keys(seen).join(' '));
await page.waitForTimeout(450);
await shot('4-down');
await page.waitForTimeout(1500);
await shot('5-after');
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
console.log('no page errors');
