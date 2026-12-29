import * as THREE from 'three';
import { ATMOSPHERE_GLSL } from '../core/materials.js';
import { paint } from '../core/textures.js';

const VS = /* glsl */`
  varying vec3 vDir;
  void main() {
    vDir = position;
    vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

const FS = /* glsl */`
  varying vec3 vDir;
  uniform vec3 uHorizon;
  uniform vec3 uZenith;
  uniform vec3 uCloudColor;
  uniform float uCloudCover;
  uniform float uMoonSize;
  uniform float uTime;
  uniform sampler2D tMoon;
  ${ATMOSPHERE_GLSL}
  float hash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(vec3(i, 1.0)), hash(vec3(i + vec2(1.0, 0.0), 1.0)), f.x),
               mix(hash(vec3(i + vec2(0.0, 1.0), 1.0)), hash(vec3(i + vec2(1.0, 1.0), 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float s = 0.0; float a = 0.5;
    for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
    return s;
  }
  void main() {
    vec3 dir = normalize(vDir);
    float up = max(dir.y, 0.0);
    vec3 c = mix(uHorizon, uZenith, smoothstep(0.02, 0.55, up));

    vec3 cell = dir * 95.0;
    vec3 id = floor(cell);
    float h = hash(id);
    float star = step(0.985, h) * smoothstep(0.32, 0.0, length(fract(cell) - 0.5));
    star *= 0.6 + 0.4 * sin(uTime * (1.0 + h * 40.0 - 39.0) * 3.0 + h * 900.0);
    c += vec3(0.75, 0.82, 1.0) * star * smoothstep(0.12, 0.45, up);

    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), uLightDir));
    vec3 top = cross(uLightDir, side);
    vec2 m = vec2(dot(dir, side), dot(dir, top)) / uMoonSize;
    vec4 moon = dot(dir, uLightDir) > 0.0 && max(abs(m.x), abs(m.y)) < 1.0 ? texture2D(tMoon, m * 0.5 + 0.5) : vec4(0.0);
    c = mix(c, moon.rgb * vec3(0.66, 0.68, 0.7), moon.a);

    vec2 cp = dir.xz / (up + 0.18);
    float n = fbm(cp * 1.3 + vec2(uTime * 0.006, uTime * 0.003));
    float cloud = smoothstep(uCloudCover, uCloudCover + 0.32, n) * smoothstep(0.0, 0.16, up);
    float lit = pow(max(dot(dir, uLightDir), 0.0), 9.0);
    vec3 cloudColor = uCloudColor * (0.55 + 0.9 * (1.0 - n)) + uGlowColor * lit * (1.3 - n) * 1.3;
    c = mix(c, cloudColor, cloud * 0.88);

    c = mix(atmosphereColor(uHorizon, dir), c + uGlowColor * lit * 0.35, smoothstep(0.03, 0.34, up));
    gl_FragColor = vec4(c, 1.0);
  }
`;

function moonTexture() {
  const canvas = paint(128, 128, 7, (ctx, w, h, rand) => {
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = '#d9dcd6';
    ctx.fill();
    ctx.clip();
    for (let i = 0; i < 26; i++) {
      const r = 4 + rand() * 18;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(84,92,102,${0.25 + rand() * 0.35})`);
      g.addColorStop(1, 'rgba(84,92,102,0)');
      ctx.save();
      ctx.translate(rand() * w, rand() * h);
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
  });
  // Sampled with discontinuous coordinates: mipmaps would draw a square around the disc.
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

export function createSky(env, { zenith, cloudColor, cloudCover = 0.42, moonSize = 0.045 }) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(10, 32, 24),
    new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        ...env.uniforms,
        uHorizon: { value: env.fog.color },
        uZenith: { value: new THREE.Color(zenith) },
        uCloudColor: { value: new THREE.Color(cloudColor) },
        uCloudCover: { value: cloudCover },
        uMoonSize: { value: moonSize },
        tMoon: { value: moonTexture() },
      },
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
