import { cutoutTexture, grain, paint, tiledTexture, wrapped } from '../core/textures.js';

const rgba = (r, g, b, a) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

function blotches(ctx, w, h, rand, count, [min, max], colors, alpha) {
  for (let i = 0; i < count; i++) {
    const r = min + rand() * (max - min);
    const c = colors[(rand() * colors.length) | 0];
    const a = alpha * (0.4 + rand() * 0.6);
    wrapped(ctx, w, h, rand() * w, rand() * h, r, (g) => {
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
      grad.addColorStop(0, rgba(...c, a));
      grad.addColorStop(1, rgba(...c, 0));
      g.fillStyle = grad;
      g.fillRect(-r, -r, r * 2, r * 2);
    });
  }
}

function bark(base, dark, light, seed, { cracks = 90, moss = 0 } = {}) {
  return tiledTexture(paint(128, 256, seed, (ctx, w, h, rand) => {
    ctx.fillStyle = rgba(...base, 1);
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, rand, 40, [10, 40], [dark, light], 0.35);
    for (let i = 0; i < cracks; i++) {
      const len = 14 + rand() * 60;
      const lean = (rand() - 0.5) * 8;
      const width = 1 + rand() * 3.5;
      const strong = 0.35 + rand() * 0.5;
      wrapped(ctx, w, h, rand() * w, rand() * h, len, (g) => {
        for (const [c, o, a] of [[light, width, strong * 0.5], [dark, 0, strong]]) {
          g.strokeStyle = rgba(...c, a);
          g.lineWidth = width;
          g.beginPath();
          g.moveTo(o, -len / 2);
          g.quadraticCurveTo(o + lean, 0, o - lean * 0.4, len / 2);
          g.stroke();
        }
      });
    }
    if (moss) blotches(ctx, w, h, rand, moss, [6, 26], [[58, 68, 40], [44, 54, 34]], 0.6);
    grain(ctx, w, h, rand, 34);
  }), 4);
}

function birchBark() {
  return tiledTexture(paint(128, 256, 31, (ctx, w, h, rand) => {
    ctx.fillStyle = '#a7a59d';
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, rand, 50, [10, 44], [[128, 126, 122], [196, 194, 186], [104, 100, 96]], 0.4);
    for (let i = 0; i < 90; i++) {
      const len = 5 + rand() * 26;
      wrapped(ctx, w, h, rand() * w, rand() * h, len, (g) => {
        g.fillStyle = rgba(26, 24, 24, 0.5 + rand() * 0.4);
        g.beginPath();
        g.ellipse(0, 0, len / 2, 0.8 + rand() * 1.8, 0, 0, Math.PI * 2);
        g.fill();
      });
    }
    for (let i = 0; i < 6; i++) {
      wrapped(ctx, w, h, rand() * w, rand() * h, 24, (g) => {
        g.fillStyle = 'rgba(22,20,20,0.85)';
        g.beginPath();
        g.ellipse(0, 0, 9 + rand() * 8, 5 + rand() * 6, 0, 0, Math.PI * 2);
        g.fill();
      });
    }
    grain(ctx, w, h, rand, 26);
  }), 4);
}

// Spruce branch: the trunk is on the left, the tip on the right.
function firBranch() {
  return cutoutTexture(paint(512, 256, 41, (ctx, w, h, rand) => {
    ctx.lineCap = 'round';
    const mid = h * 0.5;
    const needles = (x0, y0, x1, y1, size, light) => {
      const n = Math.hypot(x1 - x0, y1 - y0) / 0.9;
      const along = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const a = along + (rand() > 0.5 ? 1 : -1) * (0.35 + rand() * 0.75);
        const l = size * (0.55 + rand() * 0.65) * (1 - t * 0.4);
        const k = light * (0.5 + rand() * 0.75);
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t;
        ctx.strokeStyle = rgba(58 * k, 68 * k, 52 * k, 1);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        ctx.stroke();
      }
    };
    const shoot = (x0, y0, x1, y1, size, light) => {
      ctx.strokeStyle = '#2b231b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      needles(x0, y0, x1, y1, size, light);
    };
    const count = 34;
    for (let i = 0; i < count; i++) {
      if (rand() < 0.14) continue;
      const t = 0.04 + (i / count) * 0.92;
      const side = i % 2 ? 1 : -1;
      const len = h * 0.46 * (1 - t * 0.74) * (0.55 + rand() * 0.55);
      const x0 = w * t;
      const lean = 0.65 + rand() * 0.55;
      const x1 = x0 + len * lean;
      const y1 = mid + side * len;
      const light = 0.7 + rand() * 0.45;
      shoot(x0, mid, x1, y1, 10, light);
      for (const f of [0.35, 0.6]) {
        const sx = x0 + (x1 - x0) * f;
        const sy = mid + (y1 - mid) * f;
        shoot(sx, sy, sx + len * 0.42, sy + side * len * 0.06 * (rand() - 0.3), 8, light);
      }
    }
    ctx.strokeStyle = '#33291f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(w * 0.94, mid);
    ctx.stroke();
    needles(w * 0.06, mid, w * 0.98, mid, 13, 0.95);
  }), 0.42);
}

// Bare twigs: they grow from the left edge.
function twigs() {
  return cutoutTexture(paint(256, 256, 53, (ctx, w, h, rand) => {
    ctx.lineCap = 'round';
    const grow = (x, y, angle, length, width, depth) => {
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        angle += (rand() - 0.5) * 0.5;
        const nx = x + Math.cos(angle) * (length / steps);
        const ny = y + Math.sin(angle) * (length / steps);
        const k = 0.7 + rand() * 0.5;
        ctx.strokeStyle = rgba(66 * k, 60 * k, 55 * k, 1);
        ctx.lineWidth = Math.max(1.5, width * (1 - (i / steps) * 0.35));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(nx, ny);
        ctx.stroke();
        x = nx;
        y = ny;
        if (depth > 0) {
          const side = rand() > 0.5 ? 1 : -1;
          grow(x, y, angle + side * (0.45 + rand() * 0.6), length * (0.45 + rand() * 0.2), width * 0.6, depth - 1);
        }
      }
    };
    grow(0, h * 0.5, 0, w * 0.78, 7, 3);
    grow(0, h * 0.5, -0.45, w * 0.6, 5, 2);
    grow(0, h * 0.5, 0.45, w * 0.6, 5, 2);
  }), 0.4);
}

function grassTuft() {
  return cutoutTexture(paint(256, 256, 61, (ctx, w, h, rand) => {
    ctx.lineCap = 'round';
    for (let i = 0; i < 130; i++) {
      const x = w * (0.22 + rand() * 0.56);
      const top = h * (0.06 + rand() * 0.6);
      const lean = (x - w / 2) * (0.5 + rand() * 0.9) + (rand() - 0.5) * 60;
      const k = 0.5 + rand() * 0.65;
      ctx.strokeStyle = rand() > 0.4 ? rgba(104 * k, 98 * k, 70 * k, 1) : rgba(68 * k, 76 * k, 54 * k, 1);
      ctx.lineWidth = 1.3 + rand() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.quadraticCurveTo(x + lean * 0.25, (h + top) / 2, x + lean, top);
      ctx.stroke();
    }
  }), 0.45);
}

function fern() {
  return cutoutTexture(paint(256, 96, 67, (ctx, w, h, rand) => {
    const mid = h / 2;
    ctx.strokeStyle = '#4a3f2c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, mid);
    ctx.lineTo(w * 0.97, mid);
    ctx.stroke();
    for (let i = 0; i < 34; i++) {
      const t = 0.1 + (i / 34) * 0.87;
      for (const side of [-1, 1]) {
        const len = h * 0.47 * Math.sin(Math.min(1, t * 2.4) * Math.PI * 0.5) * (1.04 - t) * (0.8 + rand() * 0.4);
        const k = 0.6 + rand() * 0.6;
        ctx.fillStyle = rand() > 0.35 ? rgba(92 * k, 76 * k, 46 * k, 1) : rgba(66 * k, 70 * k, 44 * k, 1);
        ctx.save();
        ctx.translate(w * t, mid);
        ctx.rotate(side * (1.15 - t * 0.25));
        ctx.beginPath();
        ctx.ellipse(len / 2, 0, len / 2, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }), 0.45);
}

function litter() {
  return tiledTexture(paint(256, 256, 71, (ctx, w, h, rand) => {
    ctx.fillStyle = '#4b4337';
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, rand, 90, [14, 60], [[42, 36, 30], [92, 80, 62], [60, 56, 42]], 0.5);
    for (let i = 0; i < 1100; i++) {
      const k = 0.5 + rand() * 0.85;
      const tone = rand();
      const c = tone > 0.6 ? [122, 98, 66] : tone > 0.25 ? [88, 78, 62] : [52, 44, 38];
      const size = 2 + rand() * 4.5;
      wrapped(ctx, w, h, rand() * w, rand() * h, 8, (g) => {
        g.rotate(rand() * Math.PI);
        g.fillStyle = rgba(c[0] * k, c[1] * k, c[2] * k, 0.85);
        g.beginPath();
        g.ellipse(0, 0, size, size * 0.45, 0, 0, Math.PI * 2);
        g.fill();
      });
    }
    for (let i = 0; i < 240; i++) {
      const len = 5 + rand() * 16;
      wrapped(ctx, w, h, rand() * w, rand() * h, len, (g) => {
        g.rotate(rand() * Math.PI);
        g.fillStyle = rand() > 0.5 ? 'rgba(24,20,17,0.8)' : 'rgba(132,116,92,0.6)';
        g.fillRect(-len / 2, 0, len, 1.2);
      });
    }
    grain(ctx, w, h, rand, 26);
  }), 8);
}

function moss() {
  return tiledTexture(paint(256, 256, 73, (ctx, w, h, rand) => {
    ctx.fillStyle = '#3f4432';
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, rand, 120, [10, 46], [[34, 38, 28], [78, 82, 54], [70, 62, 46]], 0.5);
    for (let i = 0; i < 2600; i++) {
      const k = 0.55 + rand() * 0.75;
      const len = 4 + rand() * 8;
      wrapped(ctx, w, h, rand() * w, rand() * h, len, (g) => {
        g.rotate(-Math.PI / 2 + (rand() - 0.5) * 1.6);
        g.fillStyle = rgba(84 * k, 88 * k, 58 * k, 0.6);
        g.fillRect(0, 0, len, 1.3);
      });
    }
    grain(ctx, w, h, rand, 24);
  }), 8);
}

function dirt() {
  return tiledTexture(paint(256, 256, 79, (ctx, w, h, rand) => {
    ctx.fillStyle = '#4a433b';
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, rand, 110, [12, 56], [[38, 34, 30], [88, 80, 70], [64, 58, 50]], 0.5);
    for (let i = 0; i < 260; i++) {
      const r = 1.5 + rand() * 5;
      const k = 0.7 + rand() * 0.5;
      wrapped(ctx, w, h, rand() * w, rand() * h, r * 2, (g) => {
        g.rotate(rand() * Math.PI);
        g.fillStyle = 'rgba(20,18,16,0.6)';
        g.beginPath();
        g.ellipse(1, 1.5, r, r * 0.7, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = rgba(104 * k, 100 * k, 94 * k, 0.9);
        g.beginPath();
        g.ellipse(0, 0, r, r * 0.65, 0, 0, Math.PI * 2);
        g.fill();
      });
    }
    grain(ctx, w, h, rand, 28);
  }), 8);
}

function rock() {
  return tiledTexture(paint(128, 128, 83, (ctx, w, h, rand) => {
    ctx.fillStyle = '#5f6062';
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, rand, 60, [6, 36], [[44, 45, 48], [118, 118, 116], [58, 66, 46]], 0.5);
    for (let i = 0; i < 26; i++) {
      const len = 10 + rand() * 40;
      wrapped(ctx, w, h, rand() * w, rand() * h, len, (g) => {
        g.rotate(rand() * Math.PI);
        g.strokeStyle = 'rgba(24,24,27,0.55)';
        g.lineWidth = 1 + rand();
        g.beginPath();
        g.moveTo(-len / 2, 0);
        g.quadraticCurveTo(0, (rand() - 0.5) * 14, len / 2, 0);
        g.stroke();
      });
    }
    grain(ctx, w, h, rand, 30);
  }), 4);
}

export function createForestTextures() {
  return {
    pineBark: bark([66, 56, 48], [22, 18, 16], [112, 98, 84], 21, { cracks: 130 }),
    deadBark: bark([88, 84, 79], [34, 31, 30], [138, 132, 124], 23, { cracks: 80 }),
    mossBark: bark([62, 54, 45], [22, 19, 16], [98, 88, 74], 27, { cracks: 80, moss: 46 }),
    birchBark: birchBark(),
    firBranch: firBranch(),
    twigs: twigs(),
    grassTuft: grassTuft(),
    fern: fern(),
    litter: litter(),
    grass: moss(),
    dirt: dirt(),
    rock: rock(),
  };
}
