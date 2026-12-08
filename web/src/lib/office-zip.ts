import { unzipSync } from 'fflate';

const MAX_EXPANDED_BYTES = 24 * 1024 * 1024;

export function readOfficeZip(bytes: Uint8Array) {
  let expanded = 0;
  let entries = 0;
  const names = new Set<string>();
  return unzipSync(bytes, { filter: file => {
    if (!file.name || file.name === '__proto__' || file.name.startsWith('/') ||
      file.name.includes('\\') || file.name.split('/').includes('..') || names.has(file.name)) {
      throw new Error('The Office archive contains invalid part names.');
    }
    names.add(file.name);
    expanded += Math.max(file.originalSize, file.compression === 0 ? file.size : 0);
    if (++entries > 3000 || expanded > MAX_EXPANDED_BYTES) throw new Error('This Office archive exceeds the local expansion limit.');
    return true;
  } });
}
