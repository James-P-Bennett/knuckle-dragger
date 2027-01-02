// Headless check of the course choice and of Big Mountain on the game page: the gate, the address,
// a whole race, a fall into the crevasse, and a fight that slides over an edge.
// Usage: on-amd node tools/courses-shot.mjs [url] [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5201/';
const out = process.argv[3] ?? 'shots/courses';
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
const course = () => page.evaluate(() => window.kd.course().name);
const open = async (query) => {
  await page.goto(new URL(query, url).href);
  await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
  await page.waitForTimeout(2500);
};

await open('');
must((await course()) === 'First Chair', 'First Chair comes first');
await shot('0-first-gate');
// The page cannot answer while it builds, so let the page itself note when the words went up and down.
await page.evaluate(() => {
  window.loads = [];
  const e = document.querySelector('.kd-load');
  new MutationObserver(() => window.loads.push(e.hidden ? 'done' : e.querySelector('h1').textContent)).observe(e, { attributes: true, attributeFilter: ['hidden'] });
});
for (const want of ['Big Mountain', 'First Chair', 'Big Mountain']) {
  const t = Date.now();
  await page.keyboard.press('KeyQ');
  await page.waitForFunction((n) => window.kd.course().name === n, want);
  await page.waitForFunction("document.querySelector('.kd-load').hidden");
  console.log('switch to', want, Date.now() - t, 'ms');
}
const loads = (await page.evaluate('window.loads')).join(', ');
must(loads === 'Big Mountain, done, First Chair, done, Big Mountain, done', `the page says what it is building, got: ${loads}`);
await page.waitForTimeout(2500);
await shot('1-mountain-gate');
await page.evaluate(() => (document.querySelector('.kd-load').hidden = false));
await shot('1-loading');
await page.evaluate(() => (document.querySelector('.kd-load').hidden = true));

await open('?course=big-mountain');
must((await course()) === 'Big Mountain', 'the address picks the course');
await page.keyboard.press('Enter');
await page.evaluate('window.kd.auto(true)');
await page.waitForFunction("window.kd.race().phase === 'running'", null, { timeout: 30000 });
const frames = await page.evaluate('window.kd.frames()');
await page.waitForTimeout(3000);
console.log('fps with the field close', ((await page.evaluate('window.kd.frames()')) - frames) / 3);
// Air Mail's crevasse and 20 m cliff, wherever the section sits on the course.
const { pit, cliff } = await page.evaluate(() => {
  const course = window.kd.course();
  return { pit: course.gaps.find((g) => g.depth === 38).path[0].z, cliff: course.cliffs.find((c) => c.drop === 20).edge[0].z };
});
for (const z of [pit - 710, pit - 270, pit - 240, pit - 20, cliff - 28, cliff + 22]) {
  await page.evaluate((z) => { for (let i = 0; i < 12000 && window.kd.rider().pos.z < z; i++) window.kd.skip(1 / 120); }, z);
  await page.waitForTimeout(350);
  await shot(`2-race-${String(z).padStart(4, '0')}`);
}
for (let i = 0; i < 150 && !(await page.evaluate('window.kd.race().player.finishTime')); i++) await page.evaluate('window.kd.skip(1)');
await page.waitForTimeout(300);
if (await page.evaluate("document.getElementById('results').hidden")) await page.keyboard.press('Enter');
await page.waitForTimeout(500);
await shot('3-results');
console.log(await page.evaluate(() => window.kd.race().results().map((r) => `${r.place} ${r.member.id} ${r.time?.toFixed(1)} ${r.crashes}`).join('\n')));
must(await page.evaluate(() => window.kd.race().results().every((r) => r.time !== null)), 'everyone gets down');

// In the next race the player rolls into the crevasse.
await page.keyboard.press('Enter');
await page.waitForFunction("window.kd.race().phase === 'running'", null, { timeout: 30000 });
await page.evaluate((z) => {
  window.kd.auto(false);
  const at = window.kd.place(z);
  Object.assign(window.kd.rider(), { grounded: true, rail: null, crashed: 0 });
  window.kd.rider().pos = { ...at, x: at.x + 34 };
  window.kd.rider().vel = { x: 0, y: 0, z: 11 };
  window.kd.skip(0.05);
}, pit - 16);
await page.waitForFunction('window.kd.rider().pit', null, { timeout: 15000 });
await page.waitForTimeout(400);
await shot('4-fall');
await page.waitForFunction('!window.kd.rider().pit', null, { timeout: 15000 });
await page.waitForTimeout(500);
await shot('5-put-back');
must(await page.evaluate((z) => window.kd.race().phase === 'running' && window.kd.rider().pos.z > z, pit + 20), 'a fall puts the player back past the crevasse, still racing');

// A locked pair, over the crevasse and then off the big cliff.
await page.keyboard.press('KeyF');
await page.waitForTimeout(300);
for (const [name, z, lane, wait] of [['6-pair-crevasse', pit - 28, 34, 1.45], ['7-pair-cliff', cliff - 16, -27, 1.1]]) {
  await page.evaluate(({ z, lane }) => {
    const kd = window.kd;
    const pair = [kd.rider(), kd.rival()];
    pair.forEach((r, i) => {
      const c = kd.place(z);
      Object.assign(r, { grounded: true, rail: null, crashed: 0, pit: null, yaw: 0 });
      r.pos = { ...c, x: c.x + lane - i * 1.15 };
      r.vel = { x: 0, y: 0, z: 17 };
    });
    Object.assign(kd.fight(), { phase: 'ready', t: 0, side: 1, rest: 0 });
    kd.skip(1 / 60);
  }, { z, lane });
  await page.waitForTimeout(200);
  await shot(`${name}-a`);
  await page.waitForFunction("window.kd.fight().phase === 'apart'", null, { timeout: 15000 });
  await page.waitForTimeout(wait * 300);
  await shot(`${name}-b`);
  await page.waitForTimeout(700);
  await shot(`${name}-c`);
  console.log(name, await page.evaluate(() => [window.kd.rider(), window.kd.rival()].map((r) => `z ${r.pos.z.toFixed(0)} y ${r.pos.y.toFixed(0)} pit ${!!r.pit} grounded ${r.grounded}`).join(', ')));
}
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
