// HUD: money, budget, timer, task list, tool bar, palette, toasts.
import { TOOLS } from '../gameplay/tools.js';
import { PAINT_COLORS } from '../orders/orderTemplates.js';

const TOOL_ICONS = { hammer: 'М', brush: 'К', mop: 'У', hand: 'Р' };

export class HUD {
  constructor(root) {
    this.root = root;
    this.el = document.createElement('div');
    this.el.id = 'hud';
    this.el.classList.add('hidden');
    this.el.innerHTML = `
      <div id="crosshair"></div>
      <div class="hud-top">
        <div class="chip money"><span class="label">Баланс</span><span id="hud-money">0</span></div>
        <div class="chip budget" id="hud-budget-chip"><span class="label">Бюджет</span><span id="hud-budget">0</span></div>
        <div class="chip timer" id="hud-timer-chip"><span class="label">Срок</span><span id="hud-timer">--:--</span></div>
        <div class="chip"><span class="label">Задач</span><span id="hud-taskcount">0/0</span></div>
      </div>
      <div id="task-list"><h3><span>Задачи заказа</span><span id="task-reward-sum"></span></h3><div id="task-items"></div></div>
      <div id="tool-bar"></div>
      <div id="paint-palette" class="hidden"></div>
      <div id="hud-hint" class="hidden"></div>
      <div id="interact-hint" class="hidden"></div>
      <div id="toast-container"></div>
    `;
    root.appendChild(this.el);

    this.$ = (sel) => this.el.querySelector(sel);
    this._buildToolBar();
    this._buildPalette();
    this._toastTimer = null;
  }

  _buildToolBar() {
    const bar = this.$('#tool-bar');
    bar.innerHTML = TOOLS.map(
      (t, i) => `
      <div class="tool-slot" data-tool="${i}">
        <div class="num">${i + 1}</div>
        <div class="icon">${TOOL_ICONS[t.id]}</div>
        <div class="t-name">${t.name}</div>
      </div>`
    ).join('');
  }

  _buildPalette() {
    const pal = this.$('#paint-palette');
    pal.innerHTML = PAINT_COLORS.map(
      (c, i) => `
      <div class="swatch" data-color="${c.hex}" title="${c.name}" style="background:${c.hex}">
        <span class="key">${i + 1}</span>
      </div>`
    ).join('');
    pal.addEventListener('click', (e) => {
      const sw = e.target.closest('.swatch');
      if (sw && this.onPickColor) this.onPickColor(sw.dataset.color);
    });
  }

  show() {
    this.el.classList.remove('hidden');
  }

  hide() {
    this.el.classList.add('hidden');
  }

  setMoney(v) {
    this.$('#hud-money').textContent = `${Math.round(v)} ₽`;
  }

  setBudget(spent, budget) {
    const chip = this.$('#hud-budget-chip');
    this.$('#hud-budget').textContent = `${Math.round(spent)}/${Math.round(budget)} ₽`;
    chip.classList.toggle('over', spent > budget);
  }

  setTimer(msLeft) {
    const chip = this.$('#hud-timer-chip');
    if (msLeft == null) {
      this.$('#hud-timer').textContent = '∞';
      chip.classList.remove('warning');
      return;
    }
    const s = Math.max(0, Math.floor(msLeft / 1000));
    const m = Math.floor(s / 60);
    const ss = String(s % 60).padStart(2, '0');
    this.$('#hud-timer').textContent = `${m}:${ss}`;
    chip.classList.toggle('warning', msLeft < 60000);
  }

  setTool(index) {
    this.el.querySelectorAll('.tool-slot').forEach((s, i) => {
      s.classList.toggle('active', i === index);
    });
    const tool = TOOLS[index];
    const hint = this.$('#hud-hint');
    hint.classList.remove('hidden');
    hint.innerHTML = `<b>${TOOL_ICONS[tool.id]} ${tool.name}</b><br>${tool.hint}`;
    // Palette only for the brush
    this.$('#paint-palette').classList.toggle('hidden', index !== 1);
  }

  setActiveColor(hex) {
    this.el.querySelectorAll('.swatch').forEach((s) => {
      s.classList.toggle('active', s.dataset.color.toLowerCase() === hex.toLowerCase());
    });
  }

  setTasks(order) {
    const items = this.$('#task-items');
    const done = order.tasks.filter((t) => t.done).length;
    this.$('#hud-taskcount').textContent = `${done}/${order.tasks.length}`;
    const rewardSum = order.tasks.reduce((s, t) => s + t.reward, 0);
    this.$('#task-reward-sum').textContent = `+${rewardSum} ₽`;

    items.innerHTML = order.tasks
      .map((t) => {
        const progress =
          t.count > 1 && t.type === 'clean'
            ? `<span class="task-progress">${t.progress || 0}/${t.count}</span>`
            : '';
        return `
        <div class="task-item ${t.done ? 'done' : ''}">
          <div class="check"></div>
          <span class="task-label">${t.label}</span>
          ${progress}
          <span class="task-reward">+${t.reward}₽</span>
        </div>`;
      })
      .join('');
  }

  toast(message, type = '') {
    const container = this.$('#toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .4s';
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 420);
    }, 2600);
    // cap
    while (container.children.length > 5) container.firstChild.remove();
  }

  showInteractHint(text) {
    const el = this.$('#interact-hint');
    if (!text) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    el.innerHTML = text;
  }
}
