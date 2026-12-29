import * as THREE from 'three';
import { createNoise2D, createRandom, lerp } from '../core/math.js';
import { MeshBuilder } from './MeshBuilder.js';

const { Vector3 } = THREE;

export function createGrass(seed) {
  const rand = createRandom(seed);
  const b = new MeshBuilder();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI + rand() * 0.4;
    const across = new Vector3(Math.cos(a), 0, Math.sin(a));
    const dir = new Vector3((rand() - 0.5) * 0.3, 1, (rand() - 0.5) * 0.3).normalize();
    // The tuft texture is upright, so u runs across the card and v along it.
    const from = new Vector3((rand() - 0.5) * 0.25, -0.04, (rand() - 0.5) * 0.25);
    const n = new Vector3(0, 1, 0);
    const w = 0.42 + rand() * 0.14;
    const h = 0.42 + rand() * 0.2;
    const at = (s, t) => from.clone().addScaledVector(across, s * w).addScaledVector(dir, t * h);
    b.quad(
      b.vertex(at(-1, 0), n, 0, 0, 0.45, 0), b.vertex(at(1, 0), n, 1, 0, 0.45, 0),
      b.vertex(at(1, 1), n, 1, 1, 1.05, 1), b.vertex(at(-1, 1), n, 0, 1, 1.05, 1),
    );
  }
  return b.build();
}

export function createFern(seed) {
  const rand = createRandom(seed);
  const b = new MeshBuilder();
  const fronds = 8;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rand() * 0.5;
    const dir = new Vector3(Math.cos(a), 0.75 + rand() * 0.55, Math.sin(a)).normalize();
    const side = new Vector3(-Math.sin(a), 0, Math.cos(a));
    b.card(new Vector3(0, 0, 0), dir, side, 0.75 + rand() * 0.45, 0.34, {
      droop: 0.62, segments: 3, normal: new Vector3(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize(), shade: [0.4, 1], flex: [0, 0.8],
    });
  }
  return b.build();
}

// Leafless shrub made of twig cards fanning out of one root.
export function createShrub(seed) {
  const rand = createRandom(seed);
  const b = new MeshBuilder();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rand() * 0.6;
    const dir = new Vector3(Math.cos(a) * 0.62, 0.95, Math.sin(a) * 0.62).normalize();
    const turn = rand() * Math.PI;
    const side = new Vector3(Math.cos(turn), 0, Math.sin(turn)).cross(dir).normalize();
    const size = 1 + rand() * 0.7;
    b.card(new Vector3(0, -0.08, 0), dir, side, size, size, {
      normal: new Vector3(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5).normalize(), shade: [0.6, 0.95], flex: [0, 0.6],
    });
  }
  return b.build();
}

export function createRock(seed, flatten = 0.7) {
  const noise = createNoise2D(seed);
  const ico = new THREE.IcosahedronGeometry(1, 2);
  const p = ico.attributes.position;
  const v = new Vector3();
  const uv = [];
  const color = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const bump = 1 + noise(v.x * 1.3 + v.y * 2.1, v.z * 1.3 - v.y) * 0.42 + noise(v.x * 3.1 + 9, v.z * 3.1 + v.y * 2.7) * 0.14;
    v.multiplyScalar(bump);
    v.y *= flatten;
    p.setXYZ(i, v.x, v.y, v.z);
    uv.push((v.x + v.z * 0.6) * 0.5, (v.y * 1.2 + v.z * 0.4) * 0.5);
    const shade = lerp(0.5, 1, THREE.MathUtils.smoothstep(v.y, -0.2, 0.6));
    color.push(shade, shade, shade);
  }
  ico.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  ico.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  ico.computeVertexNormals();
  // Partly smoothed facets: rounder than flat shading, still visibly low-poly.
  const n = ico.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(p, i).normalize().lerp(new Vector3().fromBufferAttribute(n, i), 0.55).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return ico;
}

// Fallen trunk along +X, one metre per unit of length, with a torn end and branch stubs.
export function createLog(seed, length, radius) {
  const rand = createRandom(seed);
  const b = new MeshBuilder();
  const points = [];
  for (let i = 0; i <= 6; i++) {
    points.push(new Vector3((i / 6) * length, (rand() - 0.5) * 0.08, (rand() - 0.5) * 0.22));
  }
  const jag = Array.from({ length: 9 }, () => 0.92 + rand() * 0.16);
  b.tube(points.toReversed(), {
    sides: 9, radius: (t, s) => radius * lerp(0.7, 1.08, t) * jag[s], uvScale: [2, 0.45], shade: () => 0.9, cap: true,
  });
  b.tube([points.at(-1).clone().add(new Vector3(-0.05, 0, 0)), points.at(-1).clone().add(new Vector3(0.02, 0, 0))], {
    sides: 9, radius: () => radius * 0.68, shade: () => 0.55, cap: true,
  });
  for (let i = 0; i < 5; i++) {
    const at = points[1 + ((rand() * 5) | 0)];
    const a = rand() * Math.PI;
    const dir = new Vector3(0.5 + rand() * 0.4, Math.sin(a), Math.cos(a)).normalize();
    const end = at.clone().addScaledVector(dir, radius + 0.3 + rand() * 1.3);
    b.tube([at.clone(), at.clone().lerp(end, 0.6), end.add(new Vector3(0, 0.12, 0))], {
      sides: 4, radius: (t) => lerp(radius * 0.26, 0.012, t), uvScale: [1, 0.7], shade: () => 0.85,
    });
  }
  return b.build();
}

export function createStump(seed, radius, height) {
  const rand = createRandom(seed);
  const b = new MeshBuilder();
  const jag = Array.from({ length: 9 }, () => 0.85 + rand() * 0.3);
  b.tube([new Vector3(0, -0.3, 0), new Vector3(0, 0.12, 0), new Vector3(0.02, height * 0.6, 0), new Vector3(0, height, 0.02)], {
    sides: 9, radius: (t, s) => radius * (t === 0 ? (s % 2 ? 1.5 : 2.3) : lerp(1.15, 0.95, t)) * jag[s], uvScale: [3, 0.5],
    shade: (t) => lerp(0.6, 0.95, t), cap: true,
  });
  return b.build();
}
