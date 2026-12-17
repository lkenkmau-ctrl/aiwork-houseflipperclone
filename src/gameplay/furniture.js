// Furniture catalogue + placement system (ghost preview, rotation, snap).
import * as THREE from 'three';

// ------------------------------------------------------------- builders
// Each builder returns a THREE.Group sized roughly to `size` [w,h,d] metres.
// All geometry is procedural (documented as fallback in README/CREDITS).

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: opts.roughness ?? 0.8, metalness: opts.metalness ?? 0.05, ...opts });

const box = (w, h, d, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

const cyl = (rt, rb, h, material, x = 0, y = 0, z = 0, seg = 14) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
};

export const BUILDERS = {
  chair() {
    const g = new THREE.Group();
    const wood = mat('#8a5a3b', { roughness: 0.7 });
    const seat = mat('#b33a3a', { roughness: 0.95 });
    g.add(box(0.44, 0.06, 0.44, seat, 0, 0.45, 0));
    g.add(box(0.44, 0.5, 0.06, wood, 0, 0.72, -0.2));
    for (const [sx, sz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) {
      g.add(cyl(0.025, 0.03, 0.45, wood, sx, 0.22, sz, 8));
    }
    return g;
  },
  table() {
    const g = new THREE.Group();
    const wood = mat('#9a6a42', { roughness: 0.65 });
    g.add(box(1.3, 0.07, 0.8, wood, 0, 0.74, 0));
    for (const [sx, sz] of [[-0.58, -0.33], [0.58, -0.33], [-0.58, 0.33], [0.58, 0.33]]) {
      g.add(box(0.07, 0.72, 0.07, wood, sx, 0.36, sz));
    }
    return g;
  },
  sofa() {
    const g = new THREE.Group();
    const fabric = mat('#4a6fa5', { roughness: 1 });
    const dark = mat('#3d5a80', { roughness: 1 });
    g.add(box(1.9, 0.35, 0.85, fabric, 0, 0.28, 0));
    g.add(box(1.9, 0.5, 0.22, dark, 0, 0.62, -0.33));
    g.add(box(0.24, 0.55, 0.85, dark, -0.86, 0.5, 0));
    g.add(box(0.24, 0.55, 0.85, dark, 0.86, 0.5, 0));
    g.add(box(0.8, 0.14, 0.6, fabric, -0.42, 0.5, 0.05));
    g.add(box(0.8, 0.14, 0.6, fabric, 0.42, 0.5, 0.05));
    return g;
  },
  bed() {
    const g = new THREE.Group();
    const frame = mat('#6f4e37', { roughness: 0.7 });
    const sheet = mat('#e8e6df', { roughness: 1 });
    const blanket = mat('#7c9cbf', { roughness: 1 });
    g.add(box(1.5, 0.28, 2.0, frame, 0, 0.2, 0));
    g.add(box(1.44, 0.16, 1.94, sheet, 0, 0.42, 0));
    g.add(box(1.44, 0.1, 1.2, blanket, 0, 0.5, 0.35));
    g.add(box(1.5, 0.7, 0.1, frame, 0, 0.55, -1.0));
    g.add(box(0.5, 0.12, 0.35, sheet, -0.35, 0.55, -0.75));
    g.add(box(0.5, 0.12, 0.35, sheet, 0.35, 0.55, -0.75));
    return g;
  },
  wardrobe() {
    const g = new THREE.Group();
    const wood = mat('#5f4632', { roughness: 0.6 });
    const doorMat = mat('#74543c', { roughness: 0.55 });
    g.add(box(1.2, 2.0, 0.55, wood, 0, 1.0, 0));
    g.add(box(0.56, 1.9, 0.04, doorMat, -0.3, 1.0, 0.29));
    g.add(box(0.56, 1.9, 0.04, doorMat, 0.3, 1.0, 0.29));
    const knob = mat('#d9d9d9', { metalness: 0.85, roughness: 0.25 });
    g.add(cyl(0.02, 0.02, 0.1, knob, -0.06, 1.05, 0.32, 8));
    g.add(cyl(0.02, 0.02, 0.1, knob, 0.06, 1.05, 0.32, 8));
    return g;
  },
  lamp() {
    const g = new THREE.Group();
    const metal = mat('#3a3a3a', { metalness: 0.7, roughness: 0.35 });
    const shade = new THREE.MeshStandardMaterial({
      color: '#f5e9c9',
      roughness: 0.9,
      emissive: '#f5e9c9',
      emissiveIntensity: 0.35,
      side: THREE.DoubleSide,
    });
    g.add(cyl(0.16, 0.2, 0.04, metal, 0, 0.02, 0));
    g.add(cyl(0.02, 0.02, 1.4, metal, 0, 0.72, 0, 10));
    const shadeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.3, 16, 1, true), shade);
    shadeMesh.position.y = 1.5;
    shadeMesh.castShadow = true;
    g.add(shadeMesh);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 10, 10),
      new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#ffe9a8', emissiveIntensity: 1.4 })
    );
    bulb.position.y = 1.45;
    g.add(bulb);
    return g;
  },
  rug() {
    const g = new THREE.Group();
    const base = mat('#a54f4f', { roughness: 1 });
    const pattern = mat('#d9c9a3', { roughness: 1 });
    const r = box(1.8, 0.03, 1.2, base, 0, 0.02, 0);
    r.castShadow = false;
    g.add(r);
    const inner = box(1.5, 0.01, 0.9, pattern, 0, 0.04, 0);
    inner.castShadow = false;
    g.add(inner);
    return g;
  },
  plant() {
    const g = new THREE.Group();
    const pot = mat('#b5651d', { roughness: 0.85 });
    const leaf = mat('#3f7d3a', { roughness: 0.9 });
    g.add(cyl(0.18, 0.14, 0.3, pot, 0, 0.15, 0));
    g.add(cyl(0.03, 0.05, 0.5, mat('#5a4632'), 0, 0.5, 0, 8));
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.16 + Math.random() * 0.1, 8, 6), leaf);
      const a = (i / 6) * Math.PI * 2;
      s.position.set(Math.cos(a) * 0.16, 0.75 + Math.sin(i * 1.7) * 0.15, Math.sin(a) * 0.16);
      s.scale.y = 0.7;
      s.castShadow = true;
      g.add(s);
    }
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), leaf);
    top.position.y = 0.95;
    top.castShadow = true;
    g.add(top);
    return g;
  },
  tv() {
    const g = new THREE.Group();
    const dark = mat('#1c1c1e', { roughness: 0.4, metalness: 0.3 });
    const screen = new THREE.MeshStandardMaterial({
      color: '#101418',
      roughness: 0.15,
      metalness: 0.4,
      emissive: '#16324a',
      emissiveIntensity: 0.5,
    });
    g.add(box(1.1, 0.65, 0.06, dark, 0, 1.0, 0));
    const scr = box(1.02, 0.57, 0.01, screen, 0, 1.0, 0.035);
    scr.castShadow = false;
    g.add(scr);
    g.add(box(0.4, 0.5, 0.3, dark, 0, 0.25, 0));
    g.add(box(0.6, 0.05, 0.35, dark, 0, 0.52, 0));
    return g;
  },
  shelf() {
    const g = new THREE.Group();
    const wood = mat('#7a5c40', { roughness: 0.75 });
    g.add(box(0.9, 1.8, 0.3, wood, 0, 0.9, 0));
    const inner = mat('#5f4632', { roughness: 0.85 });
    for (const y of [0.45, 0.9, 1.35]) {
      g.add(box(0.8, 0.04, 0.26, inner, 0, y, 0.02));
    }
    // some books
    const colors = ['#a33b3b', '#3b5fa3', '#3ba36f', '#a3903b'];
    colors.forEach((c, i) => {
      g.add(box(0.05, 0.24, 0.18, mat(c), -0.3 + i * 0.08, 1.08, 0.03));
    });
    return g;
  },
  fridge() {
    const g = new THREE.Group();
    const steel = mat('#cfd4d8', { metalness: 0.65, roughness: 0.3 });
    g.add(box(0.7, 1.8, 0.7, steel, 0, 0.9, 0));
    const line = box(0.68, 0.02, 0.02, mat('#8b9196'), 0, 1.25, 0.36);
    g.add(line);
    const handle = mat('#9aa0a6', { metalness: 0.8, roughness: 0.25 });
    g.add(box(0.03, 0.5, 0.04, handle, 0.28, 1.5, 0.37));
    g.add(box(0.03, 0.35, 0.04, handle, 0.28, 0.9, 0.37));
    return g;
  },
  desk() {
    const g = new THREE.Group();
    const top = mat('#c9a227', { roughness: 0.6 });
    const leg = mat('#3a3a3a', { metalness: 0.6, roughness: 0.4 });
    g.add(box(1.4, 0.06, 0.7, top, 0, 0.75, 0));
    for (const [sx, sz] of [[-0.65, -0.3], [0.65, -0.3], [-0.65, 0.3], [0.65, 0.3]]) {
      g.add(box(0.05, 0.75, 0.05, leg, sx, 0.375, sz));
    }
    // monitor
    const dark = mat('#22242a', { roughness: 0.4 });
    g.add(box(0.5, 0.34, 0.03, dark, 0, 1.05, -0.2));
    g.add(box(0.06, 0.2, 0.06, dark, 0, 0.87, -0.2));
    g.add(box(0.3, 0.02, 0.18, dark, 0, 0.79, -0.2));
    return g;
  },
  mirror() {
    const g = new THREE.Group();
    const frame = mat('#d9c46a', { metalness: 0.7, roughness: 0.3 });
    const glass = new THREE.MeshStandardMaterial({
      color: '#cfe0ea',
      metalness: 0.9,
      roughness: 0.08,
    });
    g.add(box(0.7, 1.0, 0.05, frame, 0, 1.4, 0));
    const gl = box(0.6, 0.9, 0.02, glass, 0, 1.4, 0.03);
    gl.castShadow = false;
    g.add(gl);
    return g;
  },
  door() {
    const g = new THREE.Group();
    const m = mat('#8a5a3b', { roughness: 0.65 });
    g.add(box(0.9, 2.0, 0.06, m, 0, 1.0, 0));
    return g;
  },
  window() {
    const g = new THREE.Group();
    const frame = mat('#f4f4f4', { roughness: 0.5 });
    g.add(box(1.4, 0.08, 0.1, frame, 0, 0, 0));
    g.add(box(1.4, 0.08, 0.1, frame, 0, 1.2, 0));
    g.add(box(0.08, 1.2, 0.1, frame, -0.7, 0.6, 0));
    g.add(box(0.08, 1.2, 0.1, frame, 0.7, 0.6, 0));
    return g;
  },
  hammer() {
    const g = new THREE.Group();
    const handle = mat('#a5763f', { roughness: 0.7 });
    const head = mat('#6f7378', { metalness: 0.8, roughness: 0.35 });
    g.add(cyl(0.02, 0.025, 0.34, handle, 0, 0, 0, 8));
    const h = box(0.16, 0.07, 0.07, head, 0, 0.17, 0);
    g.add(h);
    return g;
  },
  brush() {
    const g = new THREE.Group();
    const handle = mat('#c9a227', { roughness: 0.6 });
    const bristles = mat('#5f4632', { roughness: 1 });
    g.add(box(0.05, 0.3, 0.05, handle, 0, 0.15, 0));
    g.add(box(0.13, 0.09, 0.06, bristles, 0, 0.33, 0));
    return g;
  },
  mop() {
    const g = new THREE.Group();
    const pole = mat('#8b9196', { metalness: 0.6, roughness: 0.4 });
    const head = mat('#b8bcc2', { roughness: 1 });
    g.add(cyl(0.015, 0.015, 1.1, pole, 0, 0.55, 0, 8));
    g.add(box(0.3, 0.06, 0.1, head, 0, 0.05, 0));
    for (let i = 0; i < 6; i++) {
      g.add(box(0.03, 0.1, 0.08, mat('#d8d4cc'), -0.12 + i * 0.05, 0, 0));
    }
    return g;
  },
  sponge() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.09), mat('#e3c713', { roughness: 1 }));
    body.castShadow = true;
    g.add(body);
    const scrub = box(0.14, 0.02, 0.09, mat('#2f6f4f', { roughness: 1 }), 0, 0.04, 0);
    g.add(scrub);
    return g;
  },
  statue() {
    const g = new THREE.Group();
    g.add(box(0.5, 0.3, 0.5, mat('#7d7d85', { roughness: 0.9 }), 0, 0.15, 0));
    const body = cyl(0.12, 0.18, 0.9, mat('#b8a06a', { metalness: 0.7, roughness: 0.4 }), 0, 0.75, 0);
    g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), mat('#b8a06a', { metalness: 0.7, roughness: 0.4 }));
    head.position.y = 1.32;
    head.castShadow = true;
    g.add(head);
    return g;
  },
  trophy() {
    const g = new THREE.Group();
    const gold = mat('#e6b422', { metalness: 0.85, roughness: 0.25 });
    g.add(cyl(0.16, 0.2, 0.08, mat('#3a3a3a'), 0, 0.04, 0));
    g.add(cyl(0.04, 0.04, 0.2, gold, 0, 0.16, 0, 8));
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), gold);
    cup.rotation.x = Math.PI;
    cup.position.y = 0.44;
    cup.castShadow = true;
    g.add(cup);
    return g;
  },
  avocado() {
    const g = new THREE.Group();
    const skin = mat('#3f5e2a', { roughness: 0.95 });
    const flesh = mat('#d8e6a2', { roughness: 0.8 });
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), skin);
    outer.scale.set(1, 1.35, 1);
    outer.castShadow = true;
    g.add(outer);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), flesh);
    inner.scale.set(1, 1.3, 1);
    inner.position.set(0.03, 0, 0.05);
    g.add(inner);
    g.position.y = 0.18;
    return g;
  },
  boombox() {
    const g = new THREE.Group();
    const shell = mat('#2b2b30', { roughness: 0.5, metalness: 0.3 });
    g.add(box(0.55, 0.3, 0.18, shell, 0, 0.15, 0));
    const spk = mat('#55555e', { roughness: 0.8 });
    g.add(cyl(0.09, 0.09, 0.03, spk, -0.16, 0.15, 0.1, 12));
    g.add(cyl(0.09, 0.09, 0.03, spk, 0.16, 0.15, 0.1, 12));
    g.add(box(0.16, 0.08, 0.02, mat('#888', { metalness: 0.6 }), 0, 0.22, 0.1));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.015, 6, 14, Math.PI), shell);
    handle.position.y = 0.3;
    g.add(handle);
    return g;
  },
  wicker() {
    const g = new THREE.Group();
    const w = mat('#c9a06a', { roughness: 1 });
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.3, 14, 1, true), w);
    basket.position.y = 0.15;
    basket.castShadow = true;
    g.add(basket);
    g.add(cyl(0.19, 0.19, 0.03, w, 0, 0.02, 0, 14));
    return g;
  },
  bricks() {
    const g = new THREE.Group();
    const b = mat('#9d4f3c', { roughness: 1 });
    for (let i = 0; i < 5; i++) {
      const row = Math.floor(i / 3);
      const col = i % 3;
      g.add(box(0.26, 0.09, 0.13, b, (col - 1) * 0.27 + row * 0.13, 0.05 + row * 0.1, (row - 0.5) * 0.15));
    }
    return g;
  },
};

// ------------------------------------------------------------- catalogue
export const FURNITURE_CATALOG = [
  { id: 'chair', name: 'Стул', price: 45, size: [0.5, 0.95, 0.5], category: 'seating' },
  { id: 'table', name: 'Стол', price: 120, size: [1.3, 0.8, 0.8], category: 'tables' },
  { id: 'sofa', name: 'Диван', price: 340, size: [2.0, 0.9, 0.9], category: 'seating' },
  { id: 'bed', name: 'Кровать', price: 420, size: [1.5, 1.0, 2.1], category: 'bedroom' },
  { id: 'wardrobe', name: 'Шкаф', price: 290, size: [1.2, 2.0, 0.6], category: 'storage' },
  { id: 'lamp', name: 'Торшер', price: 85, size: [0.5, 1.7, 0.5], category: 'lighting' },
  { id: 'rug', name: 'Ковёр', price: 130, size: [1.8, 0.06, 1.2], category: 'decor' },
  { id: 'plant', name: 'Растение', price: 55, size: [0.6, 1.1, 0.6], category: 'decor' },
  { id: 'tv', name: 'Телевизор', price: 380, size: [1.1, 1.3, 0.4], category: 'electronics' },
  { id: 'shelf', name: 'Стеллаж', price: 160, size: [0.9, 1.8, 0.35], category: 'storage' },
  { id: 'fridge', name: 'Холодильник', price: 460, size: [0.7, 1.8, 0.7], category: 'appliances' },
  { id: 'desk', name: 'Письменный стол', price: 210, size: [1.4, 1.3, 0.7], category: 'tables' },
  { id: 'mirror', name: 'Зеркало', price: 95, size: [0.7, 1.9, 0.1], category: 'decor' },
  { id: 'statue', name: 'Статуэтка', price: 85, size: [0.5, 1.5, 0.5], category: 'decor' },
  { id: 'trophy', name: 'Кубок', price: 60, size: [0.4, 0.6, 0.4], category: 'decor' },
  { id: 'avocado', name: 'Авокадо (декор)', price: 25, size: [0.3, 0.4, 0.3], category: 'decor' },
  { id: 'boombox', name: 'Магнитофон', price: 140, size: [0.6, 0.45, 0.25], category: 'electronics' },
  { id: 'wicker', name: 'Плетёная корзина', price: 45, size: [0.5, 0.4, 0.5], category: 'decor' },
  { id: 'bricks', name: 'Стопка кирпичей', price: 30, size: [0.8, 0.3, 0.4], category: 'decor' },
  { id: 'light_fixture', name: 'Светильник', price: 95, size: [0.5, 0.6, 0.5], category: 'lighting' },
];

export const SHOP_MATERIALS = [
  { id: 'paint_white', name: 'Краска «Белый»', price: 40, color: '#f2efe9', type: 'paint' },
  { id: 'paint_sand', name: 'Краска «Песочный»', price: 45, color: '#e6d5b8', type: 'paint' },
  { id: 'paint_mint', name: 'Краска «Мятный»', price: 50, color: '#cfe8dc', type: 'paint' },
  { id: 'paint_sky', name: 'Краска «Небесный»', price: 50, color: '#c9ddf0', type: 'paint' },
  { id: 'paint_rose', name: 'Краска «Розовый»', price: 55, color: '#f0d4d8', type: 'paint' },
  { id: 'paint_graphite', name: 'Краска «Графит»', price: 60, color: '#5b5f66', type: 'paint' },
  { id: 'paint_terra', name: 'Краска «Терракота»', price: 55, color: '#d99a72', type: 'paint' },
  { id: 'paint_olive', name: 'Краска «Оливковый»', price: 55, color: '#b8bd8e', type: 'paint' },
];

export function getCatalogItem(id) {
  return FURNITURE_CATALOG.find((c) => c.id === id);
}

// ------------------------------------------------------------- system
export class FurnitureSystem {
  constructor({ scene, physics, audio, assets = null }) {
    this.scene = scene;
    this.physics = physics;
    this.audio = audio;
    this.assets = assets;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.placed = []; // { id, itemId, name, object, body, room, rotation }
    this.ghost = null;
    this.ghostItemId = null;
    this.ghostRotation = 0;
    this.ghostValid = false;
    this.onPlaced = null; // (item) => void
    this._uid = 0;
    this._ghostMat = new THREE.MeshStandardMaterial({
      color: 0x35d07f,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    this._ghostBadMat = new THREE.MeshStandardMaterial({
      color: 0xe5484d,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
  }

  buildItem(itemId, { ghost = false } = {}) {
    const info = getCatalogItem(itemId);
    const builder = BUILDERS[itemId];
    let obj = null;
    // Prefer a real GLB model when scripts/fetch-assets.js provided one.
    if (this.assets) {
      const glb = this.assets.instance(itemId);
      if (glb) {
        // Normalise: fit into the catalog footprint, centre on X/Z, sit on floor.
        const container = new THREE.Group();
        const b = new THREE.Box3().setFromObject(glb);
        const sz = new THREE.Vector3();
        b.getSize(sz);
        let scale = 1;
        if (info && sz.x > 0.001 && sz.y > 0.001 && sz.z > 0.001) {
          scale = Math.min(
            info.size[0] / sz.x,
            info.size[1] / sz.y,
            info.size[2] / sz.z,
            6 // never blow up tiny models beyond6x
          );
        }
        glb.scale.setScalar(scale);
        const b2 = new THREE.Box3().setFromObject(glb);
        const c = b2.getCenter(new THREE.Vector3());
        glb.position.x -= c.x;
        glb.position.z -= c.z;
        glb.position.y -= b2.min.y;
        container.add(glb);
        obj = container;
      }
    }
    if (!obj) {
      obj = builder ? builder() : box(0.6, 0.6, 0.6, mat('#999999'));
    }
    obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = !ghost;
        o.receiveShadow = !ghost;
        o.userData = { ...o.userData, kind: 'furniture', itemId };
        if (ghost && o.material) {
          o.material = o.material.clone();
        }
      }
    });
    obj.userData = { kind: 'furniture', itemId, size: info ? info.size : [0.6, 0.6, 0.6] };
    return obj;
  }

  enterPlacement(itemId) {
    this.cancelPlacement();
    const info = getCatalogItem(itemId);
    if (!info) return false;
    const ghost = this.buildItem(itemId, { ghost: true });
    ghost.traverse((o) => {
      if (o.isMesh) o.material = this._ghostMat;
    });
    ghost.visible = false;
    this.group.add(ghost);
    this.ghost = ghost;
    this.ghostItemId = itemId;
    this.ghostRotation = 0;
    this.ghostSize = info.size;
    return true;
  }

  cancelPlacement() {
    if (this.ghost) this.group.remove(this.ghost);
    this.ghost = null;
    this.ghostItemId = null;
  }

  rotateGhost() {
    this.ghostRotation += Math.PI / 2;
  }

  /** Follow the camera raycast on the floor. */
  updateGhost(raycaster, house) {
    if (!this.ghost) return;
    const hits = raycaster.intersectObjects(
      house ? house.interactables.filter((m) => m.userData.kind === 'floor') : [],
      false
    );
    if (!hits.length) {
      this.ghost.visible = false;
      this.ghostValid = false;
      return;
    }
    const p = hits[0].point;
    // Snap to 0.25 m grid.
    const x = Math.round(p.x * 4) / 4;
    const z = Math.round(p.z * 4) / 4;
    this.ghost.visible = true;
    this.ghost.position.set(x, 0, z);
    this.ghost.rotation.y = this.ghostRotation;
    this.ghostValid = this._fitsRoom(x, z, house);
    const matToUse = this.ghostValid ? this._ghostMat : this._ghostBadMat;
    this.ghost.traverse((o) => {
      if (o.isMesh) o.material = matToUse;
    });
  }

  _fitsRoom(x, z, house) {
    if (!house) return true;
    const room = house.roomAt(x, z);
    return !!room;
  }

  confirmPlacement(roomName) {
    if (!this.ghost || !this.ghost.visible || !this.ghostValid) return null;
    const itemId = this.ghostItemId;
    const info = getCatalogItem(itemId);
    const pos = this.ghost.position.clone();
    const rot = this.ghostRotation;

    const obj = this.buildItem(itemId);
    obj.position.copy(pos);
    obj.rotation.y = rot;
    this.group.add(obj);

    // Static physics collider matching the bounding size.
    const [w, h, d] = info.size;
    const rotated = Math.abs(Math.sin(rot)) > 0.5;
    const hw = (rotated ? d : w) / 2;
    const hd = (rotated ? w : d) / 2;
    const body = this.physics.addStaticBox(
      { x: hw, y: Math.max(0.05, h / 2), z: hd },
      { x: pos.x, y: h / 2, z: pos.z },
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0))
    );

    const item = {
      id: `item_${++this._uid}_${itemId}`,
      itemId,
      name: info.name,
      price: info.price,
      object: obj,
      body,
      room: roomName || null,
      rotation: rot,
      position: { x: pos.x, y: 0, z: pos.z },
    };
    this.placed.push(item);
    this.cancelPlacement();
    if (this.audio) this.audio.play('place');
    if (this.onPlaced) this.onPlaced(item);
    return item;
  }

  /** Pick a placed item back up (returns price refund flag handled by caller). */
  pickupAt(raycaster) {
    const hits = raycaster.intersectObjects(this.group.children, true);
    if (!hits.length) return null;
    let o = hits[0].object;
    while (o && !(o.userData && o.userData.kind === 'furniture')) o = o.parent;
    if (!o) return null;
    const idx = this.placed.findIndex((p) => p.object === o);
    if (idx < 0) return null;
    const [item] = this.placed.splice(idx, 1);
    this.group.remove(item.object);
    if (item.body) this.physics.removeBody(item.body);
    if (this.audio) this.audio.play('pickup');
    return item;
  }

  /** Items of a set present in a room (for furnish task verification). */
  itemsInRoom(roomName) {
    return this.placed.filter((p) => p.room === roomName).map((p) => p.itemId);
  }

  hasItemInRoom(roomName, itemId) {
    return this.placed.some((p) => p.room === roomName && p.itemId === itemId);
  }

  countItemAnywhere(itemId) {
    return this.placed.filter((p) => p.itemId === itemId).length;
  }

  snapshot() {
    return this.placed.map((p) => ({
      itemId: p.itemId,
      x: p.position.x,
      z: p.position.z,
      rot: p.rotation,
      room: p.room,
    }));
  }

  restore(list, house) {
    for (const s of list || []) {
      const info = getCatalogItem(s.itemId);
      if (!info) continue;
      const obj = this.buildItem(s.itemId);
      obj.position.set(s.x, 0, s.z);
      obj.rotation.y = s.rot;
      this.group.add(obj);
      const [w, h, d] = info.size;
      const rotated = Math.abs(Math.sin(s.rot)) > 0.5;
      const hw = (rotated ? d : w) / 2;
      const hd = (rotated ? w : d) / 2;
      const body = this.physics.addStaticBox(
        { x: hw, y: Math.max(0.05, h / 2), z: hd },
        { x: s.x, y: h / 2, z: s.z },
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.rot, 0))
      );
      const room = s.room || (house ? (house.roomAt(s.x, s.z)?.name ?? null) : null);
      this.placed.push({
        id: `item_${++this._uid}_${s.itemId}`,
        itemId: s.itemId,
        name: info.name,
        price: info.price,
        object: obj,
        body,
        room,
        rotation: s.rot,
        position: { x: s.x, y: 0, z: s.z },
      });
    }
  }

  clear() {
    this.cancelPlacement();
    for (const p of this.placed) {
      this.group.remove(p.object);
      if (p.body) this.physics.removeBody(p.body);
    }
    this.placed = [];
  }
}
