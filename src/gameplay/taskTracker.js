// Pure task-progress logic: applies gameplay actions to the order's tasks.
// Used by the game loop AND by scripts/integration-test.mjs (no DOM needed).

/** Task kind -> grime kind produced by the house builder. */
export const GRIME_KIND_BY_TASK = {
  clean_floor: 'floor_splat',
  clean_wall: 'wall_stain',
  remove_trash: 'trash',
  scrub_bathroom: 'bathroom_grime',
  polish_floor: 'polish_spot',
  fix_leak: 'leak',
  clean_window: 'window',
  demolish_clutter: 'clutter',
};

export class TaskTracker {
  /**
   * @param {object} order mutable order whose tasks get progress
   */
  constructor(order) {
    this.order = order;
  }

  /**
   * Apply a tool action to matching tasks.
   * @param {object} action result from ToolSystem.primary()
   * @returns {{changed: boolean, doneTasks: object[]}}
   */
  apply(action) {
    const doneTasks = [];
    if (!action || !this.order) return { changed: false, doneTasks };

    const markDone = (task) => {
      if (!task.done) {
        task.done = true;
        doneTasks.push(task);
      }
    };

    if (action.action === 'remove-grime' || action.action === 'remove-clutter') {
      for (const task of this.order.tasks) {
        if (task.done) continue;
        const needKind = GRIME_KIND_BY_TASK[task.kind];
        if (!needKind || needKind !== action.kind) continue;
        // clean_window counts globally; everything else is room-scoped.
        if (task.kind !== 'clean_window' && task.room && action.room && task.room !== action.room) continue;
        task.progress = (task.progress || 0) + 1;
        if (task.progress >= (task.count || 1)) markDone(task);
      }
    } else if (action.action === 'demolish-wall') {
      for (const task of this.order.tasks) {
        if (task.done || task.kind !== 'demolish_wall') continue;
        if ((task.walls || []).includes(action.wallIdx)) markDone(task);
      }
    } else if (action.action === 'paint-wall') {
      for (const task of this.order.tasks) {
        if (task.done || task.type !== 'paint') continue;
        if (!task.walls || !task.walls.includes(action.wallIdx)) continue;
        if ((task.color || '').toLowerCase() !== (action.color || '').toLowerCase()) continue;
        task.paintedWalls = task.paintedWalls || [];
        if (!task.paintedWalls.includes(action.wallIdx)) {
          task.paintedWalls.push(action.wallIdx);
          task.progress = task.paintedWalls.length;
          if (task.progress >= task.walls.length) markDone(task);
        }
      }
    } else if (action.action === 'paint-ceiling') {
      for (const task of this.order.tasks) {
        if (task.done || task.kind !== 'paint_ceiling') continue;
        if (task.room !== action.room) continue;
        if ((task.color || '').toLowerCase() !== (action.color || '').toLowerCase()) continue;
        markDone(task);
      }
    } else if (action.action === 'paint-door') {
      for (const task of this.order.tasks) {
        if (task.done || task.kind !== 'paint_door') continue;
        if ((task.color || '').toLowerCase() !== (action.color || '').toLowerCase()) continue;
        markDone(task);
      }
    }

    return { changed: doneTasks.length > 0, doneTasks };
  }

  /**
   * Check furnish/install tasks against the items placed in each room.
   * @param {(roomName: string) => string[]} itemsInRoom
   */
  checkFurnish(itemsInRoom) {
    const doneTasks = [];
    for (const task of this.order.tasks) {
      if (task.done || !task.requiredItems) continue;
      const items = itemsInRoom(task.room) || [];
      const need = {};
      for (const id of task.requiredItems) need[id] = (need[id] || 0) + 1;
      const have = {};
      for (const id of items) have[id] = (have[id] || 0) + 1;
      const ok = Object.entries(need).every(([id, n]) => (have[id] || 0) >= n);
      if (ok) {
        task.done = true;
        doneTasks.push(task);
      }
    }
    return { changed: doneTasks.length > 0, doneTasks };
  }

  allDone() {
    return this.order.tasks.every((t) => t.done);
  }
}
