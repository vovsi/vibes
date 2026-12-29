import * as THREE from 'three';
import { worldMaterial } from '../core/materials.js';

const CELLS = 10;
const keyOf = (ix, iz) => (ix + 1048576) * 2097152 + (iz + 1048576);

/**
 * Endless terrain streamed in chunks around the player.
 * height(x, z) -> metres; surface(x, z, h) -> { grass, dirt, tint } with tint = [r, g, b].
 */
export class Terrain {
  constructor(env, { height, surface, maps, cell = 4, radius = 100 }) {
    this.height = height;
    this.surface = surface;
    this.cell = cell;
    this.size = cell * CELLS;
    this.radius = radius;
    this.vertices = new Map();
    this.chunks = new Map();
    this.free = [];
    this.group = new THREE.Group();
    this.material = worldMaterial(env, { map: maps.litter, vertexColors: true }, {
      splat: maps, groundLight: true,
    });
    this.index = this.buildIndex();
  }

  buildIndex() {
    const idx = [];
    const n = CELLS + 1;
    for (let z = 0; z < CELLS; z++) {
      for (let x = 0; x < CELLS; x++) {
        const a = z * n + x;
        idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    }
    return idx;
  }

  vertexHeight(ix, iz) {
    const key = keyOf(ix, iz);
    let h = this.vertices.get(key);
    if (h === undefined) {
      if (this.vertices.size > 60000) this.vertices.clear();
      h = this.height(ix * this.cell, iz * this.cell);
      this.vertices.set(key, h);
    }
    return h;
  }

  // Interpolates the very triangles that are rendered, so nothing floats or sinks.
  heightAt(x, z) {
    const gx = x / this.cell;
    const gz = z / this.cell;
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;
    const h10 = this.vertexHeight(ix + 1, iz);
    const h01 = this.vertexHeight(ix, iz + 1);
    if (fx + fz <= 1) {
      const h00 = this.vertexHeight(ix, iz);
      return h00 + fx * (h10 - h00) + fz * (h01 - h00);
    }
    const h11 = this.vertexHeight(ix + 1, iz + 1);
    return h11 + (1 - fx) * (h01 - h11) + (1 - fz) * (h10 - h11);
  }

  update(px, pz, budget = 2) {
    const s = this.size;
    const cx = Math.floor(px / s);
    const cz = Math.floor(pz / s);
    const reach = Math.ceil(this.radius / s);
    for (const [key, chunk] of this.chunks) {
      if (Math.abs(chunk.cx - cx) > reach + 1 || Math.abs(chunk.cz - cz) > reach + 1) {
        this.group.remove(chunk.mesh);
        this.free.push(chunk.mesh);
        this.chunks.delete(key);
      }
    }
    for (let ring = 0; ring <= reach && budget > 0; ring++) {
      for (let dz = -ring; dz <= ring && budget > 0; dz++) {
        for (let dx = -ring; dx <= ring && budget > 0; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const key = keyOf(cx + dx, cz + dz);
          if (this.chunks.has(key)) continue;
          this.chunks.set(key, { cx: cx + dx, cz: cz + dz, mesh: this.buildChunk(cx + dx, cz + dz) });
          budget--;
        }
      }
    }
  }

  buildChunk(cx, cz) {
    const n = CELLS + 1;
    let mesh = this.free.pop();
    if (!mesh) {
      const geo = new THREE.BufferGeometry();
      for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['aSplat', 2]]) {
        geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * n * size), size));
      }
      geo.setIndex(this.index);
      mesh = new THREE.Mesh(geo, this.material);
      mesh.receiveShadow = true;
    }
    const { position, normal, color, aSplat } = mesh.geometry.attributes;
    const nrm = new THREE.Vector3();
    const x0 = cx * CELLS;
    const z0 = cz * CELLS;
    for (let z = 0, i = 0; z < n; z++) {
      for (let x = 0; x < n; x++, i++) {
        const ix = x0 + x;
        const iz = z0 + z;
        const h = this.vertexHeight(ix, iz);
        nrm.set(
          this.vertexHeight(ix - 1, iz) - this.vertexHeight(ix + 1, iz),
          2 * this.cell,
          this.vertexHeight(ix, iz - 1) - this.vertexHeight(ix, iz + 1),
        ).normalize();
        const s = this.surface(ix * this.cell, iz * this.cell, h);
        position.setXYZ(i, x * this.cell, h, z * this.cell);
        normal.setXYZ(i, nrm.x, nrm.y, nrm.z);
        color.setXYZ(i, ...s.tint);
        aSplat.setXY(i, s.grass, s.dirt);
      }
    }
    for (const a of [position, normal, color, aSplat]) a.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
    mesh.position.set(cx * this.size, 0, cz * this.size);
    this.group.add(mesh);
    return mesh;
  }
}
