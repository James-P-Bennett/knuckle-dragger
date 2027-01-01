// Headless check of the sound page. Loads it in a real browser, fails on any page error,
// renders the scripted rides through the real mixer and measures them.
// Usage: on-amd node tools/sound/check.mjs <baseUrl> <outDir> [script name prefix]
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { bands, hitLoudness, loudness, peak, wav } from './dsp.mjs';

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
// Press every event button once, then let the real simulation ride for a while with sound on.
const pressed = await page.evaluate(() => {
  const all = [...document.querySelectorAll('#groups button')];
  for (const b of all) b.click();
  return all.length;
});
await page.evaluate(() => window.kdSound.mode('auto'));
const f0 = await page.evaluate(() => window.kdSound.frames());
await page.waitForTimeout(8000);
const ran = await page.evaluate(() => ({ f: window.kdSound.frames(), voices: window.kdSound.audio.mixer.count }));
console.log('buttons pressed:', pressed, ' frames a second:', ((ran.f - f0) / 8).toFixed(0), ' voices while riding:', ran.voices);
if (ran.voices > 40) errors.push('sounds are piling up');
await page.evaluate(() => window.kdSound.mode('off'));

// One line at a time: an equal line waits, a more urgent one cuts in, and each ended callback runs.
const voice = await page.evaluate(async () => {
  const m = window.kdSound.audio.mixer;
  const clip = new AudioBuffer({ length: 48000 * 3, sampleRate: 48000 });
  let ended = 0;
  const a = m.playVoice(clip, { priority: 1 });
  a.ended = () => { ended++; };
  const b = m.playVoice(clip, { priority: 1 });
  const c = m.playVoice(clip, { priority: 2 });
  c.ended = () => { ended++; };
  const cut = !a.playing && ended === 1;
  c.stop();
  const d = m.playVoice(clip);
  d?.stop();
  return { refused: b === null, cut, both: ended === 2, free: d !== null };
});
console.log('voice priority:', JSON.stringify(voice));
if (!Object.values(voice).every(Boolean)) errors.push('voice priority is wrong');

const names = await page.evaluate(() => window.kdSound.scripts());
console.log('script'.padEnd(22), 'LUFS   peak   bands 0 60 120 250 500 1k 2k 4k 8k 16k');
for (const name of names.filter((n) => n.startsWith(prefix))) {
  // Hand the samples over as base64, a plain array would be slow.
  const t0 = Date.now();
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
  const hit = /^(event|land|bleep)/.test(name);
  const tail = hit ? ch : ch.map((c) => c.subarray(48000)); // skip the fade in of a steady sound
  const sum = (f) => 10 * Math.log10(tail.reduce((a, c) => a + Math.pow(10, f(c) / 10), 0));
  const loud = sum(hit ? hitLoudness : loudness);
  if (loud < -45) errors.push(`${name} is nearly silent`);
  const pk = Math.max(...ch.map(peak));
  if (pk > 0.99) errors.push(`${name} clips`);
  console.log(name.padEnd(22), loud.toFixed(1).padStart(5), (20 * Math.log10(pk)).toFixed(1).padStart(6), ' ', bands(tail[0]).join(' '), name === 'pack' || name === 'race' ? ` rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s` : '');
  writeFileSync(`${out}/${name}.wav`, wav(ch));
  if (name === 'tour' || name === 'race') {
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', `${out}/${name}.wav`, '-lavfi', 'showspectrumpic=s=1500x700:legend=1:scale=log:fscale=log:drange=90', `${out}/${name}.png`]);
    spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', `${out}/${name}.wav`, '-b:a', '192k', `${out}/${name}.mp3`]);
  }
}
await browser.close();
if (errors.length) { console.error('PAGE ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('no page errors');
