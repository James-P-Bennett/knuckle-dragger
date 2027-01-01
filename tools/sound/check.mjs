// Headless check of the sound page. Loads it in a real browser, fails on any page error,
// renders the scripted rides through the real mixer and measures them.
// Usage: on-amd node tools/sound/check.mjs <baseUrl> <outDir> [script name prefix]
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { bands, loudness, peak, wav } from './dsp.mjs';

const base = process.argv[2] ?? 'http://localhost:5205/';
const out = process.argv[3] ?? 'shots/sound';
const prefix = process.argv[4] ?? '';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'],
});
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(new URL('sound.html', base).href);
await page.waitForFunction('window.kdSound && window.kdSound.frames() > 5', null, { timeout: 30000 });
await page.evaluate(() => window.kdSound.ready);
const before = await page.evaluate(() => window.kdSound.audio.ctx.state);
const failed = await page.evaluate(() => window.kdSound.audio.bank.failed);
if (failed.length) errors.push(`did not load: ${failed}`);

// The live page: sound must be asleep, then wake on a real key press.
await page.keyboard.down('KeyW');
await page.waitForTimeout(2500);
const after = await page.evaluate(() => ({ state: window.kdSound.audio.ctx.state, ride: window.kdSound.state(), voices: window.kdSound.audio.mixer.count }));
console.log('before key:', before, ' after key:', after.state, ' voices:', after.voices, ' speed:', after.ride.speed.toFixed(1));
if (before !== 'suspended' || after.state !== 'running' || after.voices < 2) errors.push('sound did not wake on the first key press');
await page.screenshot({ path: `${out}/page.png`, fullPage: true });
await page.keyboard.up('KeyW');
await page.evaluate(() => window.kdSound.mode('off'));

const names = await page.evaluate(() => window.kdSound.scripts());
console.log('script'.padEnd(22), 'LUFS   peak   bands 0 60 120 250 500 1k 2k 4k 8k 16k');
for (const name of names.filter((n) => n.startsWith(prefix))) {
  // Hand the samples over as base64, a plain array would be slow.
  const sides = await page.evaluate(async (n) => {
    const chans = await window.kdSound.render(n);
    return chans.map((c) => {
      const b = new Uint8Array(c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength));
      let s = '';
      for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
      return btoa(s);
    });
  }, name);
  const ch = sides.map((s) => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); });
  if (ch.some((c) => c.some((v) => !Number.isFinite(v)))) errors.push(`${name} has bad samples`);
  const tail = ch.map((c) => c.subarray(48000)); // skip the fade in
  const loud = 10 * Math.log10(tail.reduce((a, c) => a + Math.pow(10, loudness(c) / 10), 0));
  const pk = Math.max(...ch.map(peak));
  if (pk > 0.99) errors.push(`${name} clips`);
  console.log(name.padEnd(22), loud.toFixed(1).padStart(5), (20 * Math.log10(pk)).toFixed(1).padStart(6), ' ', bands(tail[0]).join(' '));
  writeFileSync(`${out}/${name}.wav`, wav(ch));
  if (name === 'tour') {
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', `${out}/tour.wav`, '-lavfi', 'showspectrumpic=s=1500x700:legend=1:scale=log:fscale=log:drange=90', `${out}/tour.png`]);
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', `${out}/tour.wav`, '-b:a', '192k', `${out}/tour.mp3`]);
  }
}
await browser.close();
if (errors.length) { console.error('PAGE ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('no page errors');
