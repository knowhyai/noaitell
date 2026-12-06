const decoder = new TextDecoder();
const cameraTags = new Map([[0x010f, 'Make'], [0x0110, 'Model'], [0x0131, 'Software'],
  [0x0132, 'DateTime'], [0x9003, 'DateTimeOriginal']]);
const typeSizes = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];

export function inspectExif(payload: Uint8Array, scrub = false) {
  const camera: Record<string, string> = {};
  const start = decoder.decode(payload.subarray(0, 6)) === 'Exif\0\0' ? 6 : 0;
  const data = new DataView(payload.buffer, payload.byteOffset + start, payload.length - start);
  const little = data.byteLength >= 8 && data.getUint16(0) === 0x4949;
  const u16 = (offset: number) => data.getUint16(offset, little);
  const u32 = (offset: number) => data.getUint32(offset, little);
  const safe: [number, number][] = [[0, 8]];
  const privateRanges: [number, number][] = [];
  const gps = new Map<number, number[]>();
  const visited = new Set<number>();
  let hasGps = false;

  function directory(offset: number) {
    if (offset < 8 || offset + 2 > data.byteLength) throw new Error('Invalid EXIF directory');
    const entries = u16(offset);
    const next = offset + 2 + entries * 12;
    if (next + 4 > data.byteLength) throw new Error('Truncated EXIF directory');
    return { entries, next };
  }

  function value(entry: number) {
    const type = u16(entry + 2);
    const size = typeSizes[type] * u32(entry + 4);
    if (!size) throw new Error('Invalid EXIF field type or size');
    const offset = size <= 4 ? entry + 8 : u32(entry + 8);
    if (offset < 8 || offset + size > data.byteLength) throw new Error('Invalid EXIF field offset');
    return { offset, size, type };
  }

  function walk(offset: number) {
    if (!offset) return;
    if (visited.has(offset) || visited.size >= 32) throw new Error('Invalid EXIF directory chain');
    visited.add(offset);
    const { entries, next } = directory(offset);
    safe.push([offset, next + 4]);
    let thumbnail = 0, thumbnailSize = 0;
    for (let i = 0; i < entries; i++) {
      const entry = offset + 2 + i * 12;
      const tag = u16(entry);
      if (tag === 0x8825) {
        hasGps = true;
        const pointers = gps.get(offset) ?? [];
        pointers.push(entry);
        gps.set(offset, pointers);
        continue;
      }
      const name = cameraTags.get(tag);
      if (name || scrub) {
        const field = value(entry);
        if (field.size > 4) safe.push([field.offset, field.offset + field.size]);
        if (name && field.type === 2) {
          camera[name] = decoder.decode(payload.subarray(start + field.offset, start + field.offset + Math.min(field.size, 4096))).split('\0')[0].trim();
        }
      }
      if (tag === 0x8769 || tag === 0xa005) walk(u32(entry + 8));
      if (tag === 0x0201) thumbnail = u32(entry + 8);
      if (tag === 0x0202) thumbnailSize = u32(entry + 8);
    }
    if (thumbnail && thumbnailSize) safe.push([thumbnail, thumbnail + thumbnailSize]);
    walk(u32(next));
  }

  try {
    if (data.byteLength < 8 || (!little && data.getUint16(0) !== 0x4d4d) || u16(2) !== 42) {
      throw new Error('Invalid EXIF TIFF header');
    }
    walk(u32(4));
    if (!hasGps || !scrub) return { camera, hasGps, cleaned: payload };
    for (const pointers of gps.values()) {
      for (const entry of pointers) {
        if (u16(entry + 2) !== 4 || u32(entry + 4) !== 1) throw new Error('Invalid GPS pointer');
        const offset = u32(entry + 8);
        const { entries, next } = directory(offset);
        if (u32(next)) throw new Error('Unexpected chained GPS directory');
        privateRanges.push([offset, next + 4]);
        for (let i = 0; i < entries; i++) {
          const field = value(offset + 2 + i * 12);
          if (field.size > 4) privateRanges.push([field.offset, field.offset + field.size]);
        }
      }
    }
    if (privateRanges.some(([lo, hi]) => safe.some(([begin, end]) => lo < end && hi > begin))) {
      throw new Error('GPS fields overlap non-GPS data');
    }
    const cleaned = payload.slice();
    const tiff = cleaned.subarray(start);
    const output = new DataView(tiff.buffer, tiff.byteOffset, tiff.length);
    for (const [lo, hi] of privateRanges) tiff.fill(0, lo, hi);
    for (const [offset, pointers] of gps) {
      const { entries, next } = directory(offset);
      let write = offset + 2;
      for (let read = write; read < next; read += 12) {
        if (pointers.includes(read)) continue;
        tiff.copyWithin(write, read, read + 12);
        write += 12;
      }
      output.setUint16(offset, entries - pointers.length, little);
      output.setUint32(write, u32(next), little);
      tiff.fill(0, write + 4, next + 4);
    }
    return { camera, hasGps, cleaned };
  } catch {
    // A malformed EXIF block cannot be safely certified free of GPS.
    return { camera, hasGps, cleaned: scrub ? null : payload, malformed: true };
  }
}
