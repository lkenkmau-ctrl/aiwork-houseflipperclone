// House builder + mutable house state (paint, grime, demolition, doors, windows).
import * as THREE from 'three';
import { ROOM_FLOOR_COLORS } from '../orders/orderTemplates.js';

const WALL_H = 2.6;
const WALL_T = 0.16;
const DOOR_H = 2.05;
const WINDOW_SILL = 0.9;
const WINDOW_TOP = 2.1;

let _uid = 0;
const uid = (p) => `${p}_${++_uid}`;

/**
 * Builds a physical house from an order's template and tracks every
 * interactive element (walls, ceilings, doors, grime objects).
 */
export class House {
  constructor({ scene, physics, order }) {
    this.scene = scene;
    this.physics = physics;
    this.order = order;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.walls = [];        // { id, idx, meshes, bodies, color, demolished, exterior }
    this.ceilings = [];     // { roomId, mesh, color }
    this.doors = [];        // { id, mesh, color, wallId }
    this.grime = [];        // { id, mesh, kind, room, removed, body? }
    this.interactables = []; // meshes raycastable by tools
    this.spawn = new THREE.Vector3(0, 0.2, 0);
    this._collapsing = [];  // active collapse animations
    this._disposed = false;
  }

  template() {
    return this.order._template;
  }

  // ---------------------------------------------------------------- build
  build(template) {
    this.order._template = template;
    const [W, D] = template.size;
    const style = template.style;

    // --- floors & ceilings (per room) ---
    for (const room of template.rooms) {
      const [x, z, w, d] = room.rect;
      const floorMat = new THREE.MeshStandardMaterial({
        color: ROOM_FLOOR_COLORS[room.type] || style.floor,
        roughness: 0.85,
        metalness: 0.02,
      });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(x + w / 2, 0.011, z + d / 2);
      floor.receiveShadow = true;
      floor.userData = { kind: 'floor', room: room.name, roomType: room.type };
      this.group.add(floor);
      this.interactables.push(floor);

      const ceilMat = new THREE.MeshStandardMaterial({
        color: '#dcdcdc',
        roughness: 0.95,
        side: THREE.DoubleSide,
      });
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat);
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(x + w / 2, WALL_H - 0.01, z + d / 2);
      ceil.receiveShadow = true;
      ceil.userData = { kind: 'ceiling', room: room.name };
      this.group.add(ceil);
      this.interactables.push(ceil);
      this.ceilings.push({ roomId: room.name, mesh: ceil, color: '#dcdcdc' });
    }

    // --- walls ---
    template.walls.forEach((seg, idx) => this._buildWall(seg, idx, style));

    // --- grime / trash / leaks based on the order's room dirt levels ---
    const orderRooms = this.order.rooms || [];
    for (const oroom of orderRooms) {
      const troom = template.rooms.find((r) => r.name === oroom.name);
      if (!troom) continue;
      this._spawnRoomGrime(troom, oroom.dirtLevel || 1, oroom);
    }

    // Guarantee every clean / demolish-clutter task has enough targets.
    this._ensureTaskTargets(template);

    // --- spawn point: middle of the first room, clear of walls ---
    const r0 = template.rooms[0].rect;
    this.spawn.set(r0[0] + r0[2] / 2, 0.2, r0[1] + r0[3] / 2);

    // Place the sun for nice window light.
    return this;
  }

  _wallMaterial(style) {
    return new THREE.MeshStandardMaterial({
      color: style.wall,
      roughness: 0.92,
      metalness: 0.0,
    });
  }

  _buildWall(seg, idx, style) {
    const [ax, az] = seg.a;
    const [bx, bz] = seg.b;
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dz, dx);
    const midX = (ax + bx) / 2;
    const midZ = (az + bz) / 2;

    const wall = {
      id: uid('wall'),
      idx,
      meshes: [],
      bodies: [],
      color: style.wall,
      demolished: false,
      exterior: !!seg.exterior,
      seg,
      center: new THREE.Vector3(midX, WALL_H / 2, midZ),
      angle,
      len,
    };

    const mat = this._wallMaterial(style);
    wall.material = mat;

    const makePart = (from, to, y0, y1, opts = {}) => {
      const partLen = to - from;
      if (partLen <= 0.01 || y1 - y0 <= 0.01) return;
      const t = (y1 - y0);
      const geo = new THREE.BoxGeometry(partLen, t, WALL_T);
      const mesh = new THREE.Mesh(geo, mat);
      const dist = from + partLen / 2;
      const px = ax + Math.cos(angle) * dist;
      const pz = az + Math.sin(angle) * dist;
      mesh.position.set(px, (y0 + y1) / 2, pz);
      mesh.rotation.y = -angle;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { kind: 'wall', wallId: wall.id, wallIdx: idx, room: opts.room };
      this.group.add(mesh);
      wall.meshes.push(mesh);
      this.interactables.push(mesh);

      const body = this.physics.addStaticBox(
        { x: partLen / 2, y: t / 2, z: WALL_T / 2 },
        { x: px, y: (y0 + y1) / 2, z: pz },
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -angle, 0))
      );
      wall.bodies.push(body);
    };

    const door = seg.door;
    const win = seg.window;

    if (door) {
      const gapW = door.width;
      const centerD = door.t * len;
      const g0 = Math.max(0, centerD - gapW / 2);
      const g1 = Math.min(len, centerD + gapW / 2);
      makePart(0, g0, 0, WALL_H);
      makePart(g1, len, 0, WALL_H);
      makePart(g0, g1, DOOR_H, WALL_H); // lintel
      this._buildDoor(wall, ax, az, angle, g0, g1);
    } else if (win) {
      const gapW = win.width;
      const sill = win.sill ?? WINDOW_SILL;
      const top = win.top ?? WINDOW_TOP;
      const centerW = win.t * len;
      const g0 = Math.max(0, centerW - gapW / 2);
      const g1 = Math.min(len, centerW + gapW / 2);
      makePart(0, g0, 0, WALL_H);
      makePart(g1, len, 0, WALL_H);
      makePart(g0, g1, 0, sill);
      makePart(g0, g1, top, WALL_H);
      this._buildWindow(wall, ax, az, angle, g0, g1, sill, top);
    } else {
      makePart(0, len, 0, WALL_H);
    }

    this.walls.push(wall);
    return wall;
  }

  _buildDoor(wall, ax, az, angle, g0, g1) {
    const width = g1 - g0;
    const centerD = (g0 + g1) / 2;
    const px = ax + Math.cos(angle) * centerD;
    const pz = az + Math.sin(angle) * centerD;

    const pivot = new THREE.Group();
    // Door hinged at the left edge, swung open 65° so the passage is clear.
    const hingeX = ax + Math.cos(angle) * g0;
    const hingeZ = az + Math.sin(angle) * g0;
    pivot.position.set(hingeX, 0, hingeZ);
    pivot.rotation.y = -angle;

    const doorMat = new THREE.MeshStandardMaterial({ color: '#8a5a3b', roughness: 0.65 });
    const panel = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, DOOR_H - 0.04, 0.05), doorMat);
    panel.position.set(width / 2, (DOOR_H - 0.04) / 2, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;

    // Simple handle
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: '#c9c9c9', metalness: 0.8, roughness: 0.3 })
    );
    handle.rotation.z = Math.PI / 2;
    handle.position.set(width - 0.12, DOOR_H / 2, 0.05);
    panel.add(handle);

    pivot.add(panel);
    pivot.rotation.y += -1.15; // open into the room
    this.group.add(pivot);

    const doorRec = {
      id: uid('door'),
      mesh: panel,
      pivot,
      color: '#8a5a3b',
      material: doorMat,
      wallId: wall.id,
      wallIdx: wall.idx,
    };
    panel.userData = { kind: 'door', doorId: doorRec.id, wallId: wall.id };
    this.interactables.push(panel);
    this.doors.push(doorRec);
    wall.door = doorRec;
  }

  _buildWindow(wall, ax, az, angle, g0, g1, sill, top) {
    const width = g1 - g0;
    const centerD = (g0 + g1) / 2;
    const px = ax + Math.cos(angle) * centerD;
    const pz = az + Math.sin(angle) * centerD;

    const frameMat = new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.5 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#cfe8f5',
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0,
      transmission: 0.4,
      side: THREE.DoubleSide,
    });

    const group = new THREE.Group();
    group.position.set(px, 0, pz);
    group.rotation.y = -angle;

    const h = top - sill;
    // Frame borders
    const border = (w, hh, x, y) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.08), frameMat);
      m.position.set(x, y, 0);
      m.castShadow = true;
      group.add(m);
    };
    border(width, 0.06, 0, sill + 0.03);
    border(width, 0.06, 0, top - 0.03);
    border(0.06, h, -width / 2 + 0.03, sill + h / 2);
    border(0.06, h, width / 2 - 0.03, sill + h / 2);
    border(0.05, h - 0.1, 0, sill + h / 2); // mullion

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.1, h - 0.1), glassMat);
    glass.position.set(0, sill + h / 2, 0);
    group.add(glass);

    // Window sill board inside
    const sillBoard = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.1, 0.05, 0.24),
      frameMat
    );
    sillBoard.position.set(0, sill + 0.02, 0.12);
    sillBoard.castShadow = true;
    sillBoard.receiveShadow = true;
    group.add(sillBoard);

    this.group.add(group);

    // Dirty-glass marker (clean_window tasks target this pane)
    const dirtMat = new THREE.MeshStandardMaterial({
      color: '#9aa08a',
      transparent: true,
      opacity: 0.45,
      roughness: 1,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dirtPane = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.16, h - 0.16), dirtMat);
    dirtPane.position.set(0, sill + h / 2, 0.012);
    group.add(dirtPane);

    const rec = {
      id: uid('window'),
      group,
      glass,
      dirtPane,
      wallId: wall.id,
      wallIdx: wall.idx,
    };
    wall.window = rec;

    // Register the dirty pane as cleanable grime (clean_window tasks).
    const troom = this.roomAt(px, pz);
    const paneRec = {
      id: uid('grime'),
      mesh: dirtPane,
      kind: 'window',
      room: troom ? troom.name : null,
      removed: false,
    };
    dirtPane.userData = { kind: 'grime', grimeId: paneRec.id, grimeKind: 'window', room: paneRec.room };
    this.grime.push(paneRec);
    this.interactables.push(dirtPane);

    return rec;
  }

  // --------------------------------------------------------------- grime
  _spawnRoomGrime(troom, dirtLevel, oroom) {
    const [x, z, w, d] = troom.rect;
    const area = w * d;
    const count = Math.min(18, Math.round(dirtLevel * Math.max(1, area / 9)));
    const isBath = troom.type === 'bathroom';

    const kinds = ['floor_splat', 'trash', 'wall_stain'];
    if (isBath) kinds.push('bathroom_grime', 'bathroom_grime', 'leak');
    if (troom.type === 'kitchen') kinds.push('leak');
    kinds.push('polish_spot');

    for (let i = 0; i < count; i++) {
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      this._addGrime(kind, troom, oroom, x, z, w, d);
    }
  }

  /** Task-kind -> grime-kind mapping for guaranteed targets. */
  static TASK_GRIME_KIND = {
    clean_floor: 'floor_splat',
    clean_wall: 'wall_stain',
    remove_trash: 'trash',
    scrub_bathroom: 'bathroom_grime',
    polish_floor: 'polish_spot',
    fix_leak: 'leak',
    clean_window: 'window',
    demolish_clutter: 'clutter',
  };

  /**
   * Spawn exactly enough grime/clutter for every task that needs it, so no
   * task can ever become uncompletable because of unlucky random spawns.
   */
  _ensureTaskTargets(template) {
    for (const task of this.order.tasks || []) {
      const kind = House.TASK_GRIME_KIND[task.kind];
      if (!kind) continue;
      if (kind === 'window') continue; // window panes exist from the start

      const troom = template.rooms.find((r) => r.name === task.room);
      if (!troom) continue;
      const [x, z, w, d] = troom.rect;
      const need = task.count || 1;
      for (let i = 0; i < need; i++) {
        if (kind === 'clutter') this._addClutter(troom, x, z, w, d);
        else this._addGrime(kind, troom, null, x, z, w, d);
      }
    }
  }

  _randIn(x, z, w, d) {
    return [x + 0.4 + Math.random() * Math.max(0.1, w - 0.8), z + 0.4 + Math.random() * Math.max(0.1, d - 0.8)];
  }

  _addGrime(kind, troom, oroom, x, z, w, d) {
    let mesh;
    const roomName = troom.name;

    if (kind === 'trash') {
      const s = 0.1 + Math.random() * 0.14;
      const geo =
        Math.random() < 0.5
          ? new THREE.IcosahedronGeometry(s, 0)
          : new THREE.BoxGeometry(s * 1.6, s, s * 1.2);
      const mat = new THREE.MeshStandardMaterial({
        color: Math.random() < 0.5 ? '#d9d4c8' : '#5f5a52',
        roughness: 1,
      });
      mesh = new THREE.Mesh(geo, mat);
      const [gx, gz] = this._randIn(x, z, w, d);
      mesh.position.set(gx, s * 0.6, gz);
      mesh.rotation.set(Math.random(), Math.random() * 6, Math.random());
    } else if (kind === 'wall_stain') {
      // Splotch on a random interior side of the room's boundary: fake it as
      // a vertical decal near the room edge.
      const side = Math.floor(Math.random() * 4);
      const r = 0.18 + Math.random() * 0.3;
      mesh = new THREE.Mesh(
        new THREE.CircleGeometry(r, 12),
        new THREE.MeshStandardMaterial({
          color: '#6b6152',
          transparent: true,
          opacity: 0.55,
          roughness: 1,
          depthWrite: false,
        })
      );
      let px, pz, ry;
      if (side === 0) { px = x + Math.random() * w; pz = z + 0.1; ry = 0; }
      else if (side === 1) { px = x + Math.random() * w; pz = z + d - 0.1; ry = Math.PI; }
      else if (side === 2) { px = x + 0.1; pz = z + Math.random() * d; ry = Math.PI / 2; }
      else { px = x + w - 0.1; pz = z + Math.random() * d; ry = -Math.PI / 2; }
      mesh.position.set(px, 0.5 + Math.random() * 1.4, pz);
      mesh.rotation.y = ry;
    } else if (kind === 'bathroom_grime') {
      const r = 0.2 + Math.random() * 0.35;
      mesh = new THREE.Mesh(
        new THREE.CircleGeometry(r, 14),
        new THREE.MeshStandardMaterial({
          color: '#7d8b8f',
          transparent: true,
          opacity: 0.6,
          roughness: 0.6,
          depthWrite: false,
        })
      );
      const [gx, gz] = this._randIn(x, z, w, d);
      mesh.position.set(gx, 0.02, gz);
      mesh.rotation.x = -Math.PI / 2;
    } else if (kind === 'leak') {
      mesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.3 + Math.random() * 0.3, 16),
        new THREE.MeshStandardMaterial({
          color: '#4d7fa8',
          transparent: true,
          opacity: 0.55,
          roughness: 0.2,
          metalness: 0.1,
          depthWrite: false,
        })
      );
      const [gx, gz] = this._randIn(x, z, w, d);
      mesh.position.set(gx, 0.025, gz);
      mesh.rotation.x = -Math.PI / 2;
    } else if (kind === 'polish_spot') {
      mesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.25 + Math.random() * 0.3, 12),
        new THREE.MeshStandardMaterial({
          color: '#3a3630',
          transparent: true,
          opacity: 0.35,
          roughness: 1,
          depthWrite: false,
        })
      );
      const [gx, gz] = this._randIn(x, z, w, d);
      mesh.position.set(gx, 0.018, gz);
      mesh.rotation.x = -Math.PI / 2;
    } else {
      // floor_splat
      mesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.22 + Math.random() * 0.4, 14),
        new THREE.MeshStandardMaterial({
          color: '#57503f',
          transparent: true,
          opacity: 0.65,
          roughness: 1,
          depthWrite: false,
        })
      );
      const [gx, gz] = this._randIn(x, z, w, d);
      mesh.position.set(gx, 0.021, gz);
      mesh.rotation.x = -Math.PI / 2;
      // irregular shape
      mesh.scale.set(1 + Math.random(), 1 + Math.random() * 0.6, 1);
    }

    mesh.castShadow = kind === 'trash';
    mesh.receiveShadow = false;
    const rec = {
      id: uid('grime'),
      mesh,
      kind,
      room: roomName,
      removed: false,
    };
    mesh.userData = { kind: 'grime', grimeId: rec.id, grimeKind: kind, room: roomName };
    this.group.add(mesh);
    this.interactables.push(mesh);
    this.grime.push(rec);
  }

  _addClutter(troom, x, z, w, d) {
    const [gx, gz] = this._randIn(x, z, w, d);
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: '#7a6a55', roughness: 1 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.4), mat);
    box.position.y = 0.275;
    box.castShadow = true;
    g.add(box);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.06, 0.5),
      new THREE.MeshStandardMaterial({ color: '#5c4c3a', roughness: 1 })
    );
    board.position.y = 0.58;
    board.castShadow = true;
    g.add(board);
    g.position.set(gx, 0, gz);
    g.rotation.y = Math.random() * Math.PI;

    const body = this.physics.addStaticBox(
      { x: 0.31, y: 0.32, z: 0.25 },
      { x: gx, y: 0.31, z: gz },
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, g.rotation.y, 0))
    );

    const rec = { id: uid('clutter'), mesh: g, room: troom.name, removed: false, body };
    g.traverse((o) => {
      o.userData = { kind: 'clutter', clutterId: rec.id, room: troom.name };
      this.interactables.push(o);
    });
    this.group.add(g);
    this.grime.push({ id: rec.id, mesh: g, kind: 'clutter', room: troom.name, removed: false, clutter: true });
    // keep body reference on the record
    this.grime[this.grime.length - 1].body = body;
  }

  // ------------------------------------------------------------ actions
  wallById(id) {
    return this.walls.find((w) => w.id === id);
  }

  paintWall(wallId, colorHex) {
    const wall = this.wallById(wallId);
    if (!wall || wall.demolished) return false;
    wall.material.color.set(colorHex);
    wall.color = colorHex;
    return true;
  }

  paintCeiling(roomName, colorHex) {
    const c = this.ceilings.find((c) => c.roomId === roomName);
    if (!c) return false;
    c.mesh.material.color.set(colorHex);
    c.color = colorHex;
    return true;
  }

  paintDoor(doorId, colorHex) {
    const d = this.doors.find((d) => d.id === doorId);
    if (!d) return false;
    d.material.color.set(colorHex);
    d.color = colorHex;
    return true;
  }

  removeGrime(grimeId) {
    const rec = this.grime.find((g) => g.id === grimeId && !g.removed);
    if (!rec) return false;
    rec.removed = true;
    rec.mesh.visible = false;
    if (rec.body) this.physics.removeBody(rec.body);
    // Remove from interactables
    const rm = [];
    this.interactables.forEach((m, i) => {
      if (m.userData && m.userData.grimeId === grimeId) rm.push(i);
    });
    for (let i = rm.length - 1; i >= 0; i--) this.interactables.splice(rm[i], 1);
    return true;
  }

  /** Hammer a wall: only walls targeted by a demolish task actually fall. */
  demolishWall(wallId) {
    const wall = this.wallById(wallId);
    if (!wall || wall.demolished || wall.exterior) return false;
    wall.demolished = true;
    for (const body of wall.bodies) this.physics.removeBody(body);
    wall.bodies = [];

    // Spawn rubble + collapse animation.
    const c = wall.center;
    for (let i = 0; i < 7; i++) {
      this.physics.spawnRubble(
        {
          x: c.x + (Math.random() - 0.5) * wall.len * 0.8,
          y: 0.6 + Math.random() * 1.4,
          z: c.z + (Math.random() - 0.5) * 0.6,
        },
        0.1 + Math.random() * 0.12
      );
    }
    this._collapsing.push({ wall, t: 0 });
    return true;
  }

  /** Hammer an old-fixture clutter object. */
  removeClutter(clutterId) {
    const rec = this.grime.find((g) => g.id === clutterId && !g.removed);
    if (!rec || !rec.clutter) return false;
    return this.removeGrime(clutterId);
  }

  update(dt) {
    for (let i = this._collapsing.length - 1; i >= 0; i--) {
      const a = this._collapsing[i];
      a.t += dt;
      const k = Math.min(1, a.t / 0.45);
      for (const m of a.wall.meshes) {
        m.scale.y = Math.max(0.02, 1 - k);
        m.position.y = m.geometry.parameters.height / 2 * (1 - k);
      }
      if (k >= 1) {
        for (const m of a.wall.meshes) {
          this.group.remove(m);
          const idx = this.interactables.indexOf(m);
          if (idx >= 0) this.interactables.splice(idx, 1);
          m.geometry.dispose();
        }
        a.wall.meshes = [];
        if (a.wall.material) a.wall.material.dispose();
        this._collapsing.splice(i, 1);
      }
    }
  }

  // ------------------------------------------------------- state helpers
  roomAt(x, z) {
    const rooms = this.template().rooms;
    for (const r of rooms) {
      const [rx, rz, rw, rd] = r.rect;
      if (x >= rx && x <= rx + rw && z >= rz && z <= rz + rd) return r;
    }
    return null;
  }

  /** All grime of a kind in a room that is not yet removed. */
  remainingGrime(kind, roomName) {
    return this.grime.filter(
      (g) => !g.removed && g.kind === kind && (!roomName || g.room === roomName)
    ).length;
  }

  /** Snapshot of mutable state for save games. */
  snapshot() {
    return {
      paintedWalls: this.walls.filter((w) => w.color && w.color !== this.template().style.wall)
        .reduce((acc, w) => ({ ...acc, [w.id]: w.color }), {}),
      ceilings: this.ceilings.filter((c) => c.color !== '#dcdcdc')
        .reduce((acc, c) => ({ ...acc, [c.roomId]: c.color }), {}),
      doors: this.doors.filter((d) => d.color !== '#8a5a3b')
        .reduce((acc, d) => ({ ...acc, [d.id]: d.color }), {}),
      removedGrime: this.grime.filter((g) => g.removed).map((g) => g.id),
      demolishedWalls: this.walls.filter((w) => w.demolished).map((w) => w.id),
    };
  }

  applySnapshot(s) {
    if (!s) return;
    for (const [id, color] of Object.entries(s.paintedWalls || {})) this.paintWall(id, color);
    for (const [id, color] of Object.entries(s.ceilings || {})) this.paintCeiling(id, color);
    for (const [id, color] of Object.entries(s.doors || {})) this.paintDoor(id, color);
    for (const id of s.removedGrime || []) this.removeGrime(id);
    for (const id of s.demolishedWalls || []) {
      const w = this.wallById(id);
      if (w && !w.demolished) {
        w.demolished = true;
        for (const body of w.bodies) this.physics.removeBody(body);
        w.bodies = [];
        for (const m of w.meshes) {
          this.group.remove(m);
          const idx = this.interactables.indexOf(m);
          if (idx >= 0) this.interactables.splice(idx, 1);
        }
        w.meshes = [];
      }
    }
  }

  dispose() {
    this._disposed = true;
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    for (const w of this.walls) for (const b of w.bodies) this.physics.removeBody(b);
    for (const g of this.grime) if (g.body) this.physics.removeBody(g.body);
    this.walls = [];
    this.grime = [];
    this.interactables = [];
  }
}
