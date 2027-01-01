// The ZIP rules from docs/adr/0002-jam-rules.md, one check per rule, run on the finished file.
import { readZip } from './zip.mjs';

const MIB = 1024 * 1024;
export const LIMITS = { packed: 512 * MIB, unpacked: 2048 * MIB, files: 10000, file: 512 * MIB, expansion: 200 };

const ARCHIVE = /\.(zip|7z|rar|tar|t?gz|t?bz2?|t?xz|zst|lz4?|cab|jar|apk|arj|br)$/i;
const DISK = /\.(iso|img|dmg|vhdx?|vmdk|vdi|qcow2?|bin|cue|nrg|wim)$/i;
const LINK = /\.(lnk|url|webloc|desktop)$/i;
// The first bytes give an archive away even under another name.
const ARCHIVE_BYTES = ['504b0304', '504b0506', '377abcaf271c', '526172211a07', '1f8b08', '425a68', 'fd377a585a00', '28b52ffd', '4d534346'];

const size = (n) => (n >= MIB ? `${(n / MIB).toFixed(1)} MiB` : `${(n / 1024).toFixed(1)} KiB`);
const few = (names) => names.slice(0, 5).join(', ') + (names.length > 5 ? ` and ${names.length - 5} more` : '');

/** Returns { results: [{ rule, pass, note }], files: Map of name to bytes }. */
export function checkZip(zip) {
  const results = [];
  const rule = (name, pass, note = '') => results.push({ rule: name, pass, note });
  const without = (name, bad) => rule(name, bad.length === 0, bad.length ? few(bad) : 'none');
  const files = new Map();
  let entries;
  try {
    entries = readZip(zip);
    rule('Standard ZIP', true, 'opens and lists its files');
  } catch (e) {
    rule('Standard ZIP', false, e.message);
    return { results, files };
  }
  const names = entries.map((e) => e.name);
  const total = entries.reduce((n, e) => n + e.size, 0);
  const biggest = entries.reduce((a, e) => (e.size > a.size ? e : a), { name: '', size: 0 });
  const ratio = (e) => (e.size ? e.size / Math.max(1, e.packed) : 0);
  const tightest = entries.reduce((a, e) => (ratio(e) > ratio(a) ? e : a), { name: '', size: 0, packed: 0 });
  const expansion = total / Math.max(1, zip.length);

  rule('At most 512 MiB compressed', zip.length <= LIMITS.packed, size(zip.length));
  rule('At most 2 GiB unpacked', total <= LIMITS.unpacked, size(total));
  rule('At most 10,000 files', entries.length <= LIMITS.files, String(entries.length));
  rule('At most 512 MiB per file', biggest.size <= LIMITS.file, `largest is ${biggest.name}, ${size(biggest.size)}`);
  rule('At most 200 times expansion', expansion <= LIMITS.expansion && ratio(tightest) <= LIMITS.expansion, `${expansion.toFixed(1)} times overall, ${ratio(tightest).toFixed(1)} at most for one file`);
  const small = results.every((r) => r.pass);
  without('Only stored or Deflate compression', entries.filter((e) => e.method !== 0 && e.method !== 8).map((e) => e.name));
  without('No passwords', entries.filter((e) => e.flags & 0x2041).map((e) => e.name));
  without('No links', entries.filter((e) => (e.mode & 0o170000) === 0o120000 || LINK.test(e.name)).map((e) => e.name));
  without('No disk images', names.filter((n) => DISK.test(n)));
  without('No unsafe or repeated file names', names.filter((n, i) => /^[/\\]|\\|^[a-z]:|(^|\/)\.\.(\/|$)|\0/i.test(n) || names.findIndex((m) => m.toLowerCase() === n.toLowerCase()) !== i));
  rule('index.html at the top level', names.includes('index.html'), names.includes('index.html') ? 'found' : 'missing');

  // Only unpack once the sizes are known to be sane.
  const nested = names.filter((n) => ARCHIVE.test(n));
  const damaged = [];
  if (small) {
    for (const e of entries) {
      if (e.name.endsWith('/')) continue;
      try {
        const data = e.read();
        files.set(e.name, data);
        const first = data.subarray(0, 8).toString('hex');
        if (ARCHIVE_BYTES.some((b) => first.startsWith(b)) && !nested.includes(e.name)) nested.push(e.name);
      } catch {
        damaged.push(e.name);
      }
    }
  }
  rule('No nested archives', small && nested.length === 0, !small ? 'not unpacked, over a size limit' : nested.length ? few(nested) : 'none');
  rule('Every file unpacks whole', small && damaged.length === 0, !small ? 'not unpacked, over a size limit' : damaged.length ? few(damaged) : `${files.size} files`);
  const home = [...files].filter(([, d]) => /\/home\/[a-z]|\/Users\/[a-z]|[A-Z]:\\Users\\/i.test(d.toString('latin1'))).map(([n]) => n);
  without('No paths from our own machines', home);
  return { results, files };
}
