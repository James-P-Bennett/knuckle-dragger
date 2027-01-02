// Lays a rider down all over a course on the game page and checks that the camera can see them.
// Usage: on-amd node tools/camera-scan.mjs [course] [outDir] [url]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const course = process.argv[2] ?? 'big-mountain';
const out = process.argv[3] ?? 'shots/camera';
const url = process.argv[4] ?? 'http://localhost:5201/';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu'],
});
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
await page.goto(new URL(`?course=${course}`, url).href);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
await page.evaluate('kd.free()');
let all = 0;
const bad = [];
const length = await page.evaluate('kd.course().length');
for (let z = 40; z < length - 20; z += 55) {
  for (const side of [-38, -24, -12, 0, 12, 24, 38]) {
    const r = await page.evaluate(async ({ z, side }) => {
      const T = kd.land();
      const x = T.centerX(z) + side;
      if (T.surfaceAt(x, z) === 'gap' || T.barrierAt(x, z)) return null;
      const s = kd.rider();
      const lie = () => {
        Object.assign(s, { grounded: true, rail: null, pit: null, yaw: 0, crashed: 1, finished: false });
        s.pos = { x, y: T.height(x, z), z };
        s.vel = { x: 0, y: 0, z: 0 };
      };
      // Let the camera come from riding straight down, then settle for a second.
      for (let i = 0; i < 60; i++) {
        lie();
        await new Promise((done) => requestAnimationFrame(done));
      }
      const c = kd.camera();
      const ground = c.y - T.height(c.x, c.z);
      const head = { x, y: T.height(x, z) + 1, z };
      let why = ground < 0.3 ? `camera ${ground.toFixed(1)} m over the snow` : '';
      for (let k = 0.1; k < 1; k += 0.05) if (head.y + (c.y - head.y) * k < T.height(head.x + (c.x - head.x) * k, head.z + (c.z - head.z) * k) - 0.1) why = 'behind snow or a wall';
      for (const t of T.solidsNear(z)) {
        const dx = c.x - x;
        const dz = c.z - z;
        const k = Math.max(0, Math.min(1, ((t.x - x) * dx + (t.z - z) * dz) / (dx * dx + dz * dz)));
        if (k > 0.1 && Math.hypot(x + dx * k - t.x, z + dz * k - t.z) < t.radius && head.y + (c.y - head.y) * k < T.height(t.x, t.z) + t.size * 3.5) why = 'behind a tree or rock';
      }
      return why;
    }, { z, side });
    if (r === null) continue;
    all++;
    if (!r) continue;
    bad.push(`z ${z} side ${side}: ${r}`);
    if (bad.length <= 12) await page.screenshot({ path: `${out}/${course}-${z}-${side}.png` });
  }
}
console.log(`${bad.length} of ${all} spots hide the rider\n${bad.join('\n')}`);
await browser.close();
