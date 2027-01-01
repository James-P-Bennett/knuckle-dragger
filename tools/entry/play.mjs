// Plays the game straight out of the ZIP in a headless browser, from a folder deep in a local site
// the way a game host serves it, and with the rest of the internet shut off.
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { chromium } from 'playwright-core';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ogg': 'audio/ogg', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' };
const FOLDER = '/games/entry/';

/** Returns { results, shot }, where shot is a picture of the game running, or null. */
export async function playZip(files) {
  const errors = [];
  const missing = [];
  const outside = [];
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const name = path.slice(FOLDER.length) || 'index.html';
    const data = path.startsWith(FOLDER) ? files.get(name) : undefined;
    if (!data && path !== '/favicon.ico') missing.push(path);
    res.writeHead(data ? 200 : 404, { 'content-type': TYPES[extname(name)] ?? 'application/octet-stream' });
    res.end(data);
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  let note = '';
  let rode = 0;
  let shot = null;
  try {
    browser = await chromium.launch({
      executablePath: process.env.CHROME ?? '/usr/bin/google-chrome-stable',
      headless: true,
      chromiumSandbox: true,
      args: ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu',
        // Shut the door below the page as well: no other host resolves, and no direct calls out.
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
    });
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await context.routeWebSocket(/.*/, (socket) => {
      outside.push(socket.url());
      socket.close();
    });
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
      outside.push(url.href);
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('/favicon.ico') && errors.push(m.text()));
    await page.goto(origin + FOLDER);
    await page.waitForFunction('window.kd && window.kd.frames() > 5', null, { timeout: 60000 });
    const z = () => page.evaluate('window.kd.rider().pos.z');
    await page.keyboard.press('Enter'); // leave the gate
    const from = await z();
    await page.keyboard.down('KeyW');
    await page.waitForFunction((a) => window.kd.rider().pos.z > a + 30, from, { timeout: 60000 });
    rode = (await z()) - from;
    shot = await page.screenshot();
  } catch (e) {
    note = e.message.split('\n')[0];
  } finally {
    await browser?.close();
    server.close();
  }
  const list = (a) => (a.length ? [...new Set(a)].slice(0, 3).join(' | ') : 'none');
  return {
    shot,
    results: [
      { rule: 'Plays from the ZIP', pass: rode > 0, note: rode > 0 ? `rode ${Math.round(rode)} m with the W key` : note },
      { rule: 'No page errors', pass: errors.length === 0, note: list(errors) },
      { rule: 'No missing files', pass: missing.length === 0, note: list(missing) },
      { rule: 'Nothing fetched from the internet', pass: outside.length === 0, note: list(outside) },
    ],
  };
}
