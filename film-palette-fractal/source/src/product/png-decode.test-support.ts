import { unzlibSync } from "fflate";

import type { FilmPixels } from "./film-palette";

/**
 * Minimal PNG reader for tests: 8-bit greyscale, RGB, or RGBA, non-interlaced.
 * The browser decodes frames with createImageBitmap; Node has no decoder, so
 * the real-frame tests read `test-frames/` through this instead.
 */
export function decodePng(bytes: Uint8Array): FilmPixels {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  const idat: Uint8Array[] = [];

  while (offset < bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      const depth = body[8];
      colorType = body[9]!;
      const interlace = body[12];
      if (depth !== 8 || interlace !== 0 || ![0, 2, 6].includes(colorType)) {
        throw new Error(`Unsupported PNG: depth ${depth}, colour ${colorType}, interlace ${interlace}.`);
      }
    } else if (type === "IDAT") {
      idat.push(body);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }

  const joined = new Uint8Array(idat.reduce((sum, part) => sum + part.length, 0));
  let cursor = 0;
  for (const part of idat) {
    joined.set(part, cursor);
    cursor += part.length;
  }
  const raw = unzlibSync(joined);
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const stride = width * channels;
  const rows = new Uint8Array(height * stride);

  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)]!;
    const source = y * (stride + 1) + 1;
    const target = y * stride;
    for (let x = 0; x < stride; x += 1) {
      const value = raw[source + x]!;
      const left = x >= channels ? rows[target + x - channels]! : 0;
      const up = y > 0 ? rows[target - stride + x]! : 0;
      const upLeft = y > 0 && x >= channels ? rows[target - stride + x - channels]! : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        predicted = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      }
      rows[target + x] = (value + predicted) & 255;
    }
  }

  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    const s = i * channels;
    data[i * 4] = rows[s]!;
    data[i * 4 + 1] = rows[channels === 1 ? s : s + 1]!;
    data[i * 4 + 2] = rows[channels === 1 ? s : s + 2]!;
    data[i * 4 + 3] = channels === 4 ? rows[s + 3]! : 255;
  }
  return { data, height, width };
}
