import { expect, it } from 'vitest';
import { checkZip } from './rules.mjs';
import { readZip, writeZip } from './zip.mjs';

const page = { name: 'index.html', data: Buffer.from('<!doctype html><p>hello hello hello hello hello hello') };
const noise = Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 7919 + (i >> 3) * 31) & 255));
const failed = (zip) => checkZip(zip).results.filter((r) => !r.pass).map((r) => r.rule);
const withFile = (name, data = Buffer.from('x')) => writeZip([page, { name, data }]);
/** Changes the file list entry of the first file. */
const patch = (zip, change) => {
  const copy = Buffer.from(zip);
  change(copy, copy.readUInt32LE(copy.length - 22 + 16));
  return copy;
};

it('gives back what went in, and the same bytes every time', () => {
  const files = [page, { name: 'assets/é.ogg', data: noise }, { name: 'empty.txt', data: Buffer.alloc(0) }];
  const zip = writeZip(files);
  for (const f of files) expect(readZip(zip).find((e) => e.name === f.name).read().equals(f.data)).toBe(true);
  expect(writeZip([...files].reverse()).equals(zip)).toBe(true);
  expect(failed(zip)).toEqual([]);
});

it('fails each broken rule', () => {
  expect(failed(Buffer.from('not a zip, just some words in a file'))).toEqual(['Standard ZIP']);
  expect(failed(writeZip([{ name: 'game/index.html', data: page.data }]))).toEqual(['index.html at the top level']);
  expect(failed(withFile('more.zip'))).toEqual(['No nested archives']);
  expect(failed(withFile('music.dat', writeZip([page])))).toEqual(['No nested archives']);
  expect(failed(withFile('disc.iso'))).toEqual(['No disk images']);
  expect(failed(withFile('site.url'))).toEqual(['No links']);
  expect(failed(withFile('../up.txt'))).toEqual(['No unsafe or repeated file names']);
  expect(failed(withFile('INDEX.html'))).toEqual(['No unsafe or repeated file names']);
  expect(failed(withFile('a.js', Buffer.from('at /home/someone/game')))).toEqual(['No paths from our own machines']);
  expect(failed(withFile('zeros.txt', Buffer.alloc(3_000_000)))).toContain('At most 200 times expansion');
  expect(failed(writeZip([page, ...Array.from({ length: 10000 }, (_, i) => ({ name: `f${i}`, data: noise.subarray(0, 9) }))]))).toContain('At most 10,000 files');
});

it('reads the limits from the file itself', () => {
  const zip = writeZip([page]);
  expect(failed(patch(zip, (b, at) => b.writeUInt16LE(1, at + 8)))).toEqual(['No passwords']);
  expect(failed(patch(zip, (b, at) => b.writeUInt16LE(14, at + 10)))).toContain('Only stored or Deflate compression');
  expect(failed(patch(zip, (b, at) => b.writeUInt32LE((0o120777 << 16) >>> 0, at + 38)))).toEqual(['No links']);
  expect(failed(patch(zip, (b, at) => b.writeUInt32LE(600 * 1024 * 1024, at + 24)))).toContain('At most 512 MiB per file');
  expect(failed(patch(zip, (b, at) => b.writeUInt32LE(5, at + 16)))).toEqual(['Every file unpacks whole']);
});
