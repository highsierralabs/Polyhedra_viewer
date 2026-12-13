// png: reads a PNG file's header and pixels with node:zlib only. Owner: T00
// (plans/T00-foundation.md, M2). For the save-still case: no image library is installed.
// Copied from Synthwave_Fractal_Viewer_E tests/browser/lib/png.mjs.
//
// USAGE:  import { isPng, pngSize, readPng } from '../lib/png.mjs';
//         isPng(bytes)    the 8-byte signature is there
//         pngSize(bytes)  { width, height } from IHDR, or null
//         readPng(bytes)  { width, height, bitDepth, colorType, pixels } with pixels RGBA,
//                         8 bits a channel, rows top to bottom. Reads bit depth 8, colour
//                         types 0 (grey), 2 (RGB), 4 (grey + alpha), 6 (RGBA), not
//                         interlaced, every filter type. Throws on anything else.

import { inflateSync } from 'node:zlib';

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export const isPng = (bytes) => bytes.length >= 8 && SIGNATURE.every((b, i) => bytes[i] === b);

function chunks(bytes) {
  const out = [];
  let at = 8;
  while (at + 8 <= bytes.length) {
    const len = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    out.push({ type, data: bytes.subarray(at + 8, at + 8 + len) });
    at += 12 + len;
    if (type === 'IEND') break;
  }
  return out;
}

export function pngSize(bytes) {
  if (!isPng(bytes)) return null;
  const ihdr = chunks(bytes).find((c) => c.type === 'IHDR');
  return ihdr ? { width: ihdr.data.readUInt32BE(0), height: ihdr.data.readUInt32BE(4) } : null;
}

const CHANNELS = { 0: 1, 2: 3, 4: 2, 6: 4 };

export function readPng(input) {
  const bytes = Buffer.from(input);
  if (!isPng(bytes)) throw new Error('not a PNG');
  const list = chunks(bytes);
  const ihdr = list.find((c) => c.type === 'IHDR');
  if (!ihdr) throw new Error('no IHDR');
  const width = ihdr.data.readUInt32BE(0);
  const height = ihdr.data.readUInt32BE(4);
  const bitDepth = ihdr.data[8];
  const colorType = ihdr.data[9];
  const interlace = ihdr.data[12];
  const channels = CHANNELS[colorType];
  if (bitDepth !== 8 || !channels || interlace !== 0) throw new Error(`unsupported PNG: depth ${bitDepth}, colour type ${colorType}, interlace ${interlace}`);
  const raw = inflateSync(Buffer.concat(list.filter((c) => c.type === 'IDAT').map((c) => c.data)));
  const stride = width * channels;
  if (raw.length < height * (stride + 1)) throw new Error('PNG data too short');
  const cur = new Uint8Array(stride);
  const prev = new Uint8Array(stride);
  const pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? cur[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let pred;
      if (filter === 0) pred = 0;
      else if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else throw new Error(`bad filter ${filter} in row ${y}`);
      cur[i] = (row[i] + pred) & 255;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const s = x * channels;
      if (channels >= 3) {
        pixels[o] = cur[s];
        pixels[o + 1] = cur[s + 1];
        pixels[o + 2] = cur[s + 2];
        pixels[o + 3] = channels === 4 ? cur[s + 3] : 255;
      } else {
        pixels[o] = pixels[o + 1] = pixels[o + 2] = cur[s];
        pixels[o + 3] = channels === 2 ? cur[s + 1] : 255;
      }
    }
    prev.set(cur);
  }
  return { width, height, bitDepth, colorType, pixels };
}
