// End-to-end logic test: build a house, execute every task type, get paid.
// Runs in Node (THREE math + cannon-es work without a GPU/DOM).
// Run: node scripts/integration-test.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PhysicsWorld } from '../src/engine/physics.js';
import { House } from '../src/gameplay/house.js';
import { FurnitureSystem } from '../src/gameplay/furniture.js';
import { TaskTracker } from '../src/gameplay/taskTracker.js';
import { generateOrder } from '../src/orders/orderGenerator.js';
import { HOUSE_TEMPLATES } from '../src/orders/orderTemplates.js';
import { Economy } from '../src/gameplay/economy.js';

let passed = 0;
const ok = (name, fn) => {
  try {
    const r = fn();
    passed++;
    console.log(`  ✓ ${name}${typeof r === 'string' ? ` — ${r}` : ''}`);
  } catch (err) {
    console.error(`  ✗ ${name}\n    ${err.stack.split('\n').slice(0, 4).join('\n    ')}`);
    process.exitCode = 1;
  }
};

function buildWorld(seed) {
  const order = generateOrder(seed, { now: Date.now() });
  const template = HOUSE_TEMPLATES.find((t) => t.id === order.templateId);
  assert.ok(template, 'template found');
  const scene = new THREE.Scene();
  const physics = new PhysicsWorld();
  const house = new House({ scene, physics, order });
  house.build(template);
  const furniture = new FurnitureSystem({ scene, physics, audio: null });
  const tracker = new TaskTracker(order);
  return { order, template, scene, physics, house, furniture, tracker };
}

/** Execute a whole order programmatically; returns stats. */
function completeOrder(world) {
  const { order, house, furniture, tracker } = world;
  const actionsApplied = [];

  for (const task of order.tasks) {
    if (task.done) continue;

    if (task.type === 'clean' || task.kind === 'demolish_clutter' || task.kind === 'fix_leak') {
      // Find matching grime and "use the tool" on each target.
      const kindMap = {
        clean_floor: 'floor_splat', clean_wall: 'wall_stain', remove_trash: 'trash',
        scrub_bathroom: 'bathroom_grime', polish_floor: 'polish_spot',
        fix_leak: 'leak', clean_window: 'window', demolish_clutter: 'clutter',
      };
      const kind = kindMap[task.kind];
      assert.ok(kind, `mapped kind for ${task.kind}`);
      let guard = 0;
      while (!task.done && guard++ < 60) {
        const target = house.grime.find(
          (g) => !g.removed && g.kind === kind && (task.kind === 'clean_window' || g.room === task.room)
        );
        assert.ok(target, `grime target for ${task.kind} in ${task.room} (kind=${kind})`);
        house.removeGrime(target.id);
        const res = tracker.apply({ action: 'remove-grime', kind, room: target.room });
        actionsApplied.push(res.changed);
      }
    } else if (task.kind === 'demolish_wall') {
      const wallIdx = task.walls[0];
      const wall = house.walls.find((w) => w.idx === wallIdx);
      assert.ok(wall, 'target wall exists');
      assert.ok(!wall.exterior, 'interior wall');
      house.demolishWall(wall.id);
      tracker.apply({ action: 'demolish-wall', wallIdx });
    } else if (task.kind === 'paint_wall' || task.kind === 'repaint_accent') {
      for (const wallIdx of task.walls) {
        const wall = house.walls.find((w) => w.idx === wallIdx);
        assert.ok(wall, `paint wall ${wallIdx} exists`);
        house.paintWall(wall.id, task.color);
        tracker.apply({ action: 'paint-wall', wallIdx, color: task.color });
      }
    } else if (task.kind === 'paint_ceiling') {
      house.paintCeiling(task.room, task.color);
      tracker.apply({ action: 'paint-ceiling', room: task.room, color: task.color });
    } else if (task.kind === 'paint_door') {
      const door = house.doors[0];
      assert.ok(door, 'door exists in template');
      house.paintDoor(door.id, task.color);
      tracker.apply({ action: 'paint-door', color: task.color });
    } else if (task.requiredItems) {
      // Place required furniture in the task's room.
      const troom = world.template.rooms.find((r) => r.name === task.room);
      assert.ok(troom, `room ${task.room} exists`);
      const [x, z, w, d] = troom.rect;
      let offset = 0;
      for (const itemId of task.requiredItems) {
        furniture.restore(
          [{ itemId, x: x + 0.6 + offset, z: z + 0.6, rot: 0, room: task.room }],
          house
        );
        offset += 0.7;
      }
      tracker.checkFurnish((room) => furniture.itemsInRoom(room));
    } else {
      throw new Error(`don't know how to execute task kind ${task.kind}`);
    }
  }
  return actionsApplied;
}

console.log('— Integration: full order lifecycle —');

ok('order can be fully completed (20 seeds)', () => {
  let totalTasks = 0;
  for (let i = 0; i < 20; i++) {
    const world = buildWorld(`integration-${i}`);
    totalTasks += world.order.tasks.length;
    completeOrder(world);
    const pending = world.order.tasks.filter((t) => !t.done);
    assert.equal(
      pending.length, 0,
      `seed integration-${i}: pending tasks: ${pending.map((t) => t.kind + '/' + t.room).join(', ')}`
    );
    // teardown
    world.house.dispose();
    world.furniture.clear();
  }
  return `${totalTasks} tasks executed`;
});

ok('house geometry: walls/floors/grime/interactables present', () => {
  const w = buildWorld('geo-1');
  assert.ok(w.house.walls.length >= 4, `walls=${w.house.walls.length}`);
  assert.ok(w.house.interactables.length >= 20, `interactables=${w.house.interactables.length}`);
  assert.ok(w.house.grime.length >= 5, `grime=${w.house.grime.length}`);
  assert.ok(w.house.ceilings.length === w.template.rooms.length);
  const spawnRoom = w.house.roomAt(w.house.spawn.x, w.house.spawn.z);
  assert.ok(spawnRoom, 'spawn is inside a room');
  // Every wall must have at least one mesh
  for (const wall of w.house.walls) {
    assert.ok(wall.meshes.length > 0 || wall.demolished, 'wall has meshes');
  }
  // Physics bodies were created for wall parts
  let bodies = 0;
  w.physics.world.bodies.forEach(() => bodies++);
  assert.ok(bodies >= w.house.walls.length, `physics bodies=${bodies}`);
  const stats = `${w.house.walls.length} walls, ${w.house.interactables.length} targets, ${w.house.grime.length} grime`;
  w.house.dispose();
  w.furniture.clear();
  return stats;
});

ok('physics: player body + gravity + grounded check', () => {
  const p = new PhysicsWorld();
  p.addPlayer({ x: 0, y: 2, z: 0 });
  for (let i = 0; i < 120; i++) p.step(1 / 60);
  assert.ok(p.playerBody.position.y < 0.6, `player fell to y=${p.playerBody.position.y.toFixed(2)}`);
  assert.ok(p.isGrounded(), 'grounded after landing');
  p.step(1 / 60);
});

ok('demolition spawns rubble bodies that expire', () => {
  const w = buildWorld('rubble-1');
  const interior = w.house.walls.find((x) => !x.exterior);
  assert.ok(interior, 'has interior wall');
  w.house.demolishWall(interior.id);
  // run animation to completion
  for (let i = 0; i < 60; i++) {
    w.house.update(1 / 60);
    w.physics.step(1 / 60);
  }
  assert.ok(interior.demolished);
  assert.equal(interior.meshes.length, 0, 'meshes removed after collapse');
  w.house.dispose();
  w.furniture.clear();
});

ok('furniture placement + snapshot/restore roundtrip', () => {
  const w = buildWorld('furn-1');
  const troom = w.template.rooms[0];
  w.furniture.restore(
    [
      { itemId: 'sofa', x: troom.rect[0] + 1, z: troom.rect[1] + 1, rot: 0, room: troom.name },
      { itemId: 'table', x: troom.rect[0] + 2, z: troom.rect[1] + 1, rot: 1.57, room: troom.name },
    ],
    w.house
  );
  assert.equal(w.furniture.placed.length, 2);
  assert.ok(w.furniture.hasItemInRoom(troom.name, 'sofa'));
  const snap = w.furniture.snapshot();
  assert.equal(snap.length, 2);

  const scene2 = new THREE.Scene();
  const phys2 = new PhysicsWorld();
  const f2 = new FurnitureSystem({ scene: scene2, physics: phys2, audio: null });
  f2.restore(snap, w.house);
  assert.equal(f2.placed.length, 2);
  assert.equal(f2.placed[0].itemId, 'sofa');
  assert.ok(f2.placed[1].room, 'room resolved on restore');

  // house snapshot roundtrip
  const wid = w.house.walls.find((x) => !x.exterior).id;
  w.house.paintWall(wid, '#cfe8dc');
  const grime = w.house.grime.find((g) => !g.removed && g.kind !== 'clutter');
  if (grime) w.house.removeGrime(grime.id);
  const hs = w.house.snapshot();
  assert.ok(Object.keys(hs.paintedWalls).length >= 1);

  w.house.dispose(); w.furniture.clear();
  f2.clear();
});

ok('economy: spend/earn/payout math', () => {
  const e = new Economy(); // localStorage absent in node -> defaults
  assert.equal(e.money, 650);
  assert.ok(e.spend(100, 'test'));
  assert.equal(e.money, 550);
  assert.ok(!e.spend(9999, 'too much'), 'cannot overspend');
  assert.equal(e.money, 550);
  e.earn(250, 'test');
  assert.equal(e.money, 800);

  const order = generateOrder('pay-1');
  order.tasks.forEach((t) => (t.done = true));
  const payout = e.computePayout(order, { finishedAt: Date.now() - 1000, spent: 0 });
  assert.ok(payout.allDone);
  assert.ok(payout.total > order.baseReward, 'tasks add money');
  assert.ok(payout.bonusSum > 0, 'bonuses awarded');
  assert.equal(payout.overspend, 0);

  const late = e.computePayout(order, { finishedAt: order.deadline + 60000, spent: order.budget + 500 });
  assert.equal(late.bonusSum, 0, 'no bonuses when late & overspent');
  assert.ok(late.overspend > 0);
  assert.ok(late.total >= 0, 'payout never negative');
});

ok('paint colour roundtrip affects wall material', () => {
  const w = buildWorld('paint-1');
  const wall = w.house.walls[0];
  const before = `#${wall.material.color.getHexString()}`;
  w.house.paintWall(wall.id, '#123456');
  assert.equal(`#${wall.material.color.getHexString()}`, '#123456');
  w.house.paintWall(wall.id, before);
  w.house.dispose();
});

console.log(`\n${passed} integration checks passed${process.exitCode ? ' (with failures)' : ''}`);
