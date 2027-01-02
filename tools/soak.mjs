// Rides whole races on the game page in real time with real key presses, and logs everything odd.
// Usage: on-amd node tools/soak.mjs [course] [races] [outDir] [url]
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';

const course = process.argv[2] ?? 'first-chair';
const races = Number(process.argv[3] ?? 5);
const out = process.argv[4] ?? `shots/soak-${course}`;
const url = process.argv[5] ?? 'http://localhost:5201/';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
  headless: true,
  args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const odd = [];
const note = (text) => {
  odd.push(text);
  console.log('ODD', text);
};
page.on('pageerror', (e) => note(`page error: ${e.stack}`));
page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && note(`console ${m.type()}: ${m.text()}`));
page.on('requestfailed', (r) => note(`request failed: ${r.url()} ${r.failure()?.errorText}`));
page.on('response', (r) => r.status() >= 400 && note(`http ${r.status()}: ${r.url()}`));

await page.goto(new URL(`?course=${course}`, url).href);
await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
await page.waitForTimeout(1500);

// The watcher lives in the page, so it sees every step and every frame.
await page.evaluate(async () => {
  // Ask the page itself. An import here can be a second copy with another course in it.
  const T = kd.land();
  const { pilot } = kd;
  const w = (window.soak = { log: [], odd: [], count: {}, calls: [], T, pilot });
  const tell = (kind, text) => w.odd.push({ kind, text, t: +kd.race().time.toFixed(1), z: Math.round(kd.rider().pos.z) });
  const lately = new Map();
  // Said once, and again only after it has been fine for 3 s.
  const spell = (kind, id, text) => {
    const k = kind + id;
    if (kd.race().time - (lately.get(k) ?? -9) > 3) tell(kind, text);
    lately.set(k, kd.race().time);
  };
  let race = null;
  let still = [];
  let posts = [];
  let under = 0;
  let blocked = 0;
  const flat = (v) => Math.hypot(v.x, v.z);
  w.watch = () => {
    race = kd.race();
    still = race.racers.map(() => 0);
    posts = [];
    w.log = [];
    w.odd = [];
    w.count = {};
    w.calls = [];
    lately.clear();
    const step = race.step.bind(race);
    race.step = (input, dt, act) => {
      const before = race.racers.map((r) => ({ ...r.sim.pos }));
      step(input, dt, act);
      for (const e of race.events) {
        const names = e.type === 'fight' ? e.events.map((k) => `fight ${k}`) : e.type === 'item' ? [`item ${e.kind}`] : [e.type];
        const mine = [e.who, e.a, e.b, e.by, e.target].includes(race.player.index);
        for (const k of names) {
          w.count[k] = (w.count[k] ?? 0) + 1;
          if (mine) w.count[`my ${k}`] = (w.count[`my ${k}`] ?? 0) + 1;
          if (mine && e.type !== 'bump' && e.type !== 'pass') w.log.push(`${race.time.toFixed(1)} ${k} ${e.type === 'item' ? `by ${race.racers[e.by].member.id} on ${e.target === null ? 'nobody' : race.racers[e.target].member.id}` : (e.item ?? '')}`);
        }
      }
      if (race.phase !== 'running') return;
      race.racers.forEach((r, i) => {
        const s = r.sim;
        const id = `${r.member.id}${r.isPlayer ? ' (player)' : ''}`;
        if (![s.pos.x, s.pos.y, s.pos.z, s.vel.x, s.vel.y, s.vel.z, s.yaw].every(Number.isFinite)) return spell('nan', id, id);
        const moved = Math.hypot(s.pos.x - before[i].x, s.pos.z - before[i].z);
        if (moved > 3 && moved > flat(s.vel) * dt * 3) tell('jumped', `${id} moved ${moved.toFixed(0)} m in one step at z ${Math.round(before[i].z)}, crashed ${s.crashed.toFixed(1)}`);
        // By ground covered and not by speed: a rider stuck to a wall can still show a speed.
        if (!posts[i] || Math.hypot(s.pos.x - posts[i].x, s.pos.z - posts[i].z) > 2 || r.finishTime !== null || s.pit || s.crashed > 0) {
          posts[i] = { ...s.pos };
          still[i] = 0;
        } else still[i] += dt;
        if (Math.abs(still[i] - 3) < dt / 2) tell('stuck', `${id} still for 3 s at ${s.pos.x.toFixed(0)}, ${s.pos.z.toFixed(0)}, ${Math.round(s.pos.x - T.centerX(s.pos.z))} m off center`);
        if (!s.pit && s.pos.y < T.height(s.pos.x, s.pos.z, s.pos.y) - 1) spell('under', id, `${id} ${(T.height(s.pos.x, s.pos.z, s.pos.y) - s.pos.y).toFixed(1)} m under the snow`);
        if (Math.abs(s.pos.x - T.centerX(s.pos.z)) > T.halfWidth(s.pos.z) + 15) spell('outside', id, `${id} ${Math.round(s.pos.x - T.centerX(s.pos.z))} m off center`);
      });
    };
  };
  let last = performance.now();
  const frame = (now) => {
    requestAnimationFrame(frame);
    const dt = (now - last) / 1000;
    last = now;
    if (!race || race !== kd.race() || race.phase !== 'running' || kd.stage() !== 'race') return;
    if (dt > 0.12) tell('hitch', `${Math.round(dt * 1000)} ms frame`);
    w.frames = (w.frames ?? 0) + 1;
    const c = kd.camera();
    const r = kd.rider();
    const head = { x: r.pos.x, y: r.pos.y + 1.2, z: r.pos.z };
    const low = !r.pit && c.y < T.height(c.x, c.z) + 0.2;
    under = low ? under + dt : 0;
    if (low && under === dt) spell('camera low', '', `${(c.y - T.height(c.x, c.z)).toFixed(1)} m from the snow`);
    // A tree or rock between the camera and the rider, or the snow itself.
    let why = '';
    for (const s of T.solidsNear(r.pos.z)) {
      const dx = c.x - head.x;
      const dz = c.z - head.z;
      const k = Math.max(0, Math.min(1, ((s.x - head.x) * dx + (s.z - head.z) * dz) / (dx * dx + dz * dz)));
      const y = head.y + (c.y - head.y) * k;
      if (k > 0.05 && Math.hypot(head.x + dx * k - s.x, head.z + dz * k - s.z) < s.radius && y < T.height(s.x, s.z) + s.size * 3.5) why = 'a tree or rock';
    }
    if (!r.pit) for (let k = 0.1; k < 1; k += 0.1) if (head.y + (c.y - head.y) * k < T.height(head.x + (c.x - head.x) * k, head.z + (c.z - head.z) * k) - 0.1) why = 'the snow';
    blocked = why ? blocked + dt : 0;
    if (blocked > 0.3 && blocked - dt <= 0.3) tell('hidden', `rider behind ${why} for 0.3 s${race.player.fight ? ' in a fight' : ''}`);
  };
  requestAnimationFrame(frame);
  new MutationObserver((all) => {
    for (const m of all) for (const n of m.addedNodes) {
      const text = [...(n.querySelector?.('.left')?.querySelectorAll('small, b') ?? [])].map((e) => e.textContent).filter(Boolean).join(' / ');
      if (text) w.calls.push(`${kd.race()?.time.toFixed(1)} ${text}`);
    }
  }).observe(document.querySelector('.kd-calls'), { childList: true });
});

// ---------- the keys ----------
const held = new Set();
async function hold(want) {
  for (const k of [...held]) if (!want.has(k)) (held.delete(k), await page.keyboard.up(k));
  for (const k of want) if (!held.has(k)) (held.add(k), await page.keyboard.down(k));
}
const DIRS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD' };
const TRICKS = [['KeyA', 'KeyJ'], ['KeyD', 'KeyK'], ['KeyW', 'KeyL'], ['KeyA', 'KeyJ', 'KeyK'], ['KeyS', 'KeyJ']];
const look = () => page.evaluate(() => {
  const race = kd.race();
  const me = race.player;
  const s = me.sim;
  const { T, pilot } = soak;
  let near = null;
  for (const r of race.racers) {
    if (r === me || r.sim.crashed > 0 || r.partner !== null || r.finishTime !== null) continue;
    const dx = r.sim.pos.x - s.pos.x;
    const dz = r.sim.pos.z - s.pos.z;
    if (Math.abs(dz) < 3 && Math.abs(dx) < 7 && (!near || Math.abs(dx) < Math.abs(near.dx))) near = { dx, dz };
  }
  const k = T.kickers.find((q) => s.pos.z > q.z - 15 && s.pos.z < q.z + q.length && Math.abs(s.pos.x - T.centerX(s.pos.z) - q.x) < 5);
  const f = me.fight;
  return {
    done: race.phase === 'done' || me.finishTime !== null, over: !document.getElementById('results').hidden, time: race.time,
    steer: pilot(s).steer, air: s.grounded ? 0 : s.airTime, high: s.pos.y - T.height(s.pos.x, s.pos.z), fall: s.vel.y, rail: s.rail && s.rail.balance, down: s.crashed > 0 || !!s.pit,
    near, lip: k ? k.z + k.length - s.pos.z : null, speed: Math.hypot(s.vel.x, s.vel.z), item: me.item, wait: me.itemWait,
    fight: f && { phase: f.phase, mine: f.attacker === me.side, dir: f.dir, t: f.t }, odd: soak.odd.length,
  };
});

const report = [];
for (let n = 0; n < races; n++) {
  // Another rider, another level and the other camera every time.
  await page.keyboard.press(`Digit${((n * 2 + (course === 'first-chair' ? 0 : 1)) % 9) + 1}`);
  await page.waitForTimeout(300);
  if (n) await page.keyboard.press(n % 2 ? 'KeyW' : 'KeyS');
  await page.waitForTimeout(300);
  await page.evaluate('soak.watch()');
  await page.keyboard.press('Enter');
  if (n) await page.keyboard.press('KeyC');
  await page.waitForFunction("kd.race().phase === 'running'", null, { timeout: 30000 });
  const who = await page.evaluate('kd.race().player.member.id');
  console.log(`--- race ${n + 1} on ${course} as ${who}`);
  let trick = 0;
  let flying = false;
  let hit = -1;
  let seen = 0;
  let itemAt = null;
  for (;;) {
    const s = await look();
    if (s.odd > seen) {
      const fresh = await page.evaluate((a) => soak.odd.slice(a), seen);
      seen = s.odd;
      for (const o of fresh) note(`race ${n + 1} ${o.t} s z ${o.z} ${o.kind}: ${o.text}`);
      if (fresh.some((o) => ['stuck', 'camera low', 'hidden', 'under', 'outside'].includes(o.kind))) await page.screenshot({ path: `${out}/${n + 1}-${String(Math.round(s.time)).padStart(3, '0')}-${fresh[0].kind.replace(' ', '-')}.png` });
    }
    if (s.done || s.time > 400) break;
    const want = new Set();
    if (s.fight) {
      await hold(want);
      if (s.fight.phase === 'ready' && s.fight.mine && s.fight.t > 0.25) await page.keyboard.press(Object.values(DIRS)[++hit % 4]);
      // Two blocks out of three, like somebody who is still learning.
      if (s.fight.phase === 'windup' && !s.fight.mine && s.fight.t > 0.3 && hit % 3 !== 2) await page.keyboard.press(DIRS[s.fight.dir]);
    } else {
      if (s.rail !== null && s.rail !== undefined) {
        if (Math.abs(s.rail) > 0.1) want.add(s.rail > 0 ? 'KeyA' : 'KeyD');
      } else if (s.air > 0.12 && s.high > 1.2) {
        if (!flying) trick++;
        flying = true;
        // Let go before the snow comes up.
        if (s.high > 1.5 - s.fall * 0.25) for (const k of TRICKS[trick % TRICKS.length]) want.add(k);
      } else if (!s.down) {
        flying = false;
        const grab = s.near && s.time > 8 && s.speed > 10 && Math.floor(s.time / 10) % 2 === 0;
        // Screen right is toward smaller x.
        if (grab) want.add(s.near.dx < 0 ? 'KeyD' : 'KeyA');
        else if (Math.abs(s.steer) > 0.3) want.add(s.steer > 0 ? 'KeyD' : 'KeyA');
        want.add('KeyW');
        if (s.lip !== null && s.lip > s.speed * 0.05) want.add('Space');
      }
      await hold(want);
      if (s.item && s.wait <= 0) {
        itemAt ??= s.time;
        if (s.time > itemAt + 1.5) {
          await page.keyboard.press('KeyE');
          itemAt = null;
        }
      }
    }
    await page.waitForTimeout(25);
  }
  await hold(new Set());
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${n + 1}-finish.png` });
  await page.waitForFunction("!document.getElementById('results').hidden", null, { timeout: 90000 }).catch(() => note(`race ${n + 1}: the results never came up`));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${n + 1}-results.png` });
  const end = await page.evaluate(() => ({ count: soak.count, log: soak.log, calls: soak.calls, results: kd.race().results().map((r) => `${r.place} ${r.member.id} ${r.time?.toFixed(1) ?? 'no time'} crashes ${r.crashes} teeth ${r.teeth} ${r.injuries.join(',')}${r.isPlayer ? '  <- player' : ''}`) }));
  if (end.results.some((r) => r.includes('no time'))) note(`race ${n + 1}: somebody has no time`);
  report.push({ race: n + 1, who, ...end });
  console.log(end.results.join('\n'));
  console.log(JSON.stringify(end.count));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(600);
}
writeFileSync(`${out}/report.json`, JSON.stringify({ course, odd, report }, null, 1));
await browser.close();
console.log(`${odd.length} oddities`);
