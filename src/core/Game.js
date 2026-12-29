import * as THREE from 'three';
import { Input } from './Input.js';
import { Player } from './Player.js';
import { PostFX } from './PostFX.js';
import { damp, lerp } from './math.js';

const MAX_PIXEL_RATIO = 1.25;
const MAX_STEP = 0.05;

export class Game {
  constructor(canvas) {
    // The game this imitates did all of its lighting and blending in gamma space.
    THREE.ColorManagement.enabled = false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.canvas = canvas;
    this.postfx = new PostFX(this.renderer);
    this.input = new Input(canvas);
    this.player = new Player();
    this.world = null;
    this.playing = false;
    this.fade = 0;
    this.last = 0;
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.renderer.setAnimationLoop((now) => this.tick(now));
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.postfx.setSize(Math.round(w * ratio), Math.round(h * ratio));
    this.player.camera.aspect = w / h;
  }

  open(definition) {
    this.world?.dispose();
    this.world = definition.build();
    this.postfx.configure(this.world.postfx);
    this.player.spawn(this.world, this.world.spawn);
    this.world.prepare(this.player.position.x, this.player.position.z);
    this.fade = 0;
  }

  setPlaying(playing) {
    this.playing = playing;
    this.input.setEnabled(playing);
    if (playing) this.input.lockPointer();
  }

  tick(now) {
    const dt = Math.min(MAX_STEP, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.step(dt);
  }

  step(dt) {
    if (!this.world) return;
    this.player.update(dt, this.input, this.world);
    this.world.update(dt, this.player.position);
    this.fade = lerp(this.fade, this.playing ? 1 : 0.55, damp(1.6, dt));
    this.postfx.render(this.world.scene, this.player.camera, this.world.time, this.fade);
  }
}
