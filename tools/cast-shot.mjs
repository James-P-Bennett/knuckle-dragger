// Headless check of the cast viewer. Takes contact sheets and fails on any page error.
// Usage: node tools/cast-shot.mjs <baseUrl> [outDir] [what,what]
// what: lineup, full, faces, damage, poses, moves, or pose:<name>, move:<name>, rider:<n>
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const base = process.argv[2] ?? 'http://localhost:5173/';
const out = process.argv[3] ?? 'shots/cast';
const what = (process.argv[4] ?? 'lineup,full,faces,damage,poses,moves').split(',');
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errors.push(m.text()));
await page.goto(new URL('cast.html' + (process.env.QUALITY ? '?quality=' + process.env.QUALITY : ''), base).href);
await page.waitForFunction('window.kdCast && window.kdCast.frames() > 5', null, { timeout: 30000 });
await page.waitForTimeout(800);
console.log('stats', JSON.stringify(await page.evaluate(() => window.kdCast.stats())));
const only = what.filter((w) => w.startsWith('rider:')).map((w) => Number(w.slice(6)));
const count = await page.evaluate(() => window.kdCast.count);
const who = only.length ? only : [...Array(count).keys()];

// Draws many small views into one picture.
async function sheet(name, cells, cols, w, h) {
  const data = await page.evaluate(async ({ cells, cols, w, h }) => {
    const k = window.kdCast;
    k.pause(true);
    k.hud(false);
    const src = document.querySelector('canvas');
    const rows = Math.ceil(cells.length / cols);
    const c = document.createElement('canvas');
    c.width = cols * w;
    c.height = rows * h;
    const g = c.getContext('2d');
    let i = 0;
    for (const cell of cells) {
      if (cell.select !== undefined) k.select(cell.select);
      k.view(cell.view ?? 'full');
      k.turn(cell.turn ?? 0.45);
      if (cell.damage !== undefined) k.damage(cell.damage);
      if (cell.face !== undefined) k.express(cell.face);
      if (cell.pose) k.pose(cell.pose, true);
      if (cell.move) k.move(cell.move);
      k.step(cell.time ?? 0.6);
      if (cell.cam) k.camera(...cell.cam);
      const crop = cell.crop ?? src.height * (w / h);
      g.drawImage(src, (src.width - crop) / 2, 0, crop, src.height, (i % cols) * w, Math.floor(i / cols) * h, w, h);
      g.font = 'bold 15px sans-serif';
      g.fillStyle = '#15151d';
      if (cell.label) g.fillText(cell.label, (i % cols) * w + 8, Math.floor(i / cols) * h + 20);
      i++;
    }
    return c.toDataURL('image/png');
  }, { cells, cols, w, h });
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${out}/${name}.png`, Buffer.from(data.split(',')[1], 'base64'));
}

const info = await page.evaluate(() => ({ poses: window.kdCast.poses, moves: window.kdCast.moves, faces: window.kdCast.expressions }));
for (const w of what) {
  if (w === 'lineup') await page.screenshot({ path: `${out}/lineup.png` });
  if (w === 'full') await sheet('full', who.flatMap((i) => [{ select: i, pose: 'ride', turn: i % 2 ? 0.5 : 0.5, label: 'front' }, { select: i, pose: 'ride', turn: Math.PI + 0.4, label: 'back' }]), only.length ? 2 : 8, only.length ? 760 : 250, only.length ? 860 : 430);
  if (w === 'faces') await sheet('faces', who.flatMap((i) => info.faces.map((f) => ({ select: i, pose: 'gate', view: 'face', turn: 0.1, face: f, label: f, time: 0.5 }))), 10, 190, 190);
  if (w === 'damage') await sheet('damage', who.flatMap((i) => [0, 1, 2, 3, 4].map((d) => ({ select: i, pose: 'win', view: 'face', turn: 0.1, face: d > 2 ? 'grin' : 'neutral', damage: d, label: `damage ${d}` }))), 10, 190, 190);
  if (w === 'poses') await sheet('poses', info.poses.flatMap((p) => who.map((i) => ({ select: i, pose: p, label: p, face: null }))), who.length, 210, 250);
  if (w.startsWith('pose:')) {
    const p = w.slice(5);
    await sheet(`pose-${p}`, who.flatMap((i) => [0.5, 1.6, Math.PI, -1.5].map((t) => ({ select: i, pose: p, turn: t, label: p }))), 4, 400, 440);
  }
  if (w === 'moves' || w.startsWith('move:')) {
    for (const mv of w === 'moves' ? info.moves : [w.slice(5)]) {
      const from = mv === 'getUp' ? 'down' : mv === 'idle' || mv === 'handshake' || mv === 'cheer' ? 'gate' : 'ride';
      const cells = who.flatMap((i) => {
        const len = mv === 'idle' ? 3 : mv === 'crash' ? 1.5 : mv === 'handshake' ? 1.7 : mv === 'getUp' || mv === 'knockdown' ? 1.05 : 0.8;
        return [...Array(8).keys()].map((n) => ({ select: i, ...(n === 0 ? { pose: from, move: mv, time: 0.02 } : { time: len / 7 }), turn: 0.5, label: `${mv} ${((n * len) / 7).toFixed(2)}` }));
      });
      await sheet(`move-${mv}`, cells, 8, 240, 280);
    }
  }
}
await browser.close();
if (errors.length) { console.error('PAGE ERRORS:\n' + [...new Set(errors)].slice(0, 12).join('\n')); process.exit(1); }
console.log('no page errors');
