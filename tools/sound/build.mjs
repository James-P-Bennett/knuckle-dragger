// Builds every sound effect from code. Usage: node tools/sound/build.mjs [name prefix]
// Writes assets/sfx/*.ogg, src/audio/bank.gen.ts and assets/sfx/SOURCES.md.

import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import {
  LOOP_PAD, bands, db, hitLoudness, loudness, padLoop, peak, rng, seamless, seedOf, top, wav,
} from './dsp.mjs';

const only = process.argv[2] ?? '';
const root = new URL('../../', import.meta.url).pathname;
const out = `${root}assets/sfx/`;
mkdirSync(out, { recursive: true });

const recipes = [];
for (const f of readdirSync(new URL('./recipes/', import.meta.url)).sort()) {
  recipes.push(...(await import(`./recipes/${f}`)).default);
}

const stampFile = `${root}tools/sound/measured.json`;
let measured = {};
try { measured = JSON.parse(readFileSync(stampFile, 'utf8')); } catch { /* first build */ }

for (const s of recipes) {
  if (!s.name.startsWith(only)) continue;
  const gains = [];
  let report;
  for (let i = 0; i < (s.variants ?? 1); i++) {
    const r = rng(seedOf(`${s.name}/${i}`));
    let x = s.make(r, i);
    if (x.some((v) => !Number.isFinite(v))) throw new Error(`${s.name} produced a bad sample`);
    let pk;
    let loud;
    if (s.loop) {
      x = top(seamless(x, s.loop), db(-3));
      loud = loudness(x);
      pk = peak(x);
      report = bands(x);
      x = padLoop(x);
    } else {
      // Trim silence and close the end gently so nothing clicks.
      x = top(x, db(-3));
      let end = x.length;
      while (end > 1 && Math.abs(x[end - 1]) < db(-62)) end--;
      x = x.slice(0, end);
      const f = Math.min(480, x.length >> 2);
      for (let k = 0; k < f; k++) x[x.length - 1 - k] *= k / f;
      loud = hitLoudness(x);
      pk = peak(x);
      report = bands(x);
    }
    // Reach the designed loudness, but never ask for a peak the mix cannot hold.
    gains.push(+Math.min(db(s.level - loud), db(-1) / pk).toFixed(4));
    const file = `${out}${s.name}${s.variants ? `-${i + 1}` : ''}.ogg`;
    const run = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', '-', '-c:a', 'libopus', '-b:a', `${s.rate ?? 44}k`,
      '-vbr', 'on', '-application', 'audio', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', file], { input: wav([x]) });
    if (run.status !== 0) throw new Error(String(run.stderr));
    if (i === 0) {
      measured[s.name] = { seconds: +(x.length / 48000).toFixed(2), crest: +(20 * Math.log10(pk) - loud).toFixed(1), bands: report };
    }
  }
  measured[s.name].gains = gains;
  console.log(s.name.padEnd(20), `${measured[s.name].seconds}s`.padEnd(7), `crest ${measured[s.name].crest}`.padEnd(12), report.join(' '));
}

// Drop files and records for recipes that no longer exist.
const names = new Set(recipes.map((s) => s.name));
const files = new Set(recipes.flatMap((s) => (s.variants ? Array.from({ length: s.variants }, (_, i) => `${s.name}-${i + 1}.ogg`) : [`${s.name}.ogg`])));
for (const k of Object.keys(measured)) if (!names.has(k)) delete measured[k];
for (const f of readdirSync(out)) if (f.endsWith('.ogg') && !files.has(f)) rmSync(out + f);

const sorted = Object.fromEntries(recipes.filter((s) => measured[s.name]).map((s) => [s.name, measured[s.name]]));
writeFileSync(stampFile, `{\n${Object.entries(sorted).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n')}\n}\n`);

const entry = (s) => {
  const g = measured[s.name]?.gains ?? [1];
  return `  '${s.name}': { gains: [${g.join(', ')}]${s.loop ? `, loop: [${LOOP_PAD}, ${LOOP_PAD + s.loop}]` : ''} },`;
};
writeFileSync(`${root}src/audio/bank.gen.ts`, `// Written by tools/sound/build.mjs. Do not edit by hand.
// gains bring each file to its designed loudness. loop is the start and end of the seamless part, in seconds.

export const BANK = {
${recipes.map(entry).join('\n')}
} satisfies Record<string, { gains: number[]; loop?: [number, number] }>;

export type SoundName = keyof typeof BANK;
`);

writeFileSync(`${out}SOURCES.md`, `# Where every sound comes from

Every file in this folder is built by code in \`tools/sound/\`, written for this game during the jam. There are no recordings and no outside samples. Run \`node tools/sound/build.mjs\` to build them all again. FFmpeg compresses the finished files.

| Sound | Files | What it is | Source | License |
| --- | --- | --- | --- | --- |
${recipes.map((s) => `| ${s.name} | ${s.variants ?? 1} | ${s.note} | Our own code | Ours |`).join('\n')}
`);

const total = readdirSync(out).filter((f) => f.endsWith('.ogg')).reduce((a, f) => a + statSync(out + f).size, 0);
console.log(`${files.size} files, ${(total / 1024).toFixed(0)} KB`);
