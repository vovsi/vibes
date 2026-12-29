import * as THREE from 'three';
import { createRandom } from '../core/math.js';

const VS = /* glsl */`
  attribute vec4 aOffset; // xz in [0,1), scale, phase
  uniform vec3 uCenter;
  uniform float uArea;
  uniform float uTime;
  attribute float aGround;
  varying vec2 vUv;
  varying float vFade;
  varying vec3 vRay;
  void main() {
    vUv = uv;
    vec3 p = vec3(aOffset.x, aGround, aOffset.y);
    vec3 toCam = cameraPosition - p;
    float dist = length(toCam.xz);
    vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x));
    vec2 size = vec2(9.0, 2.6) * aOffset.z;
    p += right * position.x * size.x;
    p.y += (position.y + 0.32) * size.y;
    vRay = p - cameraPosition;
    float rim = length(p.xz - uCenter.xz) / (uArea * 0.5);
    vFade = smoothstep(3.0, 11.0, dist) * (1.0 - smoothstep(0.65, 1.0, rim)) * (0.65 + 0.35 * sin(uTime * 0.2 + aOffset.w));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const FS = /* glsl */`
  varying vec2 vUv;
  varying float vFade;
  varying vec3 vRay;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform vec3 uGlowColor;
  uniform vec3 uLightDir;
  void main() {
    vec2 q = (vUv - 0.5) * 2.0;
    float a = pow(max(1.0 - dot(q, q), 0.0), 1.5);
    float glow = pow(max(dot(normalize(vRay), uLightDir), 0.0), 4.0);
    gl_FragColor = vec4(uColor + uGlowColor * glow * 0.6, a * vFade * uOpacity);
  }
`;

// Slow sheets of ground fog that wrap around the player.
export class Mist {
  constructor(env, { count = 70, area = 90, color, opacity, heightAt }) {
    this.area = area;
    this.count = count;
    this.heightAt = heightAt;
    const rand = createRandom(99);
    this.seeds = Array.from({ length: count }, () => ({
      x: rand() * area, z: rand() * area, vx: 0.15 + rand() * 0.3, vz: (rand() - 0.5) * 0.25,
    }));
    const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2));
    geo.instanceCount = count;
    this.offsets = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.ground = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
    for (let i = 0; i < count; i++) this.offsets.setXYZW(i, 0, 0, 0.7 + rand() * 0.9, rand() * 6.28);
    geo.setAttribute('aOffset', this.offsets);
    geo.setAttribute('aGround', this.ground);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      uniforms: {
        uGlowColor: env.uniforms.uGlowColor,
        uLightDir: env.uniforms.uLightDir,
        uTime: env.uniforms.uTime,
        uCenter: env.uniforms.uFocus,
        uArea: { value: area },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
      },
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  update(dt, px, pz) {
    const { area } = this;
    const wrap = (v, c) => c + (((v - c + area / 2) % area) + area) % area - area / 2;
    this.seeds.forEach((s, i) => {
      s.x = wrap(s.x + s.vx * dt, px);
      s.z = wrap(s.z + s.vz * dt, pz);
      this.offsets.array[i * 4] = s.x;
      this.offsets.array[i * 4 + 1] = s.z;
      this.ground.array[i] = this.heightAt(s.x, s.z);
    });
    this.offsets.needsUpdate = true;
    this.ground.needsUpdate = true;
  }
}
