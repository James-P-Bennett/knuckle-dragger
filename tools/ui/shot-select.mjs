// Headless check of the rider select: every rider's poster, and that no text leaves its box.
// Usage: on-amd node tools/ui/shot-select.mjs [url] [outDir] [width] [height]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5206/ui.html';
const out = process.argv[3] ?? 'shots/ui-select';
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
await page.goto(url);
await page.waitForFunction('document.querySelector(".kd-select:not([hidden])")', null, { timeout: 60000 });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(2500);

/** Names every piece of text that sticks out of the box it belongs to. */
const spills = () =>
  page.evaluate(() => {
    const bad = [];
    const check = (inner, outer, slack = 1) => {
      for (const e of document.querySelectorAll(inner)) {
        const box = e.closest(outer);
        const r = document.createRange();
        r.selectNodeContents(e);
        const [a, b] = [r.getBoundingClientRect(), box.getBoundingClientRect()];
        if (a.width && (a.left < b.left - slack || a.right > b.right + slack || a.top < b.top - slack || a.bottom > b.bottom + slack)) bad.push(`${inner} "${e.textContent}" leaves ${outer}`);
      }
    };
    check('.kd-select .words span', '.facts', 3);
    check('.kd-select h2', '.inside');
    check('.kd-select .balloon p', '.balloon');
    check('.kd-select .note b, .kd-select .note .hand', '.note');
    check('.kd-select .ticket span', '.ticket');
    check('.kd-select .foot', '.stage');
    const ride = document.querySelector('.kd-select .ride').getBoundingClientRect();
    const balloon = document.querySelector('.kd-select .balloon').getBoundingClientRect();
    if (ride.bottom > balloon.top) bad.push(`the ride line runs ${Math.round(ride.bottom - balloon.top)} px into the balloon`);
    return bad;
  });
for (let i = 0; i < 9; i++) {
  await page.waitForTimeout(700);
  const who = await page.evaluate(() => document.querySelector('.kd-select h2').textContent);
  for (const s of await spills()) errors.push(`CHECK FAILED, ${who}: ${s}`);
  await page.screenshot({ path: `${out}/${i}-${who.split(' ')[0].toLowerCase()}.png` });
  await page.keyboard.press('KeyD');
}
// The mouse does what the keys do.
const says = (q) => page.evaluate((q) => document.querySelector(q).textContent, q);
const expect = async (what, q, want) => (await says(q)) !== want && errors.push(`CHECK FAILED, ${what}: "${await says(q)}" instead of "${want}"`);
await page.locator('.kd-select .ticket').nth(3).click();
await expect('click on a ticket', '.kd-select h2', 'Bex Quinn');
const rivals = page.locator('.kd-select .note').nth(2);
for (const want of ['Hard', 'Brutal', 'Easy', 'Medium']) {
  await rivals.click();
  await expect('click on rivals', '.kd-select .note:nth-child(3) b', want);
}
await page.locator('.kd-select .note').nth(1).click();
await expect('click on event', '.kd-select .note:nth-child(2) b', 'Tricks');
await page.keyboard.press('KeyE');
// Nothing past the last one, and the note shakes to say so.
for (let i = 0; i < 3; i++) await page.keyboard.press('KeyW');
if (!(await page.evaluate(() => document.querySelectorAll('.note')[2].getAnimations().length))) errors.push('CHECK FAILED: no shake at the last choice');
await expect('W on the hardest', '.kd-select .note:nth-child(3) b', 'Brutal');
await page.waitForTimeout(400);
for (const s of await spills()) errors.push(`CHECK FAILED: ${s}`);
await page.keyboard.press('KeyS');
await page.keyboard.press('KeyS');
await page.keyboard.press('KeyE');
await page.keyboard.press('KeyW');
await page.keyboard.press('KeyQ');
await page.waitForTimeout(3000);
for (const s of await spills()) errors.push(`CHECK FAILED: ${s}`);
await page.screenshot({ path: `${out}/other-choices.png` });
await page.locator('.kd-select .enter').click();
await page.waitForTimeout(600);
if (await page.evaluate(() => !document.querySelector('.kd-select').hidden)) errors.push('CHECK FAILED: the select stays up after Enter');
await page.screenshot({ path: `${out}/after-enter.png` });
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
