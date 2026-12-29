import * as THREE from 'three';

// Collects triangles for one material. `flex` drives the wind sway, colours are prelit shading.
export class MeshBuilder {
  constructor() {
    this.position = [];
    this.normal = [];
    this.uv = [];
    this.color = [];
    this.flex = [];
    this.index = [];
  }

  vertex(p, n, u, v, shade = 1, flex = 0) {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.color.push(shade, shade, shade);
    this.flex.push(flex);
    return this.position.length / 3 - 1;
  }

  quad(a, b, c, d) {
    this.index.push(a, b, c, a, c, d);
  }

  /**
   * Tube through points. radius(t, angleIndex) lets roots flare and rot eat the trunk.
   * shade(t) and flex(t) are sampled along the length.
   */
  tube(points, { sides = 6, radius, uvScale = [2, 0.5], shade = () => 1, flex = () => 0, cap = false }) {
    const rows = [];
    const tangent = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    const reference = Math.abs(points.at(-1).y - points[0].y) > points[0].distanceTo(points.at(-1)) * 0.8
      ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    let travelled = 0;
    points.forEach((p, i) => {
      tangent.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).normalize();
      right.crossVectors(reference, tangent).normalize();
      up.crossVectors(tangent, right);
      if (i) travelled += p.distanceTo(points[i - 1]);
      const t = i / (points.length - 1);
      const row = [];
      for (let s = 0; s <= sides; s++) {
        const a = (s / sides) * Math.PI * 2;
        const n = new THREE.Vector3().addScaledVector(right, Math.cos(a)).addScaledVector(up, Math.sin(a));
        const pos = p.clone().addScaledVector(n, radius(t, s % sides));
        row.push(this.vertex(pos, n, (s / sides) * uvScale[0], travelled * uvScale[1], shade(t), flex(t)));
      }
      rows.push(row);
    });
    for (let i = 0; i < rows.length - 1; i++) {
      for (let s = 0; s < sides; s++) this.quad(rows[i][s], rows[i][s + 1], rows[i + 1][s + 1], rows[i + 1][s]);
    }
    if (cap) {
      const at = (p, a, k) => this.vertex(p, tangent, 0.5 + Math.cos(a) * k, Math.sin(a) * k, shade(1) * 1.3);
      const mid = at(points.at(-1), 0, 0);
      const rim = rows.at(-1).map((i, s) => at(
        new THREE.Vector3().fromArray(this.position, i * 3), (s / sides) * Math.PI * 2, 0.12,
      ));
      for (let s = 0; s < sides; s++) this.index.push(rim[s], rim[s + 1], mid);
    }
  }

  // Flat strip from `from` along `dir`; `across` spans its width, `droop` bends the tip down.
  card(from, dir, across, length, width, { droop = 0, segments = 1, normal, shade = [1, 1], flex = [0, 1], uv = [0, 0, 1, 1] }) {
    const rows = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const center = from.clone().addScaledVector(dir, length * t);
      center.y -= droop * length * t * t;
      const s = shade[0] + (shade[1] - shade[0]) * t;
      const f = flex[0] + (flex[1] - flex[0]) * t * t;
      const u = uv[0] + (uv[2] - uv[0]) * t;
      rows.push([
        this.vertex(center.clone().addScaledVector(across, -width / 2), normal, u, uv[1], s, f),
        this.vertex(center.clone().addScaledVector(across, width / 2), normal, u, uv[3], s, f),
      ]);
    }
    for (let i = 0; i < segments; i++) this.quad(rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]);
  }

  build() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    geo.setAttribute('aFlex', new THREE.Float32BufferAttribute(this.flex, 1));
    geo.setIndex(this.index);
    return geo;
  }
}
