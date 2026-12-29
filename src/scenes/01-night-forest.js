import * as THREE from 'three';
import { createEnvironment, worldMaterial } from '../core/materials.js';
import { createNoise2D, lerp, smoothstep } from '../core/math.js';
import { createForestTextures } from '../props/forestTextures.js';
import { createBareTree, createFir } from '../props/trees.js';
import { createFern, createGrass, createLog, createRock, createShrub, createStump } from '../props/undergrowth.js';
import { GroundLight } from '../world/GroundLight.js';
import { Mist } from '../world/Mist.js';
import { Scatter } from '../world/Scatter.js';
import { createSky } from '../world/Sky.js';
import { Terrain } from '../world/Terrain.js';
import { World } from '../world/World.js';

const SEED = 1337;
const MOON_DIR = new THREE.Vector3(-0.52, 0.46, -0.76);
const SPAWN = { x: 0, z: 0, yaw: 0.62, pitch: 0.03 };
const TREE_RADIUS = 88;

function createShape() {
  const hills = createNoise2D(SEED);
  const detail = createNoise2D(SEED + 1);
  const stream = createNoise2D(SEED + 2);
  const open = createNoise2D(SEED + 3);
  const patches = createNoise2D(SEED + 4);

  // A dry stream bed winds through the forest: 1 in the middle of the channel, 0 outside.
  const channel = (x, z) => 1 - smoothstep(0.015, 0.075, Math.abs(stream(x * 0.0065, z * 0.0065) + 0.12));
  return {
    channel,
    openness: (x, z) => Math.max(smoothstep(0.22, 0.5, open(x * 0.021, z * 0.021)), channel(x, z)),
    patch: (x, z) => patches(x * 0.05, z * 0.05),
    grove: (x, z) => patches(x * 0.016 + 50, z * 0.016),
    height: (x, z) => hills(x * 0.009, z * 0.009) * 7
      + hills(x * 0.03 + 40, z * 0.03) * 1.7
      + detail(x * 0.09, z * 0.09) * 0.45
      - channel(x, z) * 1.7,
  };
}

function createTrees(env, world, shape, tex) {
  const barkOptions = { sway: [0.18, 0.8] };
  const leafOptions = { sway: [0.18, 0.8], softNormals: true, reveal: true };
  const bark = (map) => worldMaterial(env, { map, vertexColors: true }, barkOptions);
  const leaf = (map) => worldMaterial(env, {
    map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true,
  }, leafOptions);
  const pine = bark(tex.pineBark);
  const dead = bark(tex.deadBark);
  const birch = bark(tex.birchBark);
  const needles = leaf(tex.firBranch);
  const twigs = leaf(tex.twigs);

  const variant = (create, spec, barkMaterial, leafMaterial) => {
    const parts = (detail) => {
      const g = create({ ...spec, detail });
      return [{ geometry: g.bark, material: barkMaterial }, { geometry: g.leaves, material: leafMaterial }];
    };
    return { near: parts(1), far: parts(0) };
  };

  const kinds = [
    { create: createFir, spec: { seed: 1, height: 23, radius: 0.33, crown: 0.36, spread: 3.3, tiers: 13 }, bark: pine, leaves: needles, density: 0.55 },
    { create: createFir, spec: { seed: 2, height: 18, radius: 0.27, crown: 0.27, spread: 3, tiers: 12 }, bark: pine, leaves: needles, density: 0.6 },
    { create: createFir, spec: { seed: 3, height: 7, radius: 0.12, crown: 0.13, spread: 1.7, tiers: 9 }, bark: pine, leaves: needles, density: 0.4 },
    { create: createBareTree, spec: { seed: 4, height: 13, radius: 0.36, limbs: 9, firstLimb: 0.28, reach: 4.4, rise: 0.4, wobble: 0.95 }, bark: dead, leaves: twigs, density: 0.25 },
    { create: createBareTree, spec: { seed: 5, height: 16, radius: 0.29, limbs: 11, firstLimb: 0.36, reach: 3.4, rise: 0.25, wobble: 0.7, lean: 0.09 }, bark: dead, leaves: twigs, density: 0.25 },
    { create: createBareTree, spec: { seed: 6, height: 15, radius: 0.17, limbs: 13, firstLimb: 0.4, reach: 2.5, rise: 0.75, wobble: 0.3 }, bark: birch, leaves: twigs, density: 0.2 },
    { create: createBareTree, spec: { seed: 7, height: 6.2, radius: 0.34, limbs: 4, firstLimb: 0.45, reach: 1.5, rise: 0.2, wobble: 0.25, broken: true }, bark: dead, leaves: twigs, density: 0.1 },
  ];

  const pick = (rand, birchGrove) => {
    const r = rand();
    if (birchGrove && r < 0.6) return 5;
    if (r < 0.27) return 0;
    if (r < 0.47) return 1;
    if (r < 0.57) return 2;
    if (r < 0.74) return 3;
    if (r < 0.92) return 4;
    return 6;
  };

  return new Scatter({
    cell: 4.3,
    radius: TREE_RADIUS,
    nearRadius: 34,
    step: 5,
    seed: SEED + 10,
    variants: kinds.map((k) => variant(k.create, k.spec, k.bark, k.leaves)),
    populate: ({ x, z, size, rand, add }) => {
      const px = x + (0.12 + rand() * 0.76) * size;
      const pz = z + (0.12 + rand() * 0.76) * size;
      const openness = shape.openness(px, pz);
      if (rand() > lerp(0.86, 0.05, openness)) return;
      if (Math.hypot(px - SPAWN.x, pz - SPAWN.z) < 3) return;
      const index = openness > 0.6 ? 3 : pick(rand, shape.grove(px, pz) > 0.3);
      const { spec, density } = kinds[index];
      const scale = 0.8 + rand() * 0.42;
      const tone = 0.75 + rand() * 0.45;
      add(index, px, pz, {
        y: world.terrainHeight(px, pz),
        ry: rand() * Math.PI * 2,
        rx: (rand() - 0.5) * 0.09,
        rz: (rand() - 0.5) * 0.09,
        scale,
        stretch: 0.9 + rand() * 0.25,
        tint: [tone, tone, tone * (0.94 + rand() * 0.1)],
        collider: { r: spec.radius * scale * 1.15 },
        shade: {
          height: spec.height * scale, crown: spec.height * scale * 0.6, radius: spec.radius * scale, density,
        },
      });
    },
  });
}

function createDebris(env, world, shape, tex) {
  const solid = (map) => worldMaterial(env, { map, vertexColors: true }, { groundLight: true });
  const mossy = solid(tex.mossBark);
  const grey = solid(tex.deadBark);
  const stone = solid(tex.rock);
  const shrub = worldMaterial(env, {
    map: tex.twigs, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.4, alphaToCoverage: true,
  }, { sway: [0.05, 1.3], softNormals: true, reveal: true, groundLight: true });

  const LOGS = [{ length: 8, radius: 0.34 }, { length: 5.5, radius: 0.23 }];
  const STUMP = { radius: 0.36, height: 0.62 };
  const variants = [
    { near: [{ geometry: createLog(1, LOGS[0].length, LOGS[0].radius), material: mossy }] },
    { near: [{ geometry: createLog(2, LOGS[1].length, LOGS[1].radius), material: grey }] },
    { near: [{ geometry: createStump(3, STUMP.radius, STUMP.height), material: mossy }] },
    { near: [{ geometry: createRock(4, 0.72), material: stone }] },
    { near: [{ geometry: createRock(5, 0.5), material: stone }] },
    { near: [{ geometry: createShrub(6), material: shrub }] },
    { near: [{ geometry: createShrub(7), material: shrub }] },
  ];

  const addLog = (add, rand, kind, x, z) => {
    const { length, radius } = LOGS[kind];
    const ry = rand() * Math.PI * 2;
    const x2 = x + Math.cos(ry) * length;
    const z2 = z - Math.sin(ry) * length;
    const h1 = world.terrainHeight(x, z);
    const h2 = world.terrainHeight(x2, z2);
    const middle = world.terrainHeight((x + x2) / 2, (z + z2) / 2);
    const lift = Math.max(0, middle - (h1 + h2) / 2) + radius * 0.62;
    add(kind, x, z, {
      y: h1 + lift, ry, rz: Math.atan2(h2 - h1, length),
      collider: { x2, z2, r: radius * 1.1, top: Math.max(h1, h2, middle) + lift + radius * 0.85 },
    });
  };

  return new Scatter({
    cell: 5,
    radius: 62,
    step: 6,
    seed: SEED + 20,
    variants,
    populate: ({ x, z, size, rand, add }) => {
      const px = x + rand() * size;
      const pz = z + rand() * size;
      if (Math.hypot(px - SPAWN.x, pz - SPAWN.z) < 4) return;
      const channel = shape.channel(px, pz);
      const y = world.terrainHeight(px, pz);
      const r = rand();
      if (r < 0.07) addLog(add, rand, 0, px, pz);
      else if (r < 0.15) addLog(add, rand, 1, px, pz);
      else if (r < 0.2) {
        add(2, px, pz, { y, ry: rand() * 6.28, scale: 0.8 + rand() * 0.5, collider: { r: STUMP.radius * 1.1, top: y + STUMP.height } });
      } else if (r < 0.3 + channel * 0.45) {
        const kind = 3 + ((rand() * 2) | 0);
        const scale = (0.3 + rand() ** 2.5 * 1.35) * (channel > 0.3 ? 0.75 : 1);
        const tone = 0.7 + rand() * 0.4;
        add(kind, px, pz, {
          y: y + scale * 0.12, ry: rand() * 6.28, scale, tint: [tone, tone, tone],
          collider: scale > 0.42 ? { r: scale * 0.92, top: y + scale * (kind === 3 ? 0.85 : 0.62) } : undefined,
        });
      } else if (r < 0.62) {
        const tone = 0.7 + rand() * 0.4;
        add(5 + ((rand() * 2) | 0), px, pz, { y, ry: rand() * 6.28, scale: 0.7 + rand() * 0.9, tint: [tone, tone, tone] });
      }
    },
  });
}

function createUndergrowth(env, world, shape, tex) {
  const RADIUS = 30;
  const plant = (map, sway) => worldMaterial(env, {
    map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true,
  }, { sway, shrink: [RADIUS * 0.72, RADIUS], softNormals: true, reveal: true, groundLight: true });
  const grass = plant(tex.grassTuft, [0.05, 1.7]);
  const fern = plant(tex.fern, [0.035, 1.3]);
  return new Scatter({
    cell: 1,
    radius: RADIUS,
    step: 3,
    seed: SEED + 30,
    variants: [
      { near: [{ geometry: createGrass(1), material: grass }] },
      { near: [{ geometry: createGrass(2), material: grass }] },
      { near: [{ geometry: createFern(3), material: fern }] },
    ],
    populate: ({ x, z, size, rand, add }) => {
      const px = x + rand() * size;
      const pz = z + rand() * size;
      if (rand() < shape.channel(px, pz) * 1.2) return;
      const patch = shape.patch(px, pz);
      const isFern = rand() < smoothstep(0.1, 0.45, -patch) * 0.3;
      if (!isFern && rand() > smoothstep(-0.35, 0.3, patch) * 0.9 + 0.06) return;
      const tone = 0.65 + rand() * 0.5;
      add(isFern ? 2 : (rand() * 2) | 0, px, pz, {
        y: world.terrainHeight(px, pz), ry: rand() * 6.28, scale: 0.6 + rand() * 0.75, tint: [tone, tone, tone],
      });
    },
  });
}

function build() {
  const env = createEnvironment({
    fogColor: '#0f161b',
    fogNear: 1.5,
    fogFar: 72,
    glowColor: '#33424f',
    lightDir: MOON_DIR,
    mist: { base: -3.2, height: 5.5, density: 0.035 },
  });
  const world = new World({
    env,
    spawn: SPAWN,
    postfx: {
      filter: [1.12, 1.22, 1.27], glow: 0.3, saturation: 0.8, contrast: 0.12, vignette: 0.45, grain: 0.022,
    },
  });
  const shape = createShape();
  const tex = createForestTextures();
  world.textures.push(...Object.values(tex));

  const moon = new THREE.DirectionalLight('#9ab3cc', Math.PI * 1.15);
  moon.position.copy(MOON_DIR).multiplyScalar(100);
  world.scene.add(moon, new THREE.HemisphereLight('#3a4b58', '#16181a', Math.PI));

  world.setTerrain(new Terrain(env, {
    height: shape.height,
    radius: 90,
    maps: { litter: tex.litter, grass: tex.grass, dirt: tex.dirt },
    surface: (x, z) => {
      const patch = shape.patch(x, z);
      const tone = 0.85 + shape.grove(x, z) * 0.25;
      return { grass: smoothstep(-0.2, 0.45, patch) * 0.8, dirt: shape.channel(x, z), tint: [tone, tone, tone] };
    },
  }));

  world.scene.add(createSky(env, { zenith: '#05080d', cloudColor: '#161e25', cloudCover: 0.4 }));
  world.groundLight = new GroundLight(env);
  world.addLayer(createTrees(env, world, shape, tex));
  world.addLayer(createDebris(env, world, shape, tex));
  world.addLayer(createUndergrowth(env, world, shape, tex));

  const mist = new Mist(env, {
    count: 80, area: 90, color: '#222d34', opacity: 0.34, heightAt: (x, z) => world.terrainHeight(x, z),
  });
  world.scene.add(mist.mesh);
  world.onUpdate((dt, focus) => mist.update(dt, focus.x, focus.z));
  return world;
}

export default { id: 1, title: 'Глухой лес', build };
