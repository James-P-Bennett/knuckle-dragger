// Checks that the game itself loads only approved sounds and runs clean while everything fires.
// Usage: on-amd node tools/sound/mute-check.mjs <baseUrl>
import { chromium } from 'playwright-core';
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable', headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu', '--mute-audio'],
});
const page = await browser.newPage();
const errors = [];
const files = new Set();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('request', (r) => r.url().includes('/assets/sfx/') && !r.url().includes('import') && files.add(r.url().split('/').pop().split('?')[0]));
await page.goto(process.argv[2] ?? 'http://localhost:5205/');
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 30000 });
await page.keyboard.down('KeyW');
await page.waitForTimeout(5000);
await page.keyboard.down('Space');
await page.waitForTimeout(600);
await page.keyboard.up('Space');
await page.waitForTimeout(6000);
await browser.close();
const names = [...files].filter((f) => f.endsWith('.ogg'));
console.log('sound files the game fetched:', names.sort().join(' '));
const bad = names.filter((n) => !/^(ui-|unlock|spin|super|bleep)/.test(n));
if (bad.length || !names.length) errors.push(`wrong set of sounds: ${bad}`);
if (errors.length) { console.error('ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('no page errors');
