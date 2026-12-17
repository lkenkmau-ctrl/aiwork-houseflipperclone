// Scene, renderer, camera and lighting setup.
import * as THREE from 'three';

export const ROOM_HEIGHT = 2.6;

/**
 * Owns renderer / scene / camera and the render loop.
 */
export class SceneManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87a6c3);
    this.scene.fog = new THREE.Fog(0x87a6c3, 60, 160);

    this.camera = new THREE.PerspectiveCamera(
      72,
      window.innerWidth / window.innerHeight,
      0.05,
      300
    );
    this.camera.position.set(0, 1.6, 4);
    // Camera must live in the scene graph so its view-model children render.
    this.scene.add(this.camera);

    this._buildLights();
    this._buildWorldShell();

    this._updateCallback = null;
    this._running = false;
    this._lastTime = 0;
    this.clock = new THREE.Clock();

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xcfe6ff, 0x554a3c, 0.55);
    this.scene.add(hemi);
    this.hemi = hemi;

    const ambient = new THREE.AmbientLight(0xffffff, 0.28);
    this.scene.add(ambient);
    this.ambient = ambient;

    // Sun: casts shadows through the windows.
    const sun = new THREE.DirectionalLight(0xfff2dd, 1.9);
    sun.position.set(28, 42, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 140;
    const s = 40;
    sun.shadow.camera.left = -s;
    sun.shadow.camera.right = s;
    sun.shadow.camera.top = s;
    sun.shadow.camera.bottom = -s;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
  }

  _buildWorldShell() {
    // Large grassy ground around the house so exteriors are not empty.
    const groundMat = new THREE.MeshStandardMaterial({ color: 0x5d7a3e, roughness: 1 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;
  }

  /** Reposition the sun so it always shines into the current house. */
  focusSun(x, z, radius = 30) {
    this.sun.position.set(x + radius * 0.7, radius * 1.35, z + radius * 0.45);
    this.sun.target.position.set(x, 0, z);
    this.sun.target.updateMatrixWorld();
  }

  start(updateFn) {
    this._updateCallback = updateFn;
    if (this._running) return;
    this._running = true;
    this._lastTime = performance.now();
    this.clock.start();
    const loop = (now) => {
      if (!this._running) return;
      const dt = Math.min((now - this._lastTime) / 1000, 0.1);
      this._lastTime = now;
      if (this._updateCallback) this._updateCallback(dt, now);
      this.renderer.render(this.scene, this.camera);
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }

  stop() {
    this._running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
