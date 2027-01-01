// Headless check of a whole race on the game page: the gate, the countdown, the ride down, the
// finish, the results, a second race, and the sparring rival.
// Usage: node tools/game-shot.mjs <url> [outDir]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5201/';
const out = process.argv[3] ?? 'shots/game';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const shot = (name) => page.screenshot({ path: `${out}/${name}.png` });
const state = () =>
  page.evaluate(() => {
    const r = window.kd.race();
    const me = r?.player;
    return { stage: window.kd.stage(), phase: r?.phase, time: r && +r.time.toFixed(1), place: me?.place, finish: me?.finishTime && +me.finishTime.toFixed(1), z: Math.round(window.kd.rider().pos.z), rival: !!window.kd.rival(), results: !document.getElementById('results').hidden };
  });
const fps = async () => {
  const a = await page.evaluate('window.kd.frames()');
  await page.waitForTimeout(2000);
  return ((await page.evaluate('window.kd.frames()')) - a) / 2;
};
const must = (ok, what) => ok || errors.push(`CHECK FAILED: ${what}`);

await page.goto(url);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 30000 });
await page.waitForTimeout(800);
await shot('0-gate');
await page.keyboard.press('KeyD');
await page.keyboard.press('KeyA');
await page.keyboard.press('Enter');
await page.waitForTimeout(1400);
await shot('1-count');
await page.evaluate('window.kd.auto(true)');
await page.waitForTimeout(2600);
await shot('2-off');
console.log('fps with the field close', await fps());
for (const s of [8, 20, 25, 30]) {
  await page.evaluate((s) => window.kd.skip(s), s);
  await page.waitForTimeout(900);
  console.log(JSON.stringify(await state()));
  await shot(`3-after-${s}`);
}
// Back to the checkpoint in the middle of a race.
const before = await state();
await page.keyboard.press('KeyR');
await page.waitForTimeout(200);
const after = await state();
console.log('checkpoint', before.z, 'to', after.z, 'race time', after.time);
must(after.z < before.z && after.phase === 'running', 'R goes back without ending the race');
for (let i = 0; i < 120 && !(await state()).finish; i++) await page.evaluate('window.kd.skip(1)');
await page.waitForTimeout(700);
await shot('4-finish');
console.log('finish', JSON.stringify(await state()));
if (!(await state()).results) {
  const t = Date.now();
  await page.keyboard.press('Enter');
  await page.waitForFunction("!document.getElementById('results').hidden");
  console.log('skip to results took ms', Date.now() - t);
}
await page.waitForTimeout(600);
await shot('5-results');
must((await state()).results, 'results are shown');
console.log(await page.evaluate(() => window.kd.race().results().map((r) => `${r.place} ${r.member.id} ${r.time?.toFixed(1)} ${r.score} ${r.crashes}`).join('\n')));
await page.keyboard.press('Enter');
// Wait for the gate, not the clock: a busy machine drops frames and the countdown runs late.
await page.waitForFunction("window.kd.race().phase === 'running'", null, { timeout: 20000 });
const again = await state();
console.log('again', JSON.stringify(again));
must(again.phase === 'running' && again.time < 3 && !again.results, 'Enter starts a new race');
// Ride this one well, so the player is down before the last of the field.
for (let i = 0; i < 200 && !(await state()).finish; i++) await page.evaluate('window.kd.skip(1)');
await page.waitForTimeout(500);
console.log('clean run', JSON.stringify(await state()));
await shot('5b-finish-early');
if (!(await state()).results) {
  const t = Date.now();
  await page.keyboard.press('Enter');
  await page.waitForFunction("!document.getElementById('results').hidden");
  console.log('skip to results took ms', Date.now() - t);
}
await page.keyboard.press('KeyT');
await page.waitForTimeout(300);
must((await state()).stage === 'gate', 'T goes from the results to the gate');
await page.keyboard.press('KeyS');
await page.keyboard.press('KeyS');
await page.keyboard.press('Enter');
await page.waitForTimeout(4500);
await page.keyboard.press('KeyF');
await page.waitForTimeout(1200);
await shot('6-spar');
const spar = await state();
must(spar.stage === 'free' && spar.rival && !spar.phase, 'F leaves the race and brings the rival');
await page.keyboard.press('KeyT');
await page.waitForTimeout(300);
must((await state()).rival, 'T keeps the rival in a free ride');
await page.keyboard.press('Enter');
await page.waitForTimeout(600);
const gate = await state();
await page.keyboard.press('KeyE');
await page.waitForTimeout(300);
await shot('8-trick-gate');
await page.keyboard.press('Enter');
await page.evaluate('window.kd.skip(60)');
const points = () => page.evaluate('window.kd.rider().score.total');
const safe = await points();
await page.evaluate('window.kd.rider().score.total += 5000');
await page.waitForTimeout(900);
await shot('9-tricks');
await page.keyboard.press('KeyR');
await page.waitForTimeout(100);
console.log('trick event points', safe, 'after going back', await points());
must((await points()) <= safe, 'going back gives up the points since the checkpoint');
for (let i = 0; i < 200 && !(await state()).finish; i++) await page.evaluate('window.kd.skip(1)');
if (!(await state()).results) await page.keyboard.press('Enter');
await page.waitForTimeout(400);
await shot('9b-trick-results');
const scores = await page.evaluate(() => window.kd.race().results().map((r) => r.score));
console.log('trick event scores', scores.join(' '));
must(scores.every((s, i) => i === 0 || s <= scores[i - 1]), 'a trick event ranks by score');
must(gate.stage === 'gate' && !gate.rival, 'Enter goes from sparring to the gate');
await shot('7-gate');
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
