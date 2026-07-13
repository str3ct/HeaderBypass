#!/usr/bin/env node
/* HeaderBypass — icon generator (no deps). Emits icons/icon{16,32,48,128}.png
 * Design: rounded tile with an indigo→violet diagonal gradient and a white
 * "bypass" glyph — a broken vertical wall with a horizontal arrow passing
 * through the gap. Reproduces icons/icon.svg (the canonical source) with 4×
 * supersampled anti-aliasing so `node scripts/gen-icons.js` regenerates the
 * shipped icons with zero external dependencies. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// --- CRC32 (PNG chunk checksums) -------------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

// --- geometry (fractions of the tile, mirrored from icon.svg viewBox 128) ---
const C0 = [0x4f, 0x46, 0xe5]; // #4f46e5 indigo (gradient start, top-left)
const C1 = [0x7c, 0x3a, 0xed]; // #7c3aed violet (gradient end, bottom-right)
const TILE_RAD = 28 / 128;     // tile corner radius

function inRoundRect(px, py, x0, y0, x1, y1, rad) {
  const cx = Math.max(x0 + rad, Math.min(x1 - rad, px));
  const cy = Math.max(y0 + rad, Math.min(y1 - rad, py));
  return Math.hypot(px - cx, py - cy) <= rad;
}
function inTri(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}
// the white bypass glyph, in normalized [0,1] tile coordinates
function inGlyph(u, v) {
  if (inRoundRect(u, v, 0.4375, 0.171875, 0.5625, 0.375, 0.0625)) return true;   // wall top
  if (inRoundRect(u, v, 0.4375, 0.625, 0.5625, 0.828125, 0.0625)) return true;   // wall bottom
  if (u >= 0.125 && u <= 0.65625 && v >= 0.4296875 && v <= 0.5703125) return true; // arrow shaft
  if (inTri(u, v, 0.65625, 0.3359375, 0.875, 0.5, 0.65625, 0.6640625)) return true; // arrowhead
  return false;
}

function makePNG(size) {
  const SS = 4;              // supersample factor
  const S = size * SS;
  const acc = new Float64Array(size * size * 4); // summed r,g,b,coverage

  for (let sy = 0; sy < S; sy++) {
    for (let sx = 0; sx < S; sx++) {
      const u = (sx + 0.5) / S;
      const v = (sy + 0.5) / S;
      // rounded-rect silhouette
      const cx = Math.max(TILE_RAD, Math.min(1 - TILE_RAD, u));
      const cy = Math.max(TILE_RAD, Math.min(1 - TILE_RAD, v));
      if (Math.hypot(u - cx, v - cy) > TILE_RAD) continue;
      // colour: white glyph, else 135° gradient
      let r, g, b;
      if (inGlyph(u, v)) {
        r = g = b = 255;
      } else {
        const t = (u + v) / 2;
        r = C0[0] + (C1[0] - C0[0]) * t;
        g = C0[1] + (C1[1] - C0[1]) * t;
        b = C0[2] + (C1[2] - C0[2]) * t;
      }
      const o = (Math.floor(sy / SS) * size + Math.floor(sx / SS)) * 4;
      acc[o] += r; acc[o + 1] += g; acc[o + 2] += b; acc[o + 3] += 1;
    }
  }

  const n = SS * SS;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  let p = 0;
  for (let y = 0; y < size; y++) {
    raw[p++] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const cov = acc[o + 3];        // covered sub-samples (0..n)
      const r = cov ? acc[o] / cov : 0;
      const g = cov ? acc[o + 1] / cov : 0;
      const b = cov ? acc[o + 2] / cov : 0;
      raw[p++] = Math.round(r);
      raw[p++] = Math.round(g);
      raw[p++] = Math.round(b);
      raw[p++] = Math.round((cov / n) * 255);
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const idat = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const outDir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(outDir, { recursive: true });
[16, 32, 48, 128].forEach((s) => {
  const file = path.join(outDir, `icon${s}.png`);
  fs.writeFileSync(file, makePNG(s));
  console.log('wrote', path.relative(path.join(__dirname, '..'), file));
});
