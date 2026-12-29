import { Vector3 } from 'three';
import { createRandom, lerp } from '../core/math.js';
import { MeshBuilder } from './MeshBuilder.js';

const UP = new Vector3(0, 1, 0);

function trunkPath(rand, height, segments, wobble, lean = 0) {
  const points = [];
  const drift = new Vector3();
  const heading = rand() * Math.PI * 2;
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    points.push(new Vector3(
      drift.x + Math.cos(heading) * lean * height * t * t, height * t, drift.z + Math.sin(heading) * lean * height * t * t,
    ));
    drift.x += (rand() - 0.5) * wobble;
    drift.z += (rand() - 0.5) * wobble;
  }
  points[0].y = -0.35;
  return points;
}

function pointAt(points, t) {
  const f = Math.min(t, 0.9999) * (points.length - 1);
  const i = Math.floor(f);
  return points[i].clone().lerp(points[i + 1], f - i);
}

// Roots: the lowest ring is star-shaped and wider than the trunk.
const flared = (radius, tip, roots) => (t, side) => {
  const base = lerp(radius, tip, t ** 0.85);
  if (t === 0) return base * (side % 2 ? 1.45 : 2.3) * roots;
  return base;
};

export function createFir({ seed, height, radius, crown, spread, tiers, detail = 1 }) {
  const rand = createRandom(seed);
  const bark = new MeshBuilder();
  const needles = new MeshBuilder();
  const path = trunkPath(rand, height, 7, height * 0.012);
  path.splice(1, 0, path[0].clone().lerp(path[1], 0.28));
  bark.tube(path, {
    sides: detail ? 8 : 5,
    radius: flared(radius, 0.03, 1),
    uvScale: [3, 0.35],
    shade: (t) => lerp(0.75, 0.6, t),
    flex: (t) => t * t * 0.5,
  });

  // Dead stubs below the crown.
  const stubs = detail ? 9 : 4;
  for (let i = 0; i < stubs; i++) {
    const y = lerp(1.6, crown * height, (i + rand()) / stubs) / height;
    const a = rand() * Math.PI * 2;
    const dir = new Vector3(Math.cos(a), -0.05 - rand() * 0.4, Math.sin(a)).normalize();
    const length = 0.5 + rand() * 1.5;
    bark.tube([pointAt(path, y), pointAt(path, y).addScaledVector(dir, length)], {
      sides: 3, radius: (t) => lerp(0.03, 0.008, t), uvScale: [1, 1], shade: () => 0.55, flex: () => y * y * 0.5,
    });
  }

  const perTier = detail ? 7 : 4;
  const count = detail ? tiers : Math.ceil(tiers * 0.72);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const y = lerp(crown, 0.985, t ** 0.92);
    const origin = pointAt(path, y);
    const reach = spread * (1 - t) ** 0.8 * (0.8 + rand() * 0.35) + 0.35;
    const spin = rand() * Math.PI * 2;
    for (let k = 0; k < perTier; k++) {
      if (t < 0.5 && rand() < 0.16) continue; // broken branches make the crown ragged
      const a = spin + (k / perTier) * Math.PI * 2 + (rand() - 0.5) * 0.5;
      const pitch = lerp(-0.34, 0.45, t) + (rand() - 0.5) * 0.2;
      const dir = new Vector3(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch));
      const side = new Vector3(-Math.sin(a), 0, Math.cos(a));
      const length = reach * (0.75 + rand() * 0.45);
      const width = length * 0.62 + 0.35;
      const normal = new Vector3(Math.cos(a), 0.75, Math.sin(a)).normalize();
      const shade = [0.28 + t * 0.2, 0.75 + t * 0.3];
      const flex = [y * y * 0.5, y * y * 0.5 + 0.7];
      const segments = detail ? 2 : 1;
      needles.card(origin, dir, side, length, width, { droop: 0.24, segments, normal, shade, flex });
      const vertical = new Vector3().crossVectors(side, dir);
      needles.card(origin, dir, vertical, length * 0.96, width * 0.72, { droop: 0.24, segments, normal, shade, flex });
    }
  }
  return { bark: bark.build(), leaves: needles.build() };
}

// Leafless tree: crooked trunk, recursive limbs, twig cards on the ends.
export function createBareTree({ seed, height, radius, limbs, firstLimb, reach, rise, wobble, lean = 0, broken = false, detail = 1 }) {
  const rand = createRandom(seed);
  const bark = new MeshBuilder();
  const twigs = new MeshBuilder();
  const path = trunkPath(rand, height, 8, wobble, lean);
  path.splice(1, 0, path[0].clone().lerp(path[1], 0.3));
  bark.tube(path, {
    sides: detail ? 8 : 5,
    radius: flared(radius, broken ? radius * 0.62 : 0.03, 0.95),
    uvScale: [2, 0.4],
    shade: (t) => lerp(0.8, 1, t),
    flex: (t) => t * t * 0.4,
    cap: broken,
  });
  if (broken) {
    // Splinters of a trunk snapped by wind.
    const top = path.at(-1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const from = top.clone().add(new Vector3(Math.cos(a) * radius * 0.42, -0.25, Math.sin(a) * radius * 0.42));
      bark.tube([from, from.clone().add(new Vector3(Math.cos(a) * 0.05, 0.45 + rand() * 1.1, Math.sin(a) * 0.05))], {
        sides: 3, radius: (t) => lerp(radius * 0.3, 0.01, t), uvScale: [1, 0.5],
      });
    }
  }

  const twig = (from, dir, size, flex) => {
    const side = new Vector3().crossVectors(dir, UP).normalize();
    const normal = dir.clone().multiplyScalar(0.6).add(UP).normalize();
    const options = { normal, shade: [0.85, 1], flex: [flex, flex + 0.5], droop: 0.08 };
    twigs.card(from, dir, side, size, size, options);
    if (detail) twigs.card(from, dir, new Vector3().crossVectors(side, dir), size, size, options);
  };

  const limb = (from, dir, length, r, depth, flex) => {
    const points = [from.clone()];
    const heading = dir.clone();
    const segments = detail ? 4 : 2;
    for (let i = 0; i < segments; i++) {
      heading.x += (rand() - 0.5) * 0.75;
      heading.y += (rand() - 0.5) * 0.65 + rise * 0.12;
      heading.z += (rand() - 0.5) * 0.75;
      heading.normalize();
      points.push(points.at(-1).clone().addScaledVector(heading, length / segments));
    }
    bark.tube(points, {
      sides: depth && detail ? 5 : 3, radius: (t) => lerp(r, r * 0.28, t), uvScale: [1, 0.6], flex: (t) => flex + t * 0.12,
    });
    if (depth) {
      for (let i = 0; i < 3; i++) {
        const t = 0.35 + (i / 3) * 0.55;
        const out = heading.clone().add(new Vector3(rand() - 0.5, (rand() - 0.35) * 0.9, rand() - 0.5).multiplyScalar(2.1)).normalize();
        limb(pointAt(points, t), out, length * (0.42 + rand() * 0.22), r * 0.45, depth - 1, flex + t * 0.12);
      }
    } else if (!broken || rand() > 0.5) {
      twig(pointAt(points, 0.35), heading, length * 1.15 + 0.35, flex);
    }
    if (depth && !broken) twig(points.at(-2), heading, length * 0.6 + 0.4, flex + 0.1);
  };

  for (let i = 0; i < limbs; i++) {
    const t = lerp(firstLimb, 0.96, i / Math.max(1, limbs - 1));
    const a = i * 2.4 + rand() * 0.9;
    const dir = new Vector3(Math.cos(a), rise + (rand() - 0.5) * 0.5, Math.sin(a)).normalize();
    limb(pointAt(path, t), dir, reach * (1.1 - t * 0.6) * (0.7 + rand() * 0.6), lerp(radius * 0.42, 0.03, t), detail ? 1 : 0, t * t * 0.4);
  }
  if (!broken) twig(path.at(-3), new Vector3(0.05, 1, 0.05).normalize(), height * 0.2, 0.4);
  return { bark: bark.build(), leaves: twigs.build() };
}
