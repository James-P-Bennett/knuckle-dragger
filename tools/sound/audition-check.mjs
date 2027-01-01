// Opens the audition page in a real browser, plays it, and measures every version.
// Usage: on-amd node tools/sound/audition-check.mjs <baseUrl> <outDir>
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { bands, wav } from './dsp.mjs';

const base = process.argv[2] ?? 'http://localhost:5205/', out = process.argv[3] ?? 'shots/audition';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable', headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(new URL('audition.html', base).href);
await page.waitForFunction('window.kdAudition');
await page.evaluate(() => window.kdAudition.done);
for (const id of await page.evaluate(() => window.kdAudition.tests)) {
  for (const v of ['old', 'a', 'b', 'c']) {
    const r = await page.evaluate(([i, k]) => {
      const m = window.kdAudition.ready.get(i)[k];
      const code = (b) => [0, 1].map((c) => { const u = new Uint8Array(b.getChannelData(c).buffer); let s = ''; for (let j = 0; j < u.length; j += 32768) s += String.fromCharCode(...u.subarray(j, j + 32768)); return btoa(s); });
      return { loud: m.loud, peak: m.peak, ride: code(m.ride), alone: code(m.alone) };
    }, [id, v]);
    const un = (c) => c.map((s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); });
    const ride = un(r.ride), alone = un(r.alone);
    writeFileSync(`${out}/${id}-${v}.wav`, wav(ride));
    writeFileSync(`${out}/${id}-${v}-alone.wav`, wav(alone));
    console.log(`${id}-${v}`.padEnd(11), `loudest ${r.loud.toFixed(1)}`, `peak ${(20 * Math.log10(r.peak)).toFixed(1)}`, bands(alone[0]).join(' '));
    if (ride.some((c) => c.some((x) => !Number.isFinite(x)))) errors.push(`${id}-${v} has bad samples`);
    if (r.peak > 0.98) errors.push(`${id}-${v} clips`);
  }
}
// Use it the way a person would: play, switch while playing, pick, reject, and reload.
const first = page.locator('section').first();
await first.getByRole('button', { name: 'Play ride' }).click();
await page.waitForTimeout(700);
await first.getByRole('button', { name: 'B', exact: true }).click();
await page.waitForTimeout(500);
const now = await page.evaluate(() => window.kdAudition.now());
if (now?.id !== 'carve' || now.v !== 'b') errors.push(`switching while playing failed: ${JSON.stringify(now)}`);
await first.getByRole('button', { name: 'Pick B' }).click();
await page.locator('section').nth(1).getByRole('button', { name: 'Reject all' }).click();
await page.screenshot({ path: `${out}/page.png`, fullPage: true });
await page.reload();
await page.evaluate(() => window.kdAudition.done);
const text = await page.locator('#answers').textContent();
if (!/packed snow: B/.test(text) || !/landing on snow: reject all/.test(text)) errors.push(`answers were not kept: ${text}`);
await browser.close();
if (errors.length) { console.error('ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('no page errors, switching and answers work');
