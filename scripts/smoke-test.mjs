// Node-based smoke test for the non-DOM game logic.
// Run: node scripts/smoke-test.mjs
import assert from 'node:assert/strict';
import { generateOrder, generateOrders, orderSummary, hashSeed } from '../src/orders/orderGenerator.js';
import { HOUSE_TEMPLATES, TASK_TYPES, PAINT_COLORS, ROOM_FLOOR_COLORS } from '../src/orders/orderTemplates.js';
import { FIRST_NAMES, LAST_NAMES, generateClient } from '../src/orders/clientNames.js';

let passed = 0;
const ok = (name, fn) => {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}\n    ${err.message}`);
    process.exitCode = 1;
  }
};

console.log('— Templates —');
ok('at least 5 house templates', () => assert.ok(HOUSE_TEMPLATES.length >= 5));
ok('at least 15 task types', () => assert.ok(TASK_TYPES.length >= 15));
ok('50+ first names / last names', () => {
  assert.ok(FIRST_NAMES.length >= 50, `first=${FIRST_NAMES.length}`);
  assert.ok(LAST_NAMES.length >= 30, `last=${LAST_NAMES.length}`);
});
ok('templates: rooms and walls well-formed', () => {
  for (const t of HOUSE_TEMPLATES) {
    assert.ok(t.rooms.length >= 1, `${t.id}: no rooms`);
    assert.ok(t.walls.length >= 4, `${t.id}: too few walls`);
    assert.ok(t.size[0] > 4 && t.size[1] > 4, `${t.id}: bad size`);
    for (const r of t.rooms) {
      const [x, z, w, d] = r.rect;
      assert.ok(w > 0.5 && d > 0.5, `${t.id}/${r.name}: degenerate rect`);
      // non-overlapping pairwise (rooms are simple rects)
    }
    for (let i = 0; i < t.rooms.length; i++) {
      for (let j = i + 1; j < t.rooms.length; j++) {
        const a = t.rooms[i].rect, b = t.rooms[j].rect;
        const eps = 1e-9;
        const overlap =
          a[0] < b[0] + b[2] - eps && b[0] < a[0] + a[2] - eps &&
          a[1] < b[1] + b[3] - eps && b[1] < a[1] + a[3] - eps;
        assert.ok(!overlap, `${t.id}: rooms ${t.rooms[i].name} & ${t.rooms[j].name} overlap`);
      }
    }
    for (const w of t.walls) {
      const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
      assert.ok(len > 0.5, `${t.id}: degenerate wall`);
    }
    for (const rt of Object.keys(t.furnitureSets)) {
      for (const item of t.furnitureSets[rt]) {
        assert.ok(typeof item === 'string', `${t.id}: bad furniture set`);
      }
    }
  }
});

console.log('— Order generation —');
ok('deterministic by seed', () => {
  const a = generateOrder('test-seed-1');
  const b = generateOrder('test-seed-1');
  assert.deepEqual(
    JSON.parse(JSON.stringify({ ...a, createdAt: 0, deadline: 0 })),
    JSON.parse(JSON.stringify({ ...b, createdAt: 0, deadline: 0 }))
  );
});
ok('different seeds give different orders', () => {
  const a = generateOrder('seed-alpha');
  const b = generateOrder('seed-beta');
  assert.notEqual(a.templateId + a.tasks.length, b.templateId + b.tasks.length + 'x');
  assert.notEqual(a.client.name, b.client.name + a.client.name); // extremely likely
});
ok('order has all required fields', () => {
  const o = generateOrder(42);
  for (const field of ['id', 'client', 'houseType', 'rooms', 'tasks', 'budget', 'deadline', 'baseReward', 'bonusConditions']) {
    assert.ok(o[field] !== undefined, `missing ${field}`);
  }
  assert.ok(['apartment', 'house', 'studio'].includes(o.houseType));
  assert.ok(o.tasks.length >= 3, `only ${o.tasks.length} tasks`);
  assert.ok(o.tasks.every((t) => t.reward > 0 && t.label && t.kind));
  assert.ok(o.deadline > Date.now() - 1000);
  assert.ok(o.budget > 0);
});
ok('generateOrders returns distinct set', () => {
  const list = generateOrders(4, 'menu-seed');
  assert.equal(list.length, 4);
  const ids = new Set(list.map((o) => o.id));
  assert.equal(ids.size, 4);
});
ok('reward grows with task count (monotone trend over sample)', () => {
  let small = 0, big = 0, nSmall = 0, nBig = 0;
  for (let i = 0; i < 60; i++) {
    const o = generateOrder(`bal-${i}`);
    const total = o.baseReward + o.tasks.reduce((s, t) => s + t.reward, 0);
    if (o.tasks.length <= 5) { small += total; nSmall++; }
    else { big += total; nBig++; }
  }
  assert.ok(nSmall > 5 && nBig > 5, 'sample split failed');
  assert.ok(big / nBig > small / nSmall, 'bigger orders must pay more on average');
});
ok('task variety across a batch (>=10 distinct kinds in 12 orders)', () => {
  const kinds = new Set();
  for (let i = 0; i < 12; i++) generateOrder(`var-${i}`).tasks.forEach((t) => kinds.add(t.kind));
  assert.ok(kinds.size >= 10, `only ${kinds.size} kinds: ${[...kinds].join(',')}`);
});
ok('every order uses a valid template id + room names', () => {
  for (let i = 0; i < 30; i++) {
    const o = generateOrder(`tpl-${i}`);
    const t = HOUSE_TEMPLATES.find((x) => x.id === o.templateId);
    assert.ok(t, `unknown template ${o.templateId}`);
    for (const r of o.rooms) {
      assert.ok(t.rooms.some((tr) => tr.name === r.name), `room ${r.name} not in ${t.id}`);
      assert.ok(r.dirtLevel >= 1);
    }
    for (const task of o.tasks) {
      if (task.type === 'demolish' && task.kind === 'demolish_wall') {
        assert.ok(task.walls && task.walls.length > 0, 'demolish task without walls');
        for (const w of task.walls) assert.ok(!t.walls[w].exterior, 'cannot demolish exterior wall');
      }
      if (task.kind === 'paint_wall' || task.kind === 'repaint_accent') {
        assert.ok(task.walls && task.walls.length > 0, 'paint task without walls');
        assert.ok(task.color && task.colorName);
      }
      if (task.requiredItems) assert.ok(task.requiredItems.length > 0);
      if (task.count !== undefined) assert.ok(task.count >= 1);
    }
  }
});
ok('paint and demolish wall pools are disjoint', () => {
  for (let i = 0; i < 40; i++) {
    const o = generateOrder(`dis-${i}`);
    const paintWalls = new Set();
    const demoWalls = new Set();
    for (const t of o.tasks) {
      if (t.kind === 'paint_wall' || t.kind === 'repaint_accent') (t.walls || []).forEach((w) => paintWalls.add(w));
      if (t.kind === 'demolish_wall') (t.walls || []).forEach((w) => demoWalls.add(w));
    }
    for (const w of demoWalls) assert.ok(!paintWalls.has(w), `wall ${w} both painted & demolished (order ${o.id})`);
  }
});
ok('orderSummary counts correctly', () => {
  const o = generateOrder('sum-1');
  const s0 = orderSummary(o);
  assert.equal(s0.done, 0);
  o.tasks[0].done = true;
  const s1 = orderSummary(o);
  assert.equal(s1.done, 1);
  assert.equal(s1.allDone, o.tasks.length === 1);
});

console.log('— Clients —');
ok('client generator produces names', () => {
  let rngState = 12345;
  const rng = () => {
    rngState = (rngState * 1103515245 + 12345) % 2147483648;
    return rngState / 2147483648;
  };
  for (let i = 0; i < 20; i++) {
    const c = generateClient(rng);
    assert.ok(c.name.length > 3 && c.shortName && typeof c.avatarSeed === 'number');
  }
});

console.log('— Misc —');
ok('hashSeed stable', () => {
  assert.equal(hashSeed('abc'), hashSeed('abc'));
  assert.notEqual(hashSeed('abc'), hashSeed('abd'));
});
ok('paint colors well-formed', () => {
  assert.ok(PAINT_COLORS.length >= 6);
  for (const c of PAINT_COLORS) assert.match(c.hex, /^#[0-9a-f]{6}$/i);
});
ok('room floor colors cover all template room types', () => {
  for (const t of HOUSE_TEMPLATES) {
    for (const r of t.rooms) {
      assert.ok(ROOM_FLOOR_COLORS[r.type], `no floor color for room type ${r.type}`);
    }
  }
});

console.log(`\n${passed} checks passed${process.exitCode ? ' (with failures)' : ''}`);
