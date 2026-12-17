// In-game side panel showing the current order and its progress.
import { CLIENT_STYLE_TEXT } from '../orders/clientNames.js';
import { orderSummary } from '../orders/orderGenerator.js';

const AVATAR_COLORS = ['#ff8a3d', '#35d07f', '#6ea8fe', '#f7b2d9', '#ffd166', '#b197fc', '#63e6be'];

export function avatarFor(seed) {
  const color = AVATAR_COLORS[seed % AVATAR_COLORS.length];
  const initial = String.fromCharCode(65 + (seed % 26));
  return { color, initial };
}

export class OrderPanel {
  constructor(root) {
    this.root = root;
    this.el = document.createElement('div');
    this.el.id = 'order-panel';
    this.el.classList.add('hidden');
    this.root.appendChild(this.el);
    this.onSubmit = null;
  }

  show(order) {
    this.order = order;
    this.render();
    this.el.classList.remove('hidden');
  }

  hide() {
    this.el.classList.add('hidden');
  }

  render() {
    const order = this.order;
    if (!order) return;
    const s = orderSummary(order);
    const { color, initial } = avatarFor(order.client.avatarSeed);
    const spent = this.spent || 0;
    const allDone = s.allDone;

    this.el.innerHTML = `
      <div class="order-client">
        <div class="avatar" style="background:${color}">${initial}</div>
        <div>
          <div class="c-name">${order.client.name}</div>
          <div class="c-style">${CLIENT_STYLE_TEXT[order.client.style] || ''}</div>
        </div>
      </div>
      <div class="order-rows">
        <div class="order-row"><span class="k">Объект</span><span class="v">${order.templateName}</span></div>
        <div class="order-row"><span class="k">Комнат</span><span class="v">${order.rooms.length}</span></div>
        <div class="order-row"><span class="k">Бюджет</span><span class="v">${Math.round(spent)} / ${order.budget} ₽</span></div>
        <div class="order-row"><span class="k">Награда</span><span class="v">${order.baseReward + s.rewardSoFar} ₽</span></div>
      </div>
      <div style="font-size:12.5px;color:var(--muted)">Прогресс: ${s.done}/${s.total} задач</div>
      <div class="order-progress"><div style="width:${s.total ? (s.done / s.total) * 100 : 0}%"></div></div>
      <button id="submit-order-btn" ${allDone ? '' : 'disabled'}>
        ${allDone ? 'Сдать объект' : 'Выполните все задачи'}
      </button>
    `;
    const btn = this.el.querySelector('#submit-order-btn');
    if (btn && this.onSubmit) btn.addEventListener('click', () => this.onSubmit());
  }

  update(order, spent) {
    this.spent = spent;
    if (!this.el.classList.contains('hidden')) {
      // Re-render only when something meaningful changed.
      const sig = `${order.tasks.filter((t) => t.done).length}|${Math.round(spent)}`;
      if (sig !== this._sig) {
        this._sig = sig;
        this.render();
      }
    }
  }
}
