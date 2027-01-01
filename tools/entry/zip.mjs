// A small ZIP writer and reader, so the entry needs no extra packages. Writes stored or Deflate
// entries only. The same files always give the same bytes, since the jam fingerprints the ZIP.
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';

const DATE = ((2027 - 1980) << 9) | (1 << 5) | 1; // January 1, 2027, the same for every file
const UTF8 = 0x800;

/** files: [{ name, data }]. Returns the whole ZIP as a Buffer. */
export function writeZip(files) {
  const parts = [];
  const central = [];
  let at = 0;
  for (const { name, data } of [...files].sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = Buffer.from(name, 'utf8');
    const small = deflateRawSync(data, { level: 9 });
    const deflate = small.length < data.length;
    const body = deflate ? small : data;
    const shared = Buffer.alloc(26); // the fields both headers have in common
    shared.writeUInt16LE(20, 0);
    shared.writeUInt16LE(UTF8, 2);
    shared.writeUInt16LE(deflate ? 8 : 0, 4);
    shared.writeUInt16LE(0, 6);
    shared.writeUInt16LE(DATE, 8);
    shared.writeUInt32LE(crc32(data), 10);
    shared.writeUInt32LE(body.length, 14);
    shared.writeUInt32LE(data.length, 18);
    shared.writeUInt16LE(path.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), shared, path, body);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE((0o100644 << 16) >>> 0, 6); // a plain file
    tail.writeUInt32LE(at, 10);
    central.push(Buffer.from('PK\x01\x02\x14\x03', 'latin1'), shared, tail, path);
    at += 30 + path.length + body.length;
  }
  const list = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, end]);
}

/** Lists what a ZIP says it holds. Nothing is unpacked until read() is called on an entry. */
export function readZip(zip) {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('not a ZIP file');
  const count = zip.readUInt16LE(end + 10);
  let p = zip.readUInt32LE(end + 16);
  if (count === 0xffff || p === 0xffffffff) throw new Error('uses ZIP64, which a standard ZIP of this size does not need');
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) throw new Error(`broken file list at entry ${i + 1}`);
    const nameLength = zip.readUInt16LE(p + 28);
    const entry = {
      name: zip.toString('utf8', p + 46, p + 46 + nameLength),
      flags: zip.readUInt16LE(p + 8),
      method: zip.readUInt16LE(p + 10),
      crc: zip.readUInt32LE(p + 16),
      packed: zip.readUInt32LE(p + 20),
      size: zip.readUInt32LE(p + 24),
      mode: zip.readUInt32LE(p + 38) >>> 16,
    };
    const local = zip.readUInt32LE(p + 42);
    entry.read = () => {
      const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const body = zip.subarray(start, start + entry.packed);
      // Never unpack more than the list promised.
      const data = entry.method === 8 ? inflateRawSync(body, { maxOutputLength: entry.size + 1 }) : Buffer.from(body);
      if (data.length !== entry.size) throw new Error(`${entry.name} is not the size it claims`);
      if (crc32(data) !== entry.crc) throw new Error(`${entry.name} is damaged`);
      return data;
    };
    entries.push(entry);
    p += 46 + nameLength + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  return entries;
}
