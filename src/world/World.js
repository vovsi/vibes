import * as THREE from 'three';

const STEP_UP = 0.4;

/**
 * Base for every scene: owns the THREE.Scene and answers the questions the player
 * asks (ground height, colliders). Scenes plug in terrain, scatter layers and extras.
 */
export class World {
  constructor({ env, postfx, spawn, background }) {
    this.env = env;
    this.postfx = postfx;
    this.spawn = spawn;
    this.scene = new THREE.Scene();
    this.scene.fog = env.fog;
    this.scene.background = background ?? env.fog.color;
    this.terrain = null;
    this.groundLight = null;
    this.layers = [];
    this.updaters = [];
    this.textures = [];
    this.time = 0;
  }

  setTerrain(terrain) {
    this.terrain = terrain;
    this.scene.add(terrain.group);
  }

  addLayer(layer) {
    this.layers.push(layer);
    this.scene.add(layer.group);
  }

  onUpdate(fn) {
    this.updaters.push(fn);
  }

  terrainHeight(x, z) {
    return this.terrain ? this.terrain.heightAt(x, z) : 0;
  }

  forEachCollider(x, z, reach, visit) {
    for (const layer of this.layers) layer.forEachCollider(x, z, reach, visit);
  }

  // Low rocks, stumps and logs can be stood on; everything taller is a wall.
  static footprint(c, x, z) {
    let cx = c.x;
    let cz = c.z;
    if (c.x2 !== undefined) {
      const dx = c.x2 - c.x;
      const dz = c.z2 - c.z;
      const t = Math.min(1, Math.max(0, ((x - c.x) * dx + (z - c.z) * dz) / (dx * dx + dz * dz)));
      cx += dx * t;
      cz += dz * t;
    }
    return { dx: x - cx, dz: z - cz, dist: Math.hypot(x - cx, z - cz) };
  }

  groundAt(x, z, y) {
    let ground = this.terrainHeight(x, z);
    this.forEachCollider(x, z, 6, (c) => {
      if (c.top > y + STEP_UP || c.top <= ground) return;
      const { dist } = World.footprint(c, x, z);
      const inner = c.r * 0.55;
      if (dist < c.r) ground = Math.max(ground, dist < inner ? c.top : c.top - (c.top - ground) * ((dist - inner) / (c.r - inner)));
    });
    return ground;
  }

  resolve(position, radius) {
    for (let pass = 0; pass < 2; pass++) {
      this.forEachCollider(position.x, position.z, 6, (c) => {
        if (c.top <= position.y + STEP_UP) return;
        const { dx, dz, dist } = World.footprint(c, position.x, position.z);
        const min = c.r + radius;
        if (dist >= min || dist === 0) return;
        position.x += (dx / dist) * (min - dist);
        position.z += (dz / dist) * (min - dist);
      });
    }
  }

  prepare(x, z) {
    this.terrain?.update(x, z, Infinity);
    for (const layer of this.layers) layer.update(x, z, true);
    this.rebuildGroundLight(x, z);
  }

  rebuildGroundLight(x, z) {
    this.groundLight?.rebuild(x, z, this.layers.flatMap((l) => l.visible));
  }

  update(dt, focus) {
    this.time += dt;
    this.env.uniforms.uTime.value = this.time;
    this.env.uniforms.uFocus.value.set(focus.x, focus.y + 1, focus.z);
    this.terrain?.update(focus.x, focus.z);
    // One rebuild per frame keeps streaming free of hitches.
    const rebuilt = this.layers.find((layer) => layer.update(focus.x, focus.z));
    if (rebuilt?.visible.length) this.rebuildGroundLight(focus.x, focus.z);
    for (const fn of this.updaters) fn(dt, focus);
  }

  dispose() {
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    this.groundLight?.texture.dispose();
    this.textures.forEach((t) => t.dispose());
  }
}
