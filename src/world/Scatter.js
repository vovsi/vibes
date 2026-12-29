import * as THREE from 'three';
import { createRandom, hash2 } from '../core/math.js';

const keyOf = (ix, iz) => (ix + 1048576) * 2097152 + (iz + 1048576);
const WHITE = [1, 1, 1];

/**
 * Deterministic endless placement of instanced props on a jittered grid.
 * variants: [{ near: [{ geometry, material }], far?: [...] }]
 * populate(cell) receives { x, z, size, rand, add(variant, x, z, options) }.
 */
export class Scatter {
  constructor({ variants, cell, radius, step, seed, populate, nearRadius = 40 }) {
    Object.assign(this, { cell, radius, step, seed, populate });
    this.nearSq = nearRadius * nearRadius;
    this.cells = new Map();
    this.group = new THREE.Group();
    this.center = new THREE.Vector2(Infinity, Infinity);
    const capacity = Math.ceil(((radius * 2) / cell + 2) ** 2 * 0.8);
    this.variants = variants.map((v) => ({
      near: this.createBatch(v.near, capacity),
      far: v.far ? this.createBatch(v.far, capacity) : null,
    }));
    this.visible = [];
    this.matrix = new THREE.Matrix4();
    this.position = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();
    this.euler = new THREE.Euler(0, 0, 0, 'YZX');
    this.scale = new THREE.Vector3();
  }

  // Parts of one prop (trunk, foliage) share the same instance buffers.
  createBatch(parts, capacity) {
    const matrices = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 16), 16);
    const colors = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    matrices.setUsage(THREE.DynamicDrawUsage);
    colors.setUsage(THREE.DynamicDrawUsage);
    const meshes = parts.map(({ geometry, material }) => {
      const mesh = new THREE.InstancedMesh(geometry, material, 0);
      mesh.instanceMatrix = matrices;
      mesh.instanceColor = colors;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    return { matrices, colors, meshes, capacity, count: 0 };
  }

  getCell(ix, iz) {
    const key = keyOf(ix, iz);
    let cell = this.cells.get(key);
    if (!cell) {
      cell = this.createCell(ix, iz);
      this.cells.set(key, cell);
    }
    return cell;
  }

  createCell(ix, iz) {
    const items = [];
    const colliders = [];
    const add = (variant, x, z, o = {}) => {
      const s = o.scale ?? 1;
      this.euler.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0);
      this.matrix.compose(
        this.position.set(x, o.y ?? 0, z),
        this.quaternion.setFromEuler(this.euler),
        this.scale.set(s, s * (o.stretch ?? 1), s),
      );
      items.push({ variant, x, z, matrix: Float32Array.from(this.matrix.elements), tint: o.tint ?? WHITE, shade: o.shade });
      if (o.collider) colliders.push({ x, z, top: Infinity, ...o.collider });
    };
    this.populate({
      x: ix * this.cell, z: iz * this.cell, size: this.cell, rand: createRandom(hash2(ix, iz, this.seed)), add,
    });
    return { items, colliders, ix, iz };
  }

  // Returns true when the instance buffers were rebuilt.
  update(px, pz, force = false) {
    if (!force && Math.hypot(px - this.center.x, pz - this.center.y) < this.step) return false;
    this.center.set(px, pz);
    for (const v of this.variants) {
      v.near.count = 0;
      if (v.far) v.far.count = 0;
    }
    this.visible.length = 0;
    const r = Math.ceil(this.radius / this.cell);
    const cx = Math.floor(px / this.cell);
    const cz = Math.floor(pz / this.cell);
    const maxSq = this.radius * this.radius;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        for (const item of this.getCell(cx + dx, cz + dz).items) {
          const d = (item.x - px) ** 2 + (item.z - pz) ** 2;
          if (d > maxSq) continue;
          const variant = this.variants[item.variant];
          const batch = variant.far && d > this.nearSq ? variant.far : variant.near;
          if (batch.count >= batch.capacity) continue;
          batch.matrices.array.set(item.matrix, batch.count * 16);
          batch.colors.array.set(item.tint, batch.count * 3);
          batch.count++;
          if (item.shade) this.visible.push(item);
        }
      }
    }
    for (const v of this.variants) {
      for (const batch of [v.near, v.far]) {
        if (!batch) continue;
        for (const attr of [batch.matrices, batch.colors]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, batch.count * attr.itemSize);
          attr.needsUpdate = true;
        }
        for (const mesh of batch.meshes) {
          mesh.count = batch.count;
          mesh.visible = batch.count > 0;
        }
      }
    }
    if (this.cells.size > (r * 2 + 1) ** 2 * 3) {
      for (const [key, c] of this.cells) {
        if (Math.abs(c.ix - cx) > r + 2 || Math.abs(c.iz - cz) > r + 2) this.cells.delete(key);
      }
    }
    return true;
  }

  forEachCollider(x, z, reach, visit) {
    const x0 = Math.floor((x - reach) / this.cell);
    const x1 = Math.floor((x + reach) / this.cell);
    const z0 = Math.floor((z - reach) / this.cell);
    const z1 = Math.floor((z + reach) / this.cell);
    for (let iz = z0; iz <= z1; iz++) {
      for (let ix = x0; ix <= x1; ix++) this.getCell(ix, iz).colliders.forEach(visit);
    }
  }
}
