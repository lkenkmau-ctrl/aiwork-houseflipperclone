// Tool system: hammer / brush / mop / hand with raycast interaction.
import * as THREE from 'three';
import { BUILDERS } from './furniture.js';

export const TOOLS = [
  { id: 'hammer', key: 'Digit1', name: 'Молоток', hint: 'LMB — снести перегородку или старую мебель' },
  { id: 'brush', key: 'Digit2', name: 'Кисть', hint: 'LMB — покрасить · X или клик по палитре — цвет' },
  { id: 'mop', key: 'Digit3', name: 'Швабра', hint: 'LMB — убрать грязь, пятна и протечки' },
  { id: 'hand', key: 'Digit4', name: 'Рука', hint: 'LMB — мебель/мусор · R — поворот при установке' },
];

export class ToolSystem {
  constructor({ camera, house, furniture, audio, events }) {
    this.camera = camera;
    this.house = house;
    this.furniture = furniture;
    this.audio = audio;
    this.events = events; // { emit(name, payload) }

    this.current = 0;
    this.paintColor = '#f2efe9';
    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 4.5;
    this.center = new THREE.Vector2(0, 0);
    this.hovered = null;
    this._swing = 0;
    this.toolMesh = null; // viewmodel
    this._buildViewmodel();
  }

  setHouse(house) {
    this.house = house;
  }

  _buildViewmodel() {
    // Simple tool held in front of the camera.
    const g = new THREE.Group();
    this.viewmodel = g;
    this.camera.add(g);
    g.position.set(0.42, -0.38, -0.75);
    g.rotation.set(0.1, -0.2, 0);
    this._setViewmodelTool('hammer');
  }

  _clearViewmodel() {
    while (this.viewmodel.children.length) {
      const c = this.viewmodel.children[0];
      this.viewmodel.remove(c);
      c.traverse?.((o) => {
        if (o.geometry) o.geometry.dispose();
      });
    }
  }

  _setViewmodelTool(toolId) {
    // Build from the procedural builders (fast, always available).
    this._clearViewmodel();
    const builder = BUILDERS[toolId] || BUILDERS.hammer;
    const model = builder();
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
        o.renderOrder = 999;
        o.material = o.material.clone();
        o.material.depthTest = false;
      }
    });
    // Scale tool to hand size.
    model.scale.setScalar(toolId === 'mop' ? 0.75 : 1.0);
    model.rotation.set(toolId === 'mop' ? 0.9 : 0.4, toolId === 'mop' ? 0 : 2.6, toolId === 'brush' ? -0.5 : 0.15);
    this.viewmodel.add(model);
    this.toolMesh = model;
  }

  select(index) {
    if (index < 0 || index >= TOOLS.length) return;
    this.current = index;
    const tool = TOOLS[index];
    this._setViewmodelTool(tool.id);
    if (this.audio) this.audio.play('switch');
    if (this.events) this.events.emit('tool-changed', { index, tool });
  }

  next(delta) {
    this.select((this.current + delta + TOOLS.length) % TOOLS.length);
  }

  get tool() {
    return TOOLS[this.current];
  }

  setPaintColor(hex) {
    this.paintColor = hex;
    if (this.events) this.events.emit('paint-color', { color: hex });
    if (this.audio) this.audio.play('click');
  }

  _raycast() {
    if (!this.house) return null;
    this.raycaster.setFromCamera(this.center, this.camera);
    const hits = this.raycaster.intersectObjects(this.house.interactables, false);
    return hits.length ? hits[0] : null;
  }

  update(dt) {
    if (!this.camera.parent) {
      // camera added to scene elsewhere; viewmodel follows automatically
    }
    // Idle sway + swing animation.
    this._swing = Math.max(0, this._swing - dt * 4);
    if (this.viewmodel) {
      const t = performance.now() / 1000;
      const bob = Math.sin(t * 2.2) * 0.008;
      this.viewmodel.position.y = -0.38 + bob - this._swing * 0.1;
      this.viewmodel.rotation.x = 0.1 - this._swing * 0.9;
    }

    // Hover highlight.
    const hit = this._raycast();
    const prev = this.hovered;
    this.hovered = hit ? hit.object : null;
    if (prev && prev !== this.hovered && prev.material && prev.userData.__origEmissive !== undefined) {
      prev.material.emissive?.setHex(prev.userData.__origEmissive);
      delete prev.userData.__origEmissive;
    }
    if (this.hovered && this.hovered.material && this.hovered.material.emissive) {
      if (this.hovered.userData.__origEmissive === undefined) {
        this.hovered.userData.__origEmissive = this.hovered.material.emissive.getHex();
      }
      const target = this.current === 1 ? new THREE.Color(this.paintColor) : new THREE.Color(0x2f9e6b);
      this.hovered.material.emissive.lerp(target.multiplyScalar(0.35), 0.25);
    }

    // Ghost preview for placement tool.
    if (this.current === 3 && this.furniture && this.furniture.ghost) {
      this.furniture.updateGhost(this.raycaster, this.house);
    }
  }

  /** Primary action (LMB). Returns a result object for the game loop. */
  primary() {
    const hit = this._raycast();
    const tool = this.tool.id;
    this._swing = 1;

    if (tool === 'hand') {
      // Placement mode wins.
      if (this.furniture && this.furniture.ghost) {
        const room = this._roomUnderGhost();
        const item = this.furniture.confirmPlacement(room);
        if (item) {
          if (this.audio) this.audio.play('place');
          return { action: 'place-furniture', item };
        }
        if (this.audio) this.audio.play('error');
        return { action: 'place-failed' };
      }
      if (!hit) return null;
      const ud = hit.object.userData;
      if (ud.kind === 'grime' && ud.grimeKind !== 'clutter') {
        const removed = this.house.removeGrime(ud.grimeId);
        if (removed) {
          this.audio?.play('pickup');
          return { action: 'remove-grime', grimeId: ud.grimeId, kind: ud.grimeKind, room: ud.room };
        }
      }
      // Pick furniture back up.
      const picked = this.furniture?.pickupAt(this.raycaster);
      if (picked) return { action: 'pickup-furniture', item: picked };
      return null;
    }

    if (tool === 'mop') {
      if (!hit) return null;
      const ud = hit.object.userData;
      if (ud.kind === 'grime' && ud.grimeKind !== 'clutter') {
        const removed = this.house.removeGrime(ud.grimeId);
        if (removed) {
          this.audio?.play('clean');
          return { action: 'remove-grime', grimeId: ud.grimeId, kind: ud.grimeKind, room: ud.room };
        }
      }
      this.audio?.play('thud');
      return null;
    }

    if (tool === 'brush') {
      if (!hit) return null;
      const ud = hit.object.userData;
      if (ud.kind === 'wall') {
        this.house.paintWall(ud.wallId, this.paintColor);
        this.audio?.play('paint');
        return { action: 'paint-wall', wallId: ud.wallId, wallIdx: ud.wallIdx, color: this.paintColor };
      }
      if (ud.kind === 'ceiling') {
        this.house.paintCeiling(ud.room, this.paintColor);
        this.audio?.play('paint');
        return { action: 'paint-ceiling', room: ud.room, color: this.paintColor };
      }
      if (ud.kind === 'door') {
        this.house.paintDoor(ud.doorId, this.paintColor);
        this.audio?.play('paint');
        return { action: 'paint-door', doorId: ud.doorId, color: this.paintColor };
      }
      this.audio?.play('error');
      return null;
    }

    if (tool === 'hammer') {
      if (!hit) return null;
      const ud = hit.object.userData;
      if (ud.kind === 'wall') {
        const ok = this.house.demolishWall(ud.wallId);
        if (ok) {
          this.audio?.play('hammer');
          return { action: 'demolish-wall', wallId: ud.wallId, wallIdx: ud.wallIdx };
        }
        this.audio?.play('thud'); // exterior wall — cannot demolish
        return { action: 'demolish-denied', wallIdx: ud.wallIdx };
      }
      if (ud.kind === 'grime' && ud.grimeKind === 'clutter') {
        const ok = this.house.removeClutter(ud.grimeId);
        if (ok) {
          this.audio?.play('hammer');
          return { action: 'remove-clutter', grimeId: ud.grimeId, kind: 'clutter', room: ud.room };
        }
      }
      this.audio?.play('thud');
      return null;
    }

    return null;
  }

  _roomUnderGhost() {
    if (!this.furniture?.ghost || !this.house) return null;
    const p = this.furniture.ghost.position;
    const room = this.house.roomAt(p.x, p.z);
    return room ? room.name : null;
  }
}
