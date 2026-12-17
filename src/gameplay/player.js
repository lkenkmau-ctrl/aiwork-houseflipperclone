// First-person player controller: PointerLock + WASD + physics body.
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

const EYE_HEIGHT = 1.55;
const WALK_SPEED = 4.2;
const SPRINT_SPEED = 6.8;
const JUMP_SPEED = 7.0;

export class Player {
  constructor(camera, domElement, physics) {
    this.camera = camera;
    this.physics = physics;
    this.controls = new PointerLockControls(camera, domElement);
    this.enabled = false;

    this.keys = new Set();
    this.sensitivity = 0.0022;
    this._velocity = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._wasJump = false;
    this._headBob = 0;
    this.baseEye = EYE_HEIGHT;

    camera.rotation.order = 'YXZ';
    // PointerLockControls applies mouse look itself (rate = 0.002 * pointerSpeed).
    this.controls.pointerSpeed = 1.0;

    this._onKeyDown = (e) => {
      if (!this.enabled) return;
      this.keys.add(e.code);
      if (e.code === 'Space') e.preventDefault();
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
  }

  /** v ~ 0.3..2.5 multiplier of the default look speed. */
  setSensitivity(v) {
    this.sensitivity = v;
    this.controls.pointerSpeed = v;
  }

  dispose() {
    this.enabled = false;
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    try {
      this.controls.disconnect?.();
    } catch { /* older three builds */ }
  }

  lock() {
    this.controls.lock();
  }

  unlock() {
    this.controls.unlock();
  }

  get isLocked() {
    return this.controls.isLocked;
  }

  spawn(x, y, z) {
    if (this.physics.playerBody) this.physics.removeBody(this.physics.playerBody);
    this.physics.addPlayer({ x, y: y + 0.45, z });
    this.camera.position.set(x, y + EYE_HEIGHT, z);
    // Face into the connected rooms rather than out through the first window.
    this.camera.rotation.set(0, -Math.PI / 2, 0);
  }

  get position() {
    return this.physics.playerBody.position;
  }

  /** Movement update — run every frame while playing. */
  update(dt) {
    if (!this.enabled || !this.physics.playerBody) return;
    const body = this.physics.playerBody;

    const forward = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    const back = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight');
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const jump = this.keys.has('Space');

    // Camera-relative direction on the XZ plane.
    this.camera.getWorldDirection(this._dir);
    this._dir.y = 0;
    this._dir.normalize();
    const rightVec = new THREE.Vector3().crossVectors(this._dir, new THREE.Vector3(0, 1, 0));

    const wish = new THREE.Vector3();
    if (forward) wish.add(this._dir);
    if (back) wish.sub(this._dir);
    if (left) wish.sub(rightVec);
    if (right) wish.add(rightVec);
    if (wish.lengthSq() > 0) wish.normalize();

    const speed = sprint ? SPRINT_SPEED : WALK_SPEED;
    const target = { x: wish.x * speed, z: wish.z * speed };

    // Crisp acceleration on the ground, reduced control in the air.
    const grounded = this.physics.isGrounded();
    const accel = grounded ? 14 : 3.5;
    body.velocity.x += (target.x - body.velocity.x) * Math.min(1, accel * dt);
    body.velocity.z += (target.z - body.velocity.z) * Math.min(1, accel * dt);

    if (jump && grounded && !this._wasJump) {
      body.velocity.y = JUMP_SPEED;
    }
    this._wasJump = jump;

    // Keep the camera glued to the body + subtle head bob while walking.
    const moving = wish.lengthSq() > 0.01 && grounded;
    this._headBob += dt * (sprint ? 13 : 9);
    const bob = moving ? Math.sin(this._headBob) * 0.035 : 0;
    this.camera.position.set(
      body.position.x,
      body.position.y + 0.62 + this.baseEye - 1.0 + bob,
      body.position.z
    );
  }
}
