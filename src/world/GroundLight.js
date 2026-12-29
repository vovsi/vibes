import * as THREE from 'three';

/**
 * Moonlight "baked" onto the ground around the player: San Andreas had no dynamic shadows
 * for its trees either, the darkness under them was part of the map.
 */
export class GroundLight {
  constructor(env, { size = 192, texel = 0.7, strength = 0.7 } = {}) {
    this.size = size;
    this.texel = texel;
    this.strength = strength;
    this.light = new Float32Array(size * size);
    this.texture = new THREE.DataTexture(new Uint8Array(size * size), size, size, THREE.RedFormat);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.unpackAlignment = 1;
    env.uniforms.uGroundLight.value = this.texture;
    this.rect = env.uniforms.uGroundLightRect.value;
    const flat = Math.hypot(env.lightDir.x, env.lightDir.z);
    this.awayX = -env.lightDir.x / flat;
    this.awayZ = -env.lightDir.z / flat;
    this.stretch = flat / env.lightDir.y;
  }

  // An ellipse of shadow: centre, half-length along the light, half-width across it.
  darken(cx, cz, along, across, amount) {
    const { size, texel, light } = this;
    const reach = Math.max(along, across) / texel;
    const px = (cx - this.x0) / texel;
    const pz = (cz - this.z0) / texel;
    const x0 = Math.max(0, Math.floor(px - reach));
    const x1 = Math.min(size - 1, Math.ceil(px + reach));
    const z0 = Math.max(0, Math.floor(pz - reach));
    const z1 = Math.min(size - 1, Math.ceil(pz + reach));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - px) * texel;
        const dz = (z + 0.5 - pz) * texel;
        const u = (dx * this.awayX + dz * this.awayZ) / along;
        const v = (dz * this.awayX - dx * this.awayZ) / across;
        const d = u * u + v * v;
        if (d < 1) light[z * size + x] *= 1 - amount * (1 - d);
      }
    }
  }

  rebuild(px, pz, items) {
    const { size, texel, light, strength } = this;
    const span = size * texel;
    this.x0 = Math.round((px - span / 2) / texel) * texel;
    this.z0 = Math.round((pz - span / 2) / texel) * texel;
    light.fill(1);
    const reach = span / 2 + 6;
    for (const { x, z, shade } of items) {
      if (Math.abs(x - px) > reach || Math.abs(z - pz) > reach) continue;
      const { height, crown, radius, density } = shade;
      this.darken(x, z, 1.5, 1.5, strength * 0.8);
      const trunk = height * this.stretch * 0.5;
      this.darken(x + this.awayX * trunk, z + this.awayZ * trunk, trunk, Math.max(0.8, radius * 3), strength * 0.75);
      const mid = crown * this.stretch;
      const spread = (height - crown) * this.stretch;
      this.darken(x + this.awayX * mid, z + this.awayZ * mid, Math.max(2.5, spread), 2.6, strength * density);
    }
    const out = this.texture.image.data;
    for (let i = 0; i < out.length; i++) out[i] = light[i] * 255;
    this.texture.needsUpdate = true;
    this.rect.set(this.x0, this.z0, 1 / span);
  }
}
