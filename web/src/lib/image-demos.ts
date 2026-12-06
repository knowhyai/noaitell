import { zlibSync } from 'fflate';
import { pngCrc } from './image-metadata';
import { jpegPixels, pngPixels } from './image-demo-pixels';

const encoder = new TextEncoder();
export const encode = (text: string) => encoder.encode(text);
export const fromBase64 = (text: string) => Uint8Array.from(atob(text), character => character.charCodeAt(0));

export function joinBytes(...parts: Uint8Array[]) {
  const bytes = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}

export function makePngChunk(type: string, payload: Uint8Array) {
  const bytes = new Uint8Array(12 + payload.length);
  const data = new DataView(bytes.buffer);
  data.setUint32(0, payload.length);
  bytes.set(encode(type), 4);
  bytes.set(payload, 8);
  data.setUint32(8 + payload.length, pngCrc(bytes.subarray(4, bytes.length - 4)));
  return bytes;
}

export function makeJpegSegment(marker: number, payload: Uint8Array) {
  const size = payload.length + 2;
  return joinBytes(Uint8Array.of(0xff, marker, size >> 8, size & 255), payload);
}

function box(type: string, payload: Uint8Array) {
  const header = new Uint8Array(8);
  new DataView(header.buffer).setUint32(0, payload.length + 8);
  header.set(encode(type), 4);
  return joinBytes(header, payload);
}

export function demoJumbf() {
  const uuid = Uint8Array.of(0x63, 0x32, 0x70, 0x61, 0x00, 0x11, 0x00, 0x10,
    0x80, 0x00, 0x00, 0xaa, 0x00, 0x38, 0x9b, 0x71);
  // A container example without a signed manifest.
  return box('jumb', box('jumd', joinBytes(uuid, Uint8Array.of(3), encode('c2pa\0'))));
}

export function demoExif(little = true) {
  const bytes = new Uint8Array(204);
  const output = new DataView(bytes.buffer);
  const u16 = (offset: number, n: number) => output.setUint16(offset, n, little);
  const u32 = (offset: number, n: number) => output.setUint32(offset, n, little);
  bytes.set(encode(little ? 'II' : 'MM'));
  u16(2, 42);
  u32(4, 8);

  function field(offset: number, tag: number, type: number, count: number, value: number | string) {
    u16(offset, tag);
    u16(offset + 2, type);
    u32(offset + 4, count);
    if (typeof value === 'string') bytes.set(encode(value), offset + 8);
    else u32(offset + 8, value);
  }

  u16(8, 5);
  field(10, 0x010f, 2, 9, 76);
  field(22, 0x0110, 2, 10, 85);
  field(34, 0x0131, 2, 9, 95);
  field(46, 0x0132, 2, 20, 104);
  field(58, 0x8825, 4, 1, 124);
  bytes.set(encode('NoAITell\0Field Cam\0Demo 1.0\0' + '2026:01:01 12:00:00\0'), 76);

  u16(124, 2);
  field(126, 1, 2, 2, 'N\0');
  field(138, 2, 5, 3, 156);
  for (let i = 0; i < 3; i++) {
    u32(156 + i * 8, [37, 48, 11][i]);
    u32(160 + i * 8, 1);
  }
  return bytes;
}

export const demoXmp = '<x:xmpmeta xmlns:x="adobe:ns:meta/">'
  + '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
  + '<rdf:Description xmlns:iptc="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:xmp="http://ns.adobe.com/xap/1.0/"'
  + ' iptc:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" xmp:CreatorTool="Adobe Firefly"/>'
  + '</rdf:RDF></x:xmpmeta>';

export function demoPng() {
  const pixels = fromBase64(pngPixels);
  const parameters = 'Blue mountains at dusk, a low sun over layered ridges, archival print\nNegative prompt: text, glare, harsh contrast\nSteps: 24, Sampler: Euler, CFG scale: 7, Seed: 18742, Model: Demo SDXL';
  const prompt = { 6: { class_type: 'CLIPTextEncode', inputs: { text: 'Blue mountains at dusk' } } };
  const workflow = { nodes: [{ id: 6, type: 'CLIPTextEncode', widgets_values: ['Blue mountains at dusk'] }], links: [] };
  return joinBytes(
    pixels.subarray(0, 33),
    makePngChunk('tEXt', encode('parameters\0' + parameters)),
    makePngChunk('zTXt', joinBytes(encode('prompt\0\0'), zlibSync(encode(JSON.stringify(prompt))))),
    makePngChunk('iTXt', encode('workflow\0\0\0\0\0' + JSON.stringify(workflow))),
    makePngChunk('iTXt', encode('XML:com.adobe.xmp\0\0\0\0\0' + demoXmp)),
    makePngChunk('eXIf', demoExif()),
    makePngChunk('caBX', demoJumbf()),
    makePngChunk('tEXt', encode('Copyright\0NoAITell demo')),
    pixels.subarray(33),
  );
}

export function demoJpeg() {
  const pixels = fromBase64(jpegPixels);
  return joinBytes(
    pixels.subarray(0, 20), // Keep JFIF as the first marker after SOI.
    makeJpegSegment(0xe1, joinBytes(encode('Exif\0\0'), demoExif(false))),
    makeJpegSegment(0xe1, encode('http://ns.adobe.com/xap/1.0/\0' + demoXmp)),
    makeJpegSegment(0xeb, joinBytes(Uint8Array.of(0x4a, 0x50, 0, 1, 0, 0, 0, 1), demoJumbf())),
    makeJpegSegment(0xfe, encode('Synthetic landscape demo')),
    pixels.subarray(20),
  );
}
