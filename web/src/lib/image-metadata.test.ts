import { describe, expect, it } from 'vitest';
import { zlibSync } from 'fflate';
import { inspectImageMetadata, parseGenerationParameters, stripImageMetadata, type StripMode } from './image-metadata';
import { demoExif, demoJpeg, demoJumbf, demoPng, demoXmp, encode, fromBase64, joinBytes, makeJpegSegment, makePngChunk } from './image-demos';

const modes: StripMode[] = ['ai-c2pa', 'gps', 'all'];
const webp = fromBase64('UklGRnYAAABXRUJQVlA4IGoAAACQAgCdASoQAAwAAgA0JYgCdDBACIXMDpYadk1wIAD+952Ej9l41XTFpckj2uN9P/U/p1kqsPDzoy85Ja98BBe6jdZRUKmB698KBB6HclWKLmhc5OSgNMVkk6qx9YrU5tafZoJA87delYAA');
const icc = encode('test ICC payload');
const XMP = 'http://ns.adobe.com/xap/1.0/\0';

function lengthField(bytes: Uint8Array, offset: number, little = false) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.length).getUint32(offset, little);
}
function pngParts(bytes: Uint8Array, type: string) {
  const results: Uint8Array[] = [];
  for (let pos = 8; pos < bytes.length;) {
    const length = lengthField(bytes, pos);
    if (new TextDecoder().decode(bytes.subarray(pos + 4, pos + 8)) === type) results.push(bytes.subarray(pos + 8, pos + 8 + length));
    pos += length + 12;
  }
  return results;
}
function jpegScan(bytes: Uint8Array) {
  let pos = 2;
  while (bytes[pos + 1] !== 0xda) pos += 2 + (bytes[pos + 2] << 8) + bytes[pos + 3];
  return bytes.subarray(pos);
}
function withPngParts(bytes: Uint8Array, ...parts: Uint8Array[]) {
  return joinBytes(bytes.subarray(0, 33), ...parts, bytes.subarray(33));
}
function withJpegParts(bytes: Uint8Array, ...parts: Uint8Array[]) {
  return joinBytes(bytes.subarray(0, 20), ...parts, bytes.subarray(20));
}
function riffPart(name: string, payload: Uint8Array) {
  const length = new Uint8Array(4);
  new DataView(length.buffer).setUint32(0, payload.length, true);
  return joinBytes(encode(name), length, payload, new Uint8Array(payload.length % 2));
}
function riff(...parts: Uint8Array[]) {
  const bytes = joinBytes(webp.subarray(0, 12), ...parts);
  new DataView(bytes.buffer).setUint32(4, bytes.length - 8, true);
  return bytes;
}
function webpParts(bytes: Uint8Array, type: string) {
  const results: Uint8Array[] = [];
  for (let pos = 12; pos < bytes.length;) {
    const length = lengthField(bytes, pos + 4, true);
    if (new TextDecoder().decode(bytes.subarray(pos, pos + 4)) === type) results.push(bytes.subarray(pos + 8, pos + 8 + length));
    pos += 8 + length + (length % 2);
  }
  return results;
}

describe('PNG metadata', () => {
  const source = withPngParts(demoPng(), makePngChunk('iCCP', icc));
  it('extracts Automatic1111 settings, compressed ComfyUI prompt, workflow JSON, XMP and C2PA', () => {
    const image = inspectImageMetadata(source);
    expect(image).toMatchObject({ format: 'PNG', width: 192, height: 128 });
    expect(image.signals).toEqual(expect.arrayContaining(['AI Prompt Found', 'C2PA Content Credentials', 'EXIF GPS', 'XMP DigitalSourceType']));
    const parameters = image.entries.find(entry => entry.name === 'parameters')?.text ?? '';
    expect(parseGenerationParameters(parameters)).toEqual({
      positive: 'Blue mountains at dusk, a low sun over layered ridges, archival print',
      negative: 'text, glare, harsh contrast',
      settings: { steps: '24', sampler: 'Euler', 'cfg scale': '7', seed: '18742', model: 'Demo SDXL' },
    });
    expect(JSON.parse(image.entries.find(entry => entry.name === 'prompt')!.text!)[6].inputs.text).toBe('Blue mountains at dusk');
    expect(JSON.parse(image.entries.find(entry => entry.name === 'workflow')!.text!).nodes[0].type).toBe('CLIPTextEncode');
    expect(image.entries.find(entry => entry.name === 'XMP')?.text).toBe(demoXmp);
  });

  it.each(modes)('%s keeps all original compressed IDAT payloads byte-for-byte and validates CRCs', mode => {
    const result = stripImageMetadata(source, mode);
    expect(pngParts(result.bytes, 'IDAT')).toEqual(pngParts(source, 'IDAT'));
    expect(pngParts(result.bytes, 'iCCP')).toEqual([icc]);
    expect(result.bytesRemoved).toBe(source.length - result.bytes.length);
    expect(result.pixelRecompression).toBe(0);
    const inspected = inspectImageMetadata(result.bytes);
    expect(inspected).toMatchObject({ width: 192, height: 128 });
    if (mode === 'gps') {
      expect(result).toMatchObject({ bytesRemoved: 0, chunksStripped: 0, chunksEdited: 1, removedTags: ['EXIF GPS'] });
      const exif = pngParts(result.bytes, 'eXIf')[0];
      expect(exif.slice(124, 180)).toEqual(new Uint8Array(56));
      expect(inspected.entries.find(entry => entry.name === 'EXIF')?.text).toContain('Model: Field Cam');
      expect(inspected.signals).toContain('AI Prompt Found');
      expect(inspected.signals).not.toContain('EXIF GPS');
    } else if (mode === 'ai-c2pa') {
      expect(result.chunksStripped).toBe(5);
      expect(inspected.entries.map(entry => entry.name)).toEqual(['ICC color profile', 'EXIF', 'Copyright']);
      expect(inspected.signals).toEqual(['EXIF GPS']);
    } else {
      expect(result.chunksStripped).toBe(7);
      expect(inspected.entries.map(entry => entry.name)).toEqual(['ICC color profile']);
      expect(pngParts(stripImageMetadata(source, mode, { keepIcc: false }).bytes, 'iCCP')).toEqual([]);
    }
    expect(stripImageMetadata(result.bytes, mode).bytes).toEqual(result.bytes);
  });

  it('removes NovelAI generation markers and associated description/JSON without stripping ordinary author text', () => {
    const input = withPngParts(demoPng(),
      makePngChunk('tEXt', encode('Software\0NovelAI')),
      makePngChunk('tEXt', encode('Description\0A valley under stars')),
      makePngChunk('tEXt', encode('Comment\0{"prompt":"A valley under stars","seed":7284}')),
      makePngChunk('tEXt', encode('Author\0Demo author')),
    );
    expect(inspectImageMetadata(input).entries.find(entry => entry.name === 'Description')?.signals).toContain('AI Prompt Found');
    const { bytes } = stripImageMetadata(input, 'ai-c2pa');
    expect(inspectImageMetadata(bytes).entries.map(entry => entry.name)).toEqual(['Author', 'EXIF', 'Copyright']);
  });

  it('decodes compressed UTF‑8 iTXt and bounds inflated metadata', () => {
    const unicode = '油彩の山 ⛰';
    const image = withPngParts(source,
      makePngChunk('iTXt', joinBytes(encode('Description\0\x01\0ja\0description\0'), zlibSync(encode(unicode)))),
      makePngChunk('zTXt', joinBytes(encode('prompt\0\0'), zlibSync(new Uint8Array(3 * 1024 * 1024)))),
    );
    const entries = inspectImageMetadata(image).entries;
    expect(entries[0]).toMatchObject({ name: 'Description', text: unicode });
    expect(entries[1].issue).toContain('inspection limit');
    expect(inspectImageMetadata(stripImageMetadata(image, 'ai-c2pa').bytes).entries).toContainEqual(entries[0]);
  });
});

describe('JPEG metadata', () => {
  const xmpOther = encode(XMP + '<x:xmpmeta xmp:CreatorTool="Camera editor"/>');
  const credentials2 = joinBytes(Uint8Array.of(0x4a, 0x50, 0, 1, 0, 0, 0, 2), demoJumbf().subarray(0, 8), encode('continuation'));
  const copyright = encode('NoAITell');
  const iptc = joinBytes(Uint8Array.of(0x1c, 2, 116, 0, copyright.length), copyright);
  const source = withJpegParts(demoJpeg(),
    makeJpegSegment(0xe2, joinBytes(encode('ICC_PROFILE\0\x01\x01'), icc)),
    makeJpegSegment(0xe1, xmpOther),
    makeJpegSegment(0xeb, credentials2),
    makeJpegSegment(0xed, iptc),
  );

  it('extracts IPTC, COM, XMP, EXIF camera fields, and JPEG XT C2PA continuations', () => {
    const image = inspectImageMetadata(source);
    expect(image.signals).toEqual(expect.arrayContaining(['XMP DigitalSourceType', 'AI Generator', 'EXIF GPS', 'C2PA Content Credentials']));
    expect(image.entries.filter(entry => entry.name === 'C2PA')).toHaveLength(2);
    expect(image.entries.find(entry => entry.name === 'IPTC')?.text).toBe('Copyright: NoAITell');
    expect(image.entries.find(entry => entry.name === 'Comment')?.text).toBe('Synthetic landscape demo');
    const exif = image.entries.find(entry => entry.name === 'EXIF')?.text;
    for (const value of ['Make: NoAITell', 'Model: Field Cam', 'Software: Demo 1.0', 'DateTime: 2026:01:01 12:00:00']) expect(exif).toContain(value);
  });

  it.each(modes)('%s keeps every byte from SOS through EOI and preserves JFIF and ICC', mode => {
    const input = source.slice();
    const { bytes, bytesRemoved } = stripImageMetadata(input, mode);
    expect(input).toEqual(source);
    expect(bytesRemoved).toBe(source.length - bytes.length);
    expect(jpegScan(bytes)).toEqual(jpegScan(source));
    expect(bytes.slice(0, 20)).toEqual(source.slice(0, 20));
    const inspected = inspectImageMetadata(bytes);
    expect(inspected).toMatchObject({ format: 'JPEG', width: 192, height: 128 });
    expect(inspected.entries.map(entry => entry.name)).toEqual(mode === 'ai-c2pa' ? ['ICC color profile', 'XMP', 'IPTC', 'EXIF']
      : mode === 'gps' ? ['ICC color profile', 'XMP', 'C2PA', 'IPTC', 'EXIF', 'XMP', 'C2PA', 'Comment'] : ['ICC color profile']);
    expect(inspected.signals).not.toContain(mode === 'gps' ? 'EXIF GPS' : 'C2PA Content Credentials');
    if (mode === 'all') expect(inspectImageMetadata(stripImageMetadata(bytes, 'all', { keepIcc: false }).bytes).entries).toEqual([]);
  });

  it('recognizes raw C2PA JUMBF in APP2 and preserves unrelated APP11 in AI-only mode', () => {
    const other = demoJumbf();
    other[16] = 0x7a;
    const jpeg = withJpegParts(demoJpeg(), makeJpegSegment(0xe2, demoJumbf()), makeJpegSegment(0xeb, other));
    expect(inspectImageMetadata(jpeg).entries.filter(entry => entry.name === 'C2PA')).toHaveLength(2);
    expect(inspectImageMetadata(stripImageMetadata(jpeg, 'ai-c2pa').bytes).entries.map(entry => entry.name)).toEqual(['JUMBF', 'EXIF']);
  });

  it('strips an extended XMP group and its primary packet when any member carries AI metadata', () => {
    const guid = 'A123456789012345678901234567890B';
    const header = encode('http://ns.adobe.com/xmp/extension/\0' + guid);
    const input = withJpegParts(source,
      makeJpegSegment(0xe1, encode(XMP + `<x:xmpmeta xmpNote:HasExtendedXMP="${guid}"/>`)),
      makeJpegSegment(0xe1, joinBytes(header, new Uint8Array(8), encode('<rdf:Description>first fragment</rdf:Description>'))),
      makeJpegSegment(0xe1, joinBytes(header, new Uint8Array(8), encode(demoXmp))),
    );
    const result = inspectImageMetadata(stripImageMetadata(input, 'ai-c2pa').bytes);
    expect(result.entries.filter(entry => entry.name === 'XMP').map(entry => entry.text)).toEqual(['<x:xmpmeta xmp:CreatorTool="Camera editor"/>']);
  });

  it('drops malformed EXIF when GPS cannot be safely scrubbed without changing the scan', () => {
    const exif = demoExif();
    new DataView(exif.buffer).setUint32(66, 99999, true);
    const input = withJpegParts(source, makeJpegSegment(0xe1, joinBytes(encode('Exif\0\0'), exif)));
    const output = stripImageMetadata(input, 'gps');
    expect(output).toMatchObject({ chunksStripped: 1, chunksEdited: 1, removedTags: ['Unreadable EXIF', 'EXIF GPS'] });
    expect(jpegScan(output.bytes)).toEqual(jpegScan(source));
  });
});

describe('WebP metadata', () => {
  const pixels = webp.subarray(12);
  const header = Uint8Array.of(0x2c, 0, 0, 0, 15, 0, 0, 11, 0, 0);
  const source = riff(riffPart('VP8X', header), riffPart('ICCP', icc), pixels, riffPart('EXIF', demoExif()),
    riffPart('XMP ', encode(demoXmp)), riffPart('C2PA', demoJumbf()));
  it('inspects both simple and extended WebP', () => {
    expect(inspectImageMetadata(webp)).toEqual({ format: 'WebP', width: 16, height: 12, entries: [], signals: [] });
    expect(inspectImageMetadata(source).signals).toEqual(expect.arrayContaining(['EXIF GPS', 'XMP DigitalSourceType', 'C2PA Content Credentials']));
  });

  it('preserves valid VP8L alpha data and the VP8X alpha flag', () => {
    const lossless = fromBase64('UklGRh4AAABXRUJQVlA4TBEAAAAvA4AAEAdQlob0plCBiOh/AAA=');
    const extended = Uint8Array.of(0x1c, 0, 0, 0, 3, 0, 0, 2, 0, 0);
    const source = riff(riffPart('VP8X', extended), lossless.subarray(12),
      riffPart('EXIF', demoExif()), riffPart('XMP ', encode(demoXmp)));
    const { bytes } = stripImageMetadata(source, 'all');
    expect(bytes[20]).toBe(0x10);
    expect(webpParts(bytes, 'VP8L')).toEqual(webpParts(lossless, 'VP8L'));
    expect(inspectImageMetadata(bytes)).toMatchObject({ width: 4, height: 3 });
  });

  it.each(modes)('%s preserves VP8 bytes, RIFF size, and VP8X ICC/EXIF/XMP flags', mode => {
    const { bytes, bytesRemoved } = stripImageMetadata(source, mode);
    expect(webpParts(bytes, 'VP8 ')).toEqual(webpParts(source, 'VP8 '));
    expect(webpParts(bytes, 'ICCP')).toEqual([icc]);
    expect(lengthField(bytes, 4, true)).toBe(bytes.length - 8);
    expect(bytesRemoved).toBe(source.length - bytes.length);
    expect(bytes[20]).toBe({ 'ai-c2pa': 0x28, gps: 0x2c, all: 0x20 }[mode]);
    expect(inspectImageMetadata(bytes)).toMatchObject({ width: 16, height: 12 });
    if (mode === 'gps') {
      expect(webpParts(bytes, 'EXIF')[0].slice(124, 180)).toEqual(new Uint8Array(56));
      expect(inspectImageMetadata(bytes).signals).not.toContain('EXIF GPS');
    }
    if (mode === 'all') {
      const withoutIcc = stripImageMetadata(source, mode, { keepIcc: false }).bytes;
      expect(withoutIcc[20]).toBe(0);
      expect(webpParts(withoutIcc, 'ICCP')).toEqual([]);
    }
  });
});

it('rejects unsupported, corrupt and truncated files, even in scrub modes', () => {
  expect(() => inspectImageMetadata(encode('unrecognized'))).toThrow(/PNG, JPEG or WebP/);
  const png = demoPng();
  png[41] ^= 1;
  expect(() => stripImageMetadata(png, 'all')).toThrow(/checksum/);
  expect(() => inspectImageMetadata(demoPng().slice(0, -12))).toThrow(/IEND/);
  expect(() => stripImageMetadata(demoJpeg().slice(0, -2), 'gps')).toThrow(/EOI/);
  expect(() => inspectImageMetadata(webp.slice(0, -1))).toThrow(/RIFF size/);
});

it('does not rewrite multi-picture JPEG offsets', () => {
  const input = withJpegParts(demoJpeg(), makeJpegSegment(0xe2, encode('MPF\0')));
  expect(() => stripImageMetadata(input, 'all')).toThrow(/Multi-picture/);
});
