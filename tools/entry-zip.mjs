// Builds the game, packs it into the one ZIP the jam accepts, then checks that ZIP rule by rule.
//   node tools/entry-zip.mjs                    build, pack and check dist/knuckle-dragger.zip
//   node tools/entry-zip.mjs --check some.zip   only check a ZIP that already exists
// Ends with an error if any rule fails. The limits come from docs/adr/0002-jam-rules.md.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { playZip } from './entry/play.mjs';
import { LIMITS, checkZip } from './entry/rules.mjs';
import { writeZip } from './entry/zip.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.indexOf('--check');
const target = check > 0 ? process.argv[check + 1] : join(root, 'dist/knuckle-dragger.zip');
if (!target) throw new Error('give the ZIP to check after --check');

if (check < 0) {
  const build = join(root, 'dist/game');
  const run = (tool, ...args) => execFileSync(process.execPath, [join(root, 'node_modules', tool), ...args], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  run('typescript/bin/tsc', '--noEmit');
  run('vite/bin/vite.js', 'build', '--outDir', build, '--emptyOutDir', '--logLevel', 'warn');
  const files = readdirSync(build, { recursive: true })
    .map((f) => join(build, f))
    .filter((f) => statSync(f).isFile())
    .map((f) => ({ name: relative(build, f).split(sep).join('/'), data: readFileSync(f) }));
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, writeZip(files));
}

// Too big to be an entry is also too big to read.
if (statSync(target).size > LIMITS.packed) {
  console.log('FAIL  At most 512 MiB compressed');
  process.exit(1);
}
const zip = readFileSync(target);
const { results, files } = checkZip(zip);
// Only open a ZIP in the browser once its contents look sound.
if (results.every((r) => r.pass)) {
  const played = await playZip(files);
  results.push(...played.results);
  if (played.shot) {
    mkdirSync(join(root, 'shots'), { recursive: true });
    writeFileSync(join(root, 'shots/entry-zip.png'), played.shot);
  }
} else results.push({ rule: 'Plays from the ZIP', pass: false, note: 'not tried, since a rule above failed' });

for (const r of results) console.log(`${r.pass ? 'pass' : 'FAIL'}  ${r.rule.padEnd(36)} ${r.note}`);
const failed = results.filter((r) => !r.pass).length;
console.log(`\n${target}\nsha256 ${createHash('sha256').update(zip).digest('hex')}`);
console.log(failed ? `${failed} of ${results.length} rules FAILED` : `all ${results.length} rules pass`);
process.exit(failed ? 1 : 0);
