// What the run screen costs per frame on the game page, painting included.
// It records the browser's own work in several moments of a race, with the screen on and with it
// switched off, and lists the page layers and how often each was painted again.
// Usage: on-amd node tools/ui/paint-cost.mjs [url] [width] [processor slowdown]
import { chromium } from 'playwright-core';

const url = process.argv[2] ?? 'http://localhost:5206/';
const width = Number(process.argv[3] ?? 1920);
const slow = Number(process.argv[4] ?? 1);
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width, height: (width * 9) / 16 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
await page.goto(new URL('?course=big-mountain', url).href);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
console.log('drawn by', await page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
}));
await page.keyboard.press('Enter');
await page.waitForFunction("window.kd.race().phase === 'running'", null, { timeout: 30000 });
await page.evaluate('window.kd.auto(true); window.kd.skip(8)');
const cdp = await page.context().newCDPSession(page);
if (slow > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
const session = await browser.newBrowserCDPSession();

// The browser's own names for the work. Raster on the card is in the graphics process.
const WORK = { UpdateLayoutTree: 'style', Layout: 'layout', PrePaint: 'prepaint', Paint: 'paint', Layerize: 'layerize', Commit: 'commit', RasterTask: 'raster', 'RasterDecoderImpl::DoEndRasterCHROMIUM': 'card raster', 'RasterDecoderImpl::DoRasterCHROMIUM': 'card raster' };
async function record(seconds) {
  const events = [];
  const take = (m) => events.push(...m.value);
  session.on('Tracing.dataCollected', take);
  await session.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'cc', 'gpu', 'viz'] } });
  const a = await page.evaluate('window.kd.frames()');
  await page.waitForTimeout(seconds * 1000);
  const n = (await page.evaluate('window.kd.frames()')) - a;
  const end = new Promise((done) => session.once('Tracing.tracingComplete', done));
  await session.send('Tracing.end');
  await end;
  session.off('Tracing.dataCollected', take);
  const sum = { frames: n };
  for (const e of events) {
    const k = WORK[e.name];
    // Processor time of the thread, not the clock, so that other programs do not count.
    if (k && e.ph === 'X') sum[k] = (sum[k] ?? 0) + (e.tdur ?? 0) / 1000 / n;
    if (k === 'raster') sum.tiles = (sum.tiles ?? 0) + 1 / n;
  }
  return sum;
}
const show = (s) => Object.entries(s).filter(([k]) => k !== 'frames').map(([k, v]) => `${k} ${v.toFixed(3)}`).join(', ');
const film = (f) => page.evaluate((f) => {
  document.documentElement.classList.toggle('film-clean', f);
}, f);

// Hold the game in one moment by setting the same numbers before every frame.
const MOMENTS = {
  riding: '',
  chain: 's.pot = 4200; s.mult = 4; s.clock = 2.5 - (t / 1000) % 2.5;',
  rail: 's.pot = 4200; s.mult = 4; s.clock = 2.5 - (t / 1000) % 2.5; ui.balance(Math.sin(t / 300));',
  lit: 's.meter = 1; s.lit = 9 - (t / 1000) % 8;',
  fight: "document.getElementById('fight-ring').style.transform = `scale(${1 + 0.9 * (1 - (t / 700) % 1)})`;",
  // Everything moving at once, which a real run never does.
  worst: 's.pot = 4200 + Math.floor(t * 3); s.mult = 4; s.clock = 2.5 - (t / 1000) % 2.5; s.meter = 0.5 + 0.4 * Math.sin(t / 900); ui.balance(Math.sin(t / 300));',
};
await page.evaluate(async () => {
  window.kdScreen = (await import(performance.getEntriesByType('resource').find((r) => r.name.includes('/src/ui/run-screen.ts')).name)).runScreen();
});
for (const [name, body] of Object.entries(MOMENTS)) {
  await page.evaluate((body) => {
    const f = new Function('s', 'ui', 't', body);
    window.hold = f;
    const loop = (t) => {
      if (window.hold !== f) return;
      f(window.kd.rider().score, window.kdScreen, t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }, body);
  const prompts = name === 'fight' ? await page.addStyleTag({ content: '#fight { display: block !important; } #fight-arrow { display: flex !important; }' }) : null;
  const runs = { on: [], off: [] };
  for (let i = 0; i < 3; i++) {
    for (const k of ['on', 'off']) {
      await film(k === 'off');
      await page.waitForTimeout(150);
      runs[k].push(await record(1));
    }
  }
  const middle = (all) => Object.fromEntries([...new Set(all.flatMap(Object.keys))].map((k) => [k, all.map((r) => r[k] ?? 0).sort((a, b) => a - b)[1]]));
  const [on, off] = [middle(runs.on), middle(runs.off)];
  await film(false);
  await prompts?.evaluate((e) => e.remove());
  const cost = [...new Set(Object.values(WORK))].reduce((t, k) => t + (on[k] ?? 0) - (off[k] ?? 0), 0);
  console.log(`${name}: the screen adds ${cost.toFixed(3)} ms a frame\n   on  ${show(on)}\n   off ${show(off)}`);
}

// The layers the card has to put together on every frame, as a share of the whole picture.
await page.evaluate('window.hold = null');
let layers = [];
cdp.on('LayerTree.layerTreeDidChange', (m) => m.layers && (layers = m.layers));
await cdp.send('DOM.enable');
await cdp.send('LayerTree.enable');
await page.waitForTimeout(1500);
const small = layers.filter((l) => l.drawsContent && l.width < width - 1);
const share = small.reduce((t, l) => t + l.width * l.height, 0) / (width * width * 9 / 16);
console.log(`${small.length} small layers cover ${(share * 100).toFixed(1)} percent of the picture, ${layers.filter((l) => l.drawsContent && l.width >= width - 1).length} cover all of it`);
// Anything that animates something other than position, size on the card, or opacity.
const moving = await page.evaluate(() => {
  const bad = new Set();
  const look = (rules) => {
    for (const r of rules) {
      if (r instanceof CSSKeyframesRule) {
        for (const k of r.cssRules) for (const p of k.style) if (!/^(transform|opacity|rotate|scale|translate)$/.test(p)) bad.add(`${r.name}: ${p}`);
      } else if (r.style?.transitionProperty) {
        for (const p of r.style.transitionProperty.split(', ')) if (!/^(transform|opacity|visibility|none|all)$/.test(p) || (p === 'all' && !/none/.test(r.style.transition))) bad.add(`${r.selectorText}: ${p}`);
      } else if (r.cssRules) look(r.cssRules);
    }
  };
  for (const s of document.styleSheets) look(s.cssRules);
  return [...bad];
});
console.log(moving.length ? `animates more than transform and opacity: ${moving.join(', ')}` : 'the style sheets animate only transform and opacity');
await browser.close();
if (errors.length) {
  console.error('PAGE ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}
