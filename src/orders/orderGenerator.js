// Deterministic procedural order generator.
// mulberry32 PRNG + FNV-1a string hashing => reproducible orders per seed.
import { HOUSE_TEMPLATES, TASK_TYPES, PAINT_COLORS } from './orderTemplates.js';
import { generateClient } from './clientNames.js';

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pickR = (rng, list) => list[Math.floor(rng() * list.length) % list.length];
const intR = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
const round2 = (v) => Math.round(v * 100) / 100;

/** Build one task of a given type for a room. */
function buildTask(rng, typeDef, room, orderCtx, houseType) {
  const color = pickR(rng, PAINT_COLORS);
  const rewardMin = typeDef.reward[0];
  const rewardMax = typeDef.reward[1];
  const reward = intR(rng, rewardMin, rewardMax);

  const task = {
    id: `${typeDef.id}_${room.name}_${intR(rng, 100, 999)}`,
    type: typeDef.base,
    kind: typeDef.id,
    label: typeDef.label,
    room: room.name,
    roomType: room.type,
    reward,
    done: false,
  };

  switch (typeDef.id) {
    case 'paint_wall':
    case 'repaint_accent':
      task.color = color.hex;
      task.colorName = color.name;
      task.walls = orderCtx.takeWalls(room, typeDef.id === 'repaint_accent' ? 1 : intR(rng, 1, 3));
      break;
    case 'paint_ceiling':
      task.color = '#f7f5f0';
      task.colorName = 'Белый';
      break;
    case 'paint_door':
      task.color = pickR(rng, PAINT_COLORS.filter((c) => c.id !== 'white')).hex;
      task.colorName = 'Дверь';
      break;
    case 'demolish_wall':
      task.walls = orderCtx.takeDemolishable(room);
      task.label = `${typeDef.label} в «${room.name}»`;
      break;
    case 'demolish_clutter':
      task.count = intR(rng, 1, 3);
      task.label = `${typeDef.label} в «${room.name}» (шт: ${task.count})`;
      break;
    case 'furnish_core':
    case 'furnish_bedroom':
    case 'furnish_cosy': {
      const set = orderCtx.furnitureSetFor(room, typeDef.id);
      task.requiredItems = set;
      task.label = `${typeDef.label} «${room.name}»`;
      break;
    }
    case 'clean_floor':
    case 'clean_wall':
    case 'remove_trash':
    case 'scrub_bathroom':
    case 'polish_floor':
      task.count = intR(rng, 2, 6);
      task.label = `${typeDef.label} · ${room.name}`;
      break;
    case 'clean_window':
      task.count = Math.max(1, Math.min(intR(rng, 2, 4), orderCtx.windowCount || 1));
      task.label = `${typeDef.label} (${task.count} шт)`;
      task.room = null; // windows are counted globally
      break;
    case 'install_lamp':
      task.requiredItems = ['lamp'];
      task.label = `${typeDef.label} в «${room.name}»`;
      break;
    case 'install_plant':
      task.requiredItems = pickR(rng, [['plant'], ['plant', 'shelf'], ['lamp', 'plant']]);
      task.label = `${typeDef.label} в «${room.name}»`;
      break;
    case 'fix_leak':
      task.count = 1;
      task.label = `${typeDef.label} · ${room.name}`;
      break;
    default:
      task.count = intR(rng, 1, 4);
  }

  task.baseReward = reward;
  return task;
}

/** Context helper that assigns walls to tasks without duplicates.
 *  Paint tasks and demolish tasks draw from disjoint pools so a wall is
 *  never both painted and demolished. */
function createOrderContext(rng, template) {
  const wallIds = [];
  template.walls.forEach((w, i) => wallIds.push(i));
  // Shuffle deterministically.
  for (let i = wallIds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [wallIds[i], wallIds[j]] = [wallIds[j], wallIds[i]];
  }
  const paintUsed = new Set();
  const demolishUsed = new Set();

  const takeFrom = (pool, n, used) => {
    const res = [];
    for (const idx of pool) {
      if (res.length >= n) break;
      if (used.has(idx) || demolishUsed.has(idx) || paintUsed.has(idx)) continue;
      res.push(idx);
      used.add(idx);
    }
    return res;
  };

  return {
    takeWalls(room, n) {
      return takeFrom(wallIds, n, paintUsed);
    },
    takeDemolishable(room) {
      const interior = wallIds.filter((i) => !template.walls[i].exterior);
      const res = takeFrom(interior, 1, demolishUsed);
      return res;
    },
    windowCount: template.walls.filter((w) => w.window).length,
    furnitureSetFor(room, kind) {
      const set = template.furnitureSets[room.type];
      if (set && set.length) {
        const shuffled = [...set];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        const count = Math.min(shuffled.length, intR(rng, 2, Math.max(2, shuffled.length)));
        return shuffled.slice(0, count);
      }
      const fallback = {
        furnish_bedroom: ['bed', 'wardrobe', 'lamp'],
        furnish_cosy: ['sofa', 'table', 'rug'],
      }[kind] || ['table', 'chair', 'lamp'];
      return fallback;
    },
  };
}

/**
 * Generate one order.
 * @param {string|number} seed
 * @param {object} opts { now: number (ms), index?: number }
 */
export function generateOrder(seed, opts = {}) {
  const seedNum = typeof seed === 'number' ? seed >>> 0 : hashSeed(String(seed));
  const rng = mulberry32(seedNum);
  const now = opts.now ?? Date.now();

  const template = pickR(rng, HOUSE_TEMPLATES);
  const client = generateClient(rng);
  const ctx = createOrderContext(rng, template);

  // Rooms for tasks: exclude nothing — all rooms may receive tasks.
  const rooms = template.rooms.map((r) => ({
    type: r.type,
    name: r.name,
    rect: r.rect,
    dirtLevel: Math.max(
      1,
      Math.round(intR(rng, 1, 4) * template.dirtBias * (0.7 + rng() * 0.6))
    ),
    wallColor: pickR(rng, PAINT_COLORS).hex,
    floorColor: null, // assigned at build time from template style
    tasks: [],
  }));

  // ---- Task selection -------------------------------------------------
  const taskCount = intR(rng, 4, 9) + (template.houseType === 'house' ? 1 : 0);
  const usableTypes = TASK_TYPES.filter((t) => {
    // Bath-only tasks only for templates that have a bathroom.
    if (t.id === 'scrub_bathroom' && !rooms.some((r) => r.type === 'bathroom')) return false;
    return true;
  });

  const chosen = [];
  const usedKinds = new Set();
  let guard = 0;
  while (chosen.length < taskCount && guard++ < 60) {
    const typeDef = pickR(rng, usableTypes);
    // Prefer diverse kinds, but allow repeats for paint/clean with different rooms.
    if (usedKinds.has(typeDef.id) && rng() < 0.6) continue;
    if (chosen.filter((c) => c.id === typeDef.id).length >= 2) continue;

    // Choose a sensible room for the task.
    let room = pickR(rng, rooms);
    if (typeDef.id === 'scrub_bathroom') room = rooms.find((r) => r.type === 'bathroom');
    if (typeDef.id === 'furnish_bedroom') {
      room = rooms.find((r) => r.type === 'bedroom') || pickR(rng, rooms);
    }
    if (!room) continue;

    const task = buildTask(rng, typeDef, room, ctx, template.houseType);
    // A demolish task must have walls to demolish.
    if (task.type === 'demolish' && (!task.walls || task.walls.length === 0)) continue;
    if (task.type === 'paint' && task.walls && task.walls.length === 0) continue;

    chosen.push(task);
    room.tasks.push(task.id);
    usedKinds.add(typeDef.id);
  }

  // ---- Economy ---------------------------------------------------------
  const taskRewardSum = chosen.reduce((s, t) => s + t.reward, 0);
  const roomCount = rooms.length;
  const typeMultiplier = { studio: 0.9, apartment: 1.0, house: 1.25 }[template.houseType] || 1;
  const baseReward = Math.round((60 + roomCount * 35) * typeMultiplier + rng() * 40);
  const budget = Math.round((taskRewardSum * 0.75 + 120) * typeMultiplier);
  const complexity = chosen.length + roomCount * 0.5;
  const deadlineMinutes = Math.round(6 + complexity * 2.2);
  const deadline = now + deadlineMinutes * 60 * 1000;

  const bonusConditions = [
    { id: 'on_time', label: 'Уложиться в срок', reward: Math.round(baseReward * 0.35) },
    { id: 'under_budget', label: 'Не превысить бюджет', reward: Math.round(baseReward * 0.25) },
  ];
  if (chosen.length >= 6) {
    bonusConditions.push({
      id: 'all_tasks',
      label: 'Выполнить все задачи',
      reward: Math.round(baseReward * 0.3),
    });
  }

  const order = {
    id: `order_${seedNum.toString(36)}_${opts.index ?? 0}`,
    seed: seedNum,
    client,
    houseType: template.houseType,
    templateId: template.id,
    templateName: template.name,
    rooms,
    tasks: chosen,
    budget,
    deadline,
    deadlineMinutes,
    baseReward,
    bonusConditions,
    createdAt: now,
    status: 'offered', // offered | accepted | completed
  };

  order.totalReward = taskRewardSum + baseReward;
  return order;
}

/** Generate `count` distinct offers from a base seed. */
export function generateOrders(count, baseSeed, opts = {}) {
  const base = typeof baseSeed === 'number' ? baseSeed >>> 0 : hashSeed(String(baseSeed));
  const out = [];
  const seen = new Set();
  let i = 0;
  while (out.length < count && i < count * 8) {
    const seed = (base + i * 7919 + 104729) >>> 0;
    i++;
    if (seen.has(seed)) continue;
    seen.add(seed);
    out.push(generateOrder(seed, { ...opts, index: out.length }));
  }
  return out;
}

/** Quick verification summary used by the HUD and smoke tests. */
export function orderSummary(order) {
  const done = order.tasks.filter((t) => t.done).length;
  return {
    total: order.tasks.length,
    done,
    allDone: done === order.tasks.length,
    rewardSoFar: order.tasks.filter((t) => t.done).reduce((s, t) => s + t.reward, 0),
  };
}
