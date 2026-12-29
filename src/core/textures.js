import * as THREE from 'three';
import { createRandom } from './math.js';

export function paint(width, height, seed, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  draw(ctx, width, height, createRandom(seed));
  return canvas;
}

// Per-pixel grain, the cheapest way to get the noisy photo-sourced look of 2004 textures.
export function grain(ctx, w, h, rand, amount) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

// Draws a stamp so that it wraps around the canvas edges and the texture tiles.
export function wrapped(ctx, w, h, x, y, radius, stamp) {
  for (const ox of [-w, 0, w]) {
    for (const oy of [-h, 0, h]) {
      const px = x + ox;
      const py = y + oy;
      if (px + radius < 0 || px - radius > w || py + radius < 0 || py - radius > h) continue;
      ctx.save();
      ctx.translate(px, py);
      stamp(ctx);
      ctx.restore();
    }
  }
}

export function tiledTexture(canvas, anisotropy = 4) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function coverage(data, cutoff, scale) {
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] * scale > cutoff) n++;
  return n / (data.length / 4);
}

// Alpha-tested foliage needs its own mip chain: colours are weighted by alpha (no dark
// fringes) and alpha is rescaled per level so that distant branches do not thin out.
export function cutoutTexture(canvas, cutoff = 0.5) {
  let w = canvas.width;
  let h = canvas.height;
  // DataTexture has no flipY for raw levels, so rows are flipped here to keep v = 1 at the top.
  const img = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const src = new Uint8Array(img.length);
  for (let y = 0; y < h; y++) src.set(img.subarray(y * w * 4, (y + 1) * w * 4), (h - 1 - y) * w * 4);
  const avg = [0, 0, 0];
  let total = 0;
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3];
    for (let c = 0; c < 3; c++) avg[c] += src[i + c] * a;
    total += a;
  }
  for (let c = 0; c < 3; c++) avg[c] /= total || 1;

  let level = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3] / 255;
    for (let c = 0; c < 3; c++) level[i + c] = avg[c] + (src[i + c] - avg[c]) * Math.min(1, a * 1.5);
    level[i + 3] = src[i + 3];
  }

  const target = coverage(level, cutoff * 255, 1);
  const mipmaps = [{ data: level, width: w, height: h }];
  let raw = level;
  while (w > 1 || h > 1) {
    const nw = Math.max(1, w >> 1);
    const nh = Math.max(1, h >> 1);
    const next = new Uint8Array(nw * nh * 4);
    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        let r = 0, g = 0, b = 0, a = 0, k = 0;
        for (let j = 0; j < 2; j++) {
          for (let i = 0; i < 2; i++) {
            const o = (Math.min(h - 1, y * 2 + j) * w + Math.min(w - 1, x * 2 + i)) * 4;
            const wt = raw[o + 3] + 1;
            r += raw[o] * wt; g += raw[o + 1] * wt; b += raw[o + 2] * wt;
            a += raw[o + 3];
            k += wt;
          }
        }
        const o = (y * nw + x) * 4;
        next[o] = r / k; next[o + 1] = g / k; next[o + 2] = b / k; next[o + 3] = a / 4;
      }
    }
    raw = next;
    w = nw;
    h = nh;

    let lo = 0.5;
    let hi = 8;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      if (coverage(next, cutoff * 255, mid) < target) lo = mid; else hi = mid;
    }
    const scaled = next.slice();
    for (let i = 3; i < scaled.length; i += 4) scaled[i] = Math.min(255, scaled[i] * hi);
    mipmaps.push({ data: scaled, width: w, height: h });
  }

  const tex = new THREE.DataTexture(mipmaps[0].data, canvas.width, canvas.height);
  tex.mipmaps = mipmaps;
  tex.generateMipmaps = false;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}
