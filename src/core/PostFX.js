import * as THREE from 'three';

const VS = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BLUR_FS = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D tSource;
  uniform vec2 uStep;
  void main() {
    vec3 c = texture2D(tSource, vUv).rgb * 0.227;
    c += (texture2D(tSource, vUv + uStep * 1.38).rgb + texture2D(tSource, vUv - uStep * 1.38).rgb) * 0.316;
    c += (texture2D(tSource, vUv + uStep * 3.23).rgb + texture2D(tSource, vUv - uStep * 3.23).rgb) * 0.0703;
    gl_FragColor = vec4(c, 1.0);
  }
`;

// San Andreas grades the frame by multiplying it with two time-of-day colours and adding
// a blurred copy on top; the same is done here.
const GRADE_FS = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D tScene;
  uniform sampler2D tBlur;
  uniform vec3 uFilter;
  uniform float uGlow;
  uniform float uSaturation;
  uniform float uContrast;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uTime;
  uniform float uFade;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec3 c = texture2D(tScene, vUv).rgb;
    c += texture2D(tBlur, vUv).rgb * uGlow;
    c *= uFilter;
    c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, uSaturation);
    c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);
    vec2 q = vUv - 0.5;
    c *= 1.0 - uVignette * smoothstep(0.25, 0.85, length(q));
    c += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * uGrain;
    gl_FragColor = vec4(c * uFade, 1.0);
  }
`;

export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.blurA = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.blurB = this.blurA.clone();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.blur = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: BLUR_FS, depthTest: false, depthWrite: false,
      uniforms: { tSource: { value: null }, uStep: { value: new THREE.Vector2() } },
    });
    this.grade = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: GRADE_FS, depthTest: false, depthWrite: false,
      uniforms: {
        tScene: { value: this.target.texture },
        tBlur: { value: this.blurA.texture },
        uFilter: { value: new THREE.Color(1, 1, 1) },
        uGlow: { value: 0 },
        uSaturation: { value: 1 },
        uContrast: { value: 0 },
        uVignette: { value: 0 },
        uGrain: { value: 0.012 },
        uTime: { value: 0 },
        uFade: { value: 1 },
      },
    });
  }

  configure({ filter = [1, 1, 1], glow = 0.2, saturation = 1, contrast = 0, vignette = 0, grain = 0.012 } = {}) {
    const u = this.grade.uniforms;
    u.uFilter.value.setRGB(...filter);
    u.uGlow.value = glow;
    u.uSaturation.value = saturation;
    u.uContrast.value = contrast;
    u.uVignette.value = vignette;
    u.uGrain.value = grain;
  }

  setSize(w, h) {
    this.target.setSize(w, h);
    const bw = Math.max(1, Math.round(w / 6));
    const bh = Math.max(1, Math.round(h / 6));
    this.blurA.setSize(bw, bh);
    this.blurB.setSize(bw, bh);
  }

  pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quad, this.camera);
  }

  render(scene, camera, time, fade) {
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);
    const { tSource, uStep } = this.blur.uniforms;
    tSource.value = this.target.texture;
    uStep.value.set(1 / this.blurA.width, 0);
    this.pass(this.blur, this.blurB);
    tSource.value = this.blurB.texture;
    uStep.value.set(0, 1 / this.blurA.height);
    this.pass(this.blur, this.blurA);
    this.grade.uniforms.uTime.value = time;
    this.grade.uniforms.uFade.value = fade;
    this.pass(this.grade, null);
  }
}
