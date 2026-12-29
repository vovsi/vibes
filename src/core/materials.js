import * as THREE from 'three';

// Everything in a scene shares one environment: fog, moon glow, wind, baked ground light.
export function createEnvironment({ fogColor, fogNear, fogFar, glowColor, lightDir, mist }) {
  const fog = new THREE.Fog(fogColor, fogNear, fogFar);
  return {
    fog,
    lightDir: lightDir.clone().normalize(),
    uniforms: {
      uTime: { value: 0 },
      uGlowColor: { value: new THREE.Color(glowColor) },
      uLightDir: { value: lightDir.clone().normalize() },
      uFocus: { value: new THREE.Vector3() },
      uMist: { value: new THREE.Vector3(mist.base, mist.height, mist.density) },
      uGroundLight: { value: null },
      uGroundLightRect: { value: new THREE.Vector3(0, 0, 1) },
    },
  };
}

export const ATMOSPHERE_GLSL = /* glsl */`
  uniform vec3 uGlowColor;
  uniform vec3 uLightDir;
  vec3 atmosphereColor(vec3 base, vec3 dir) {
    vec3 ray = normalize(dir);
    float d = max(dot(ray, uLightDir), 0.0);
    // Fog thins out overhead, so treetops must not end up brighter than the sky behind them.
    float high = smoothstep(0.05, 0.5, ray.y);
    return base * (1.0 - high * 0.4) + uGlowColor * (pow(d, 5.0) * 0.45 + pow(d, 28.0) * 0.55) * (1.0 - high * 0.75);
  }
`;

const VERTEX_HEAD = /* glsl */`
  varying vec3 vWorldPos;
  uniform float uTime;
  uniform vec3 uFocus;
  uniform vec2 uSway;
  uniform vec2 uShrink;
  attribute float aFlex;
`;

// Instances shrink away at the edge of their radius instead of popping.
const VERTEX_SWAY = /* glsl */`
  #ifdef USE_INSTANCING
    vec3 iOrigin = instanceMatrix[3].xyz;
    #ifdef HAS_SHRINK
      transformed *= 1.0 - smoothstep(uShrink.x, uShrink.y, distance(iOrigin.xz, uFocus.xz));
    #endif
    #ifdef HAS_SWAY
      float swayPhase = uTime * uSway.y + iOrigin.x * 0.35 + iOrigin.z * 0.21;
      float gust = 0.6 + 0.4 * sin(uTime * 0.23 + iOrigin.x * 0.02);
      transformed.x += aFlex * uSway.x * gust * (sin(swayPhase) + 0.4 * sin(swayPhase * 2.7 + position.y));
      transformed.z += aFlex * uSway.x * gust * 0.7 * cos(swayPhase * 0.8 + position.y * 0.6);
    #endif
  #endif
`;

const VERTEX_WORLD = /* glsl */`
  vec4 worldPos4 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    worldPos4 = instanceMatrix * worldPos4;
  #endif
  vWorldPos = (modelMatrix * worldPos4).xyz;
`;

const FRAGMENT_HEAD = /* glsl */`
  varying vec3 vWorldPos;
  uniform vec3 uMist;
  uniform float uTime;
  uniform sampler2D uGroundLight;
  uniform vec3 uGroundLightRect;
  ${ATMOSPHERE_GLSL}
  float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
  float bayer8(vec2 a) { return bayer2(a * 0.25) * 0.0625 + bayer2(a * 0.5) * 0.25 + bayer2(a); }
`;

// Twigs right in front of the eyes dissolve instead of being cut by the near plane.
const FRAGMENT_REVEAL = /* glsl */`
  #ifdef HAS_REVEAL
  {
    float keep = smoothstep(0.3, 1.1, length(vWorldPos - cameraPosition));
    if (keep < 0.999 && bayer8(gl_FragCoord.xy) >= keep) discard;
  }
  #endif
`;

const FRAGMENT_GROUND_LIGHT = /* glsl */`
  #ifdef HAS_GROUND_LIGHT
  {
    vec2 guv = (vWorldPos.xz - uGroundLightRect.xy) * uGroundLightRect.z;
    float edge = smoothstep(0.5, 0.42, max(abs(guv.x - 0.5), abs(guv.y - 0.5)));
    float lit = mix(0.5, texture2D(uGroundLight, guv).r, edge);
    reflectedLight.directDiffuse *= lit;
    reflectedLight.indirectDiffuse *= mix(0.7, 1.0, lit);
  }
  #endif
`;

const FRAGMENT_FOG = /* glsl */`
  #ifdef USE_FOG
  {
    vec3 viewRay = vWorldPos - cameraPosition;
    float viewDist = length(viewRay);
    float fogAmount = clamp((viewDist - fogNear) / (fogFar - fogNear), 0.0, 1.0);
    fogAmount = 1.0 - pow(1.0 - fogAmount, 1.6);
    float drift = 0.75 + 0.25 * sin(vWorldPos.x * 0.07 + uTime * 0.11) * sin(vWorldPos.z * 0.06 - uTime * 0.08);
    float low = 1.0 - smoothstep(uMist.x, uMist.x + uMist.y, vWorldPos.y);
    float mistAmount = low * drift * (1.0 - exp(-viewDist * uMist.z));
    fogAmount = 1.0 - (1.0 - fogAmount) * (1.0 - mistAmount);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, atmosphereColor(fogColor, viewRay), fogAmount);
  }
  #endif
`;

/**
 * Lambert material wired to the scene environment.
 * options: sway [amplitude, speed], shrink [start, end], reveal, groundLight, softNormals, splat { grass, dirt }
 */
export function worldMaterial(env, params, options = {}) {
  const material = new THREE.MeshLambertMaterial(params);
  const defines = {};
  if (options.sway) defines.HAS_SWAY = '';
  if (options.shrink) defines.HAS_SHRINK = '';
  if (options.reveal) defines.HAS_REVEAL = '';
  if (options.groundLight) defines.HAS_GROUND_LIGHT = '';
  material.defines = { ...material.defines, ...defines };

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, env.uniforms, {
      uSway: { value: new THREE.Vector2(...(options.sway ?? [0, 0])) },
      uShrink: { value: new THREE.Vector2(...(options.shrink ?? [0, 1])) },
    });
    let vs = shader.vertexShader;
    let fs = shader.fragmentShader;
    vs = vs.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`);
    vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_SWAY}`);
    vs = vs.replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_WORLD}`);
    fs = fs.replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`);
    fs = fs.replace('#include <map_fragment>', `${FRAGMENT_REVEAL}\n#include <map_fragment>`);
    fs = fs.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${FRAGMENT_GROUND_LIGHT}`);
    fs = fs.replace('#include <fog_fragment>', FRAGMENT_FOG);

    if (options.softNormals) {
      fs = fs.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    }

    if (options.splat) {
      shader.uniforms.uMapGrass = { value: options.splat.grass };
      shader.uniforms.uMapDirt = { value: options.splat.dirt };
      vs = vs.replace('#include <common>', '#include <common>\nattribute vec2 aSplat;\nvarying vec2 vSplat;');
      vs = vs.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = aSplat;');
      fs = fs.replace('#include <common>', '#include <common>\nvarying vec2 vSplat;\nuniform sampler2D uMapGrass;\nuniform sampler2D uMapDirt;');
      fs = fs.replace('#include <map_fragment>', /* glsl */`
        vec2 guv0 = vWorldPos.xz * 0.21;
        vec3 litter = texture2D(map, guv0).rgb;
        vec3 grass = texture2D(uMapGrass, guv0 * 1.13).rgb;
        vec3 dirt = texture2D(uMapDirt, guv0 * 0.87).rgb;
        float breakup = texture2D(map, vWorldPos.zx * 0.037).g - 0.3;
        vec3 ground = mix(litter, grass, smoothstep(0.25, 0.75, vSplat.x + breakup));
        ground = mix(ground, dirt, smoothstep(0.3, 0.7, vSplat.y + breakup * 0.8));
        ground *= 0.75 + 1.1 * texture2D(map, vWorldPos.xz * 0.023).g;
        diffuseColor.rgb *= ground;
      `);
    }
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  };
  const key = JSON.stringify([defines, !!options.softNormals, !!options.splat]);
  material.customProgramCacheKey = () => key;
  return material;
}
