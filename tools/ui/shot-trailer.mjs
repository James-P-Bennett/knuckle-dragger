// Stills of the comic panel and the logo over the stage page.
// Usage: on-amd node tools/ui/shot-trailer.mjs [url] [outDir] [width]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const url = process.argv[2] ?? 'http://localhost:5206/';
const out = process.argv[3] ?? 'shots/ui-trailer';
const width = Number(process.argv[4] ?? 1280);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width, height: (width * 9) / 16 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const PANELS = [
  { at: 0, until: 2.2, who: 'duke', words: 'Duke has equipment problems.', says: 0.15, balloon: [1062, 152, 270], mouth: [800, 330] },
];
async function open(scene) {
  await page.goto(new URL(`stage.html?clean&paused&film=clean&scene=${scene}`, url).href);
  await page.waitForFunction('window.stage && window.stage.ready()', null, { timeout: 60000 });
}
async function at(t, name) {
  await page.evaluate(async (t) => {
    window.stage.seek(t);
    window.drawOver(t);
    const n = window.stage.frames();
    while (window.stage.frames() < n + 3) await new Promise(requestAnimationFrame);
  }, t);
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${name}.png` });
}
await open('gate');
await page.evaluate(async (panels) => {
  const { PanelFrame } = await import('/src/ui/panel.ts');
  const f = new PanelFrame();
  document.body.append(f.el);
  window.drawOver = (t) => f.draw(panels, t);
  f.draw(panels, 0);
  await document.fonts.ready;
}, PANELS);
for (const t of [0.05, 0.2, 1.2]) await at(t, `panel-duke-${t.toFixed(2)}`);
await open('cold-open');
await page.evaluate(async () => {
  const { Logo } = await import('/src/ui/logo.ts');
  const l = new Logo();
  document.body.append(l.el);
  window.drawOver = (t) => l.draw(t - 3);
  await Promise.all(['10px Knewave', '800 10px "Barlow Condensed"'].map((f) => document.fonts.load(f)));
});
for (const t of [3.05, 3.18, 4]) await at(t, `logo-${t.toFixed(2)}`);
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + [...new Set(errors)].join('\n'));
  process.exit(1);
}
console.log('no page errors');
