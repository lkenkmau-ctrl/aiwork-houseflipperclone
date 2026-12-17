// Economy: money, budgets, payouts, persistence in localStorage.
const SAVE_KEY = 'hf_clone_save_v1';

const storage = () => (typeof localStorage !== 'undefined' ? localStorage : null);

const DEFAULTS = {
  money: 650,
  completedOrders: 0,
  totalEarned: 0,
  ordersOfferedSeed: 0,
  settings: {
    volume: 0.7,
    sensitivity: 1.0,
    shadows: true,
    fov: 72,
  },
};

export class Economy {
  constructor() {
    this.data = structuredClone(DEFAULTS);
    this.listeners = [];
    this.load();
  }

  onChange(fn) {
    this.listeners.push(fn);
  }

  _emit() {
    for (const fn of this.listeners) fn(this.data);
  }

  load() {
    try {
      const st = storage();
      if (!st) return;
      const raw = st.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.data = {
          ...structuredClone(DEFAULTS),
          ...parsed,
          settings: { ...DEFAULTS.settings, ...(parsed.settings || {}) },
        };
      }
    } catch (err) {
      console.warn('[economy] failed to load save:', err);
    }
    return this.data;
  }

  save() {
    try {
      const st = storage();
      if (!st) return;
      st.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch (err) {
      console.warn('[economy] failed to save:', err);
    }
    this._emit();
  }

  hasSave() {
    try {
      const st = storage();
      return !!st && !!st.getItem(SAVE_KEY);
    } catch {
      return false;
    }
  }

  reset() {
    this.data = structuredClone(DEFAULTS);
    this.save();
  }

  get money() {
    return this.data.money;
  }

  get settings() {
    return this.data.settings;
  }

  earn(amount, reason = '') {
    this.data.money += amount;
    this.data.totalEarned += amount;
    console.log(`[economy] +${amount} (${reason}) — balance ${this.data.money}`);
    this.save();
    return this.data.money;
  }

  /** Returns false (and does nothing) when funds are insufficient. */
  spend(amount, reason = '') {
    if (amount > this.data.money) return false;
    this.data.money -= amount;
    console.log(`[economy] -${amount} (${reason}) — balance ${this.data.money}`);
    this.save();
    return true;
  }

  canAfford(amount) {
    return amount <= this.data.money;
  }

  setSetting(key, value) {
    this.data.settings[key] = value;
    this.save();
  }

  /**
   * Compute the payout for finishing an order.
   * base + task rewards + bonuses (deadline / budget), minus overspend.
   */
  computePayout(order, { finishedAt = Date.now(), spent = 0 } = {}) {
    const taskSum = order.tasks.filter((t) => t.done).reduce((s, t) => s + t.reward, 0);
    const allDone = order.tasks.every((t) => t.done);
    const bonuses = [];
    let bonusSum = 0;

    if (finishedAt <= order.deadline) {
      const b = order.bonusConditions.find((x) => x.id === 'on_time');
      if (b) {
        bonuses.push(b);
        bonusSum += b.reward;
      }
    }
    if (spent <= order.budget) {
      const b = order.bonusConditions.find((x) => x.id === 'under_budget');
      if (b) {
        bonuses.push(b);
        bonusSum += b.reward;
      }
    }
    if (allDone) {
      const b = order.bonusConditions.find((x) => x.id === 'all_tasks');
      if (b) {
        bonuses.push(b);
        bonusSum += b.reward;
      }
    }

    const base = allDone ? order.baseReward : Math.round(order.baseReward * 0.3);
    const overspend = Math.max(0, spent - order.budget);
    const total = Math.max(0, base + taskSum + bonusSum - overspend);

    return { base, taskSum, bonusSum, bonuses, overspend, total, allDone };
  }

  /** Mark order completion bookkeeping. */
  completeOrder(order, payout) {
    this.earn(payout.total, `order ${order.id}`);
    this.data.completedOrders += 1;
    this.save();
  }
}
