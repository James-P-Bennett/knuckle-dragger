// Takes the small rider portraits used on screen, straight from the cast viewer.
// Run it again whenever a rider's head changes, so the portraits match the models.
// Usage: on-amd node tools/ui/faces.mjs [url of cast.html]
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] ?? 'http://localhost:5206/cast.html';
const out = 'src/ui/faces';
const SIZE = 480;
const SHIP = 144; // pixels across, enough for the largest face on a 4K screen
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'kd-faces-'));
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(url);
await page.waitForFunction('window.kdCast && window.kdCast.frames() > 5', null, { timeout: 60000 });
const ids = await page.evaluate(() => {
  window.kdCast.hud(false);
  window.kdCast.view('face');
  window.kdCast.turn(0.35);
  return window.kdCast.riders.map((r, i) => i);
});
// A paper color behind each rider, so two similar heads still read apart at a glance.
const BACK = { moss: 0x9fe0cf, serenity: 0xc9b6f2, vadim: 0xffd9b0, bex: 0xbdeeff, duke: 0xffc4cf, mabel: 0xd5efa0, tori: 0x9cc9ff, joe: 0xfff0c9, brayden: 0xc4d2e6 };
const names = await page.evaluate(async () => (await import('/src/art/cast.ts')).CAST.map((c) => c.id));
for (const i of ids) {
  await page.evaluate(([i, back]) => {
    const a = window.kdCast;
    a.pause(true);
    a.pose('ride', true);
    a.select(i);
    const scene = a.riders[i].root.parent;
    scene.background.setHex(back);
    for (const o of scene.children) if (o.isMesh) o.material.visible = false;
    a.step(1.1);
    // Square on to the head, a little above it, close enough that hats still fit.
    const h = a.riders[i].head.matrixWorld.elements;
    a.camera([h[12] + 0.1, h[13] + 0.12, h[14] + 0.98], [h[12], h[13] + 0.07, h[14]]);
  }, [i, BACK[names[i]] ?? 0xbfe1ff]);
  const png = join(tmp, `${names[i]}.png`);
  await page.screenshot({ path: png });
  execFileSync('magick', [png, '-resize', `${SHIP}x${SHIP}`, '-quality', '86', join(out, `${names[i]}.webp`)]);
}
await browser.close();
rmSync(tmp, { recursive: true });
if (errors.length) throw new Error(errors.join('\n'));
console.log(names.join(' '));
