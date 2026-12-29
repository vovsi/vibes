import * as THREE from 'three';
import { clamp, damp, lerp } from './math.js';

const EYE_HEIGHT = 1.68;
const RADIUS = 0.32;
const WALK_SPEED = 1.8;
const FAST_SPEED = 3.7;
const JUMP_SPEED = 4.2;
const GRAVITY = 13;

const MOUSE_SPEED = 0.0022;
const PITCH_LIMIT = 1.5;
const FOV = 68;
const ZOOM_MIN = 1.5;
const ZOOM_MAX = 10;

// First-person walker: owns the camera, the body is never rendered.
export class Player {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.08, 600);
    this.camera.rotation.order = 'YXZ';
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = true;
    this.dip = 0;
    this.feet = 0;
    this.zoomLevel = 3;
    this.zoomBlend = 0;
  }

  spawn(world, { x, z, yaw, pitch = 0 }) {
    this.position.set(x, world.terrainHeight(x, z), z);
    this.feet = this.position.y;
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = pitch;
    this.zoomBlend = 0;
  }

  update(dt, input, world) {
    this.look(dt, input.consumeLook());
    this.walk(dt, input, world);
    this.placeCamera();
  }

  look(dt, { x, y, wheel, zooming }) {
    this.zoomBlend = lerp(this.zoomBlend, zooming ? 1 : 0, damp(9, dt));
    if (zooming) this.zoomLevel = clamp(this.zoomLevel * 0.87 ** wheel, ZOOM_MIN, ZOOM_MAX);
    this.zoom = this.zoomLevel ** this.zoomBlend;
    this.yaw -= (x * MOUSE_SPEED) / this.zoom;
    this.pitch = clamp(this.pitch - (y * MOUSE_SPEED) / this.zoom, -PITCH_LIMIT, PITCH_LIMIT);
  }

  walk(dt, input, world) {
    const { position, velocity: v } = this;
    const forward = input.axis('forward', 'back');
    const right = input.axis('right', 'left');
    const length = Math.hypot(forward, right) || 1;
    const speed = input.held.has('fast') ? FAST_SPEED : WALK_SPEED;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const k = damp(this.grounded ? 9 : 1.5, dt);
    v.x = lerp(v.x, ((-sin * forward + cos * right) / length) * speed, k);
    v.z = lerp(v.z, ((-cos * forward - sin * right) / length) * speed, k);

    if (this.grounded && input.held.has('jump')) {
      v.y = JUMP_SPEED;
      this.grounded = false;
    }

    position.x += v.x * dt;
    position.z += v.z * dt;
    world.resolve(position, RADIUS);

    const ground = world.groundAt(position.x, position.z, position.y);
    if (this.grounded && position.y - ground < 0.5) {
      position.y = ground;
      v.y = 0;
    } else {
      this.grounded = false;
      v.y -= GRAVITY * dt;
      position.y += v.y * dt;
      if (position.y <= ground) {
        position.y = ground;
        this.dip = Math.min(0.22, -v.y * 0.035);
        v.y = 0;
        this.grounded = true;
      }
    }

    this.dip = lerp(this.dip, 0, damp(7, dt));
    // Stepping onto logs and stones is smoothed so the view does not jerk.
    this.feet = this.grounded ? lerp(this.feet, position.y, damp(13, dt)) : position.y;
  }

  placeCamera() {
    const { camera } = this;
    camera.position.set(this.position.x, this.feet + EYE_HEIGHT - this.dip, this.position.z);
    camera.rotation.set(this.pitch - this.dip * 0.25, this.yaw, 0);
    camera.fov = (Math.atan(Math.tan((FOV * Math.PI) / 360) / this.zoom) * 360) / Math.PI;
    camera.updateProjectionMatrix();
  }
}
