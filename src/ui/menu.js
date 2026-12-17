// Full-screen menus: start, orders, settings, pause, loading, completion.
import { avatarFor } from './orderPanel.js';

export class Menu {
  constructor(root) {
    this.root = root;
    this.callbacks = {}; // name -> fn
    this.settings = { volume: 0.7, sensitivity: 1, shadows: true, fov: 72 };

    this.startEl = this._makeScreen('start-screen');
    this.ordersEl = this._makeScreen('orders-screen');
    this.settingsEl = this._makeScreen('settings-screen');
    this.pauseEl = this._makeScreen('pause-screen');
    this.loadingEl = this._makeScreen('loading-screen');
    this.completeEl = this._makeScreen('complete-screen');
    this._renderStart(true);
    this.hideAll();
    this.showStart();
  }

  on(name, fn) {
    this.callbacks[name] = fn;
  }

  _emit(name, arg) {
    if (this.callbacks[name]) this.callbacks[name](arg);
  }

  _makeScreen(id) {
    const el = document.createElement('div');
    el.id = id;
    el.className = 'screen hidden';
    this.root.appendChild(el);
    return el;
  }

  hideAll() {
    [this.startEl, this.ordersEl, this.settingsEl, this.pauseEl, this.loadingEl, this.completeEl].forEach((e) =>
      e.classList.add('hidden')
    );
  }

  // ------------------------------------------------------------ start
  _renderStart(hasSave) {
    this.startEl.innerHTML = `
      <h1>House Flipper Clone</h1>
      <div class="subtitle">Выбирай заказ, ремонтируй дом и зарабатывай</div>
      <div class="menu-buttons">
        <button class="btn primary" data-act="new-game">Новая игра</button>
        <button class="btn" data-act="continue" ${hasSave ? '' : 'disabled'}>▶ Продолжить</button>
        <button class="btn" data-act="orders">Заказы</button>
        <button class="btn" data-act="settings">Настройки</button>
      </div>
      <div class="footer-note">
        <kbd>WASD</kbd> движение · <kbd>ЛКМ</kbd> инструмент · <kbd>1-4</kbd> выбор инструмента ·
        <kbd>Tab</kbd> магазин · <kbd>Esc</kbd> пауза
      </div>
    `;
    this.startEl.querySelectorAll('[data-act]').forEach((b) =>
      b.addEventListener('click', () => this._emit('start-action', b.dataset.act))
    );
  }

  refreshStart(hasSave) {
    this._renderStart(hasSave);
  }

  showStart() {
    this.hideAll();
    this.startEl.classList.remove('hidden');
  }

  // ----------------------------------------------------------- orders
  showOrders(orders, { canAccept = true } = {}) {
    this.hideAll();
    const cards = orders
      .map((o, i) => {
        const { color, initial } = avatarFor(o.client.avatarSeed);
        const doneCount = o.tasks.length;
        const typeLabel = { apartment: 'Квартира', house: 'Дом', studio: 'Студия' }[o.houseType];
        return `
        <div class="order-card" data-index="${i}" ${canAccept ? '' : 'style=opacity:.55;pointer-events:none'}>
          <div class="order-client">
            <div class="avatar" style="background:${color};width:38px;height:38px;font-size:16px">${initial}</div>
            <div>
              <div class="c-name" style="font-size:14px">${o.client.name}</div>
              <div class="c-style">${o.templateName}</div>
            </div>
          </div>
          <div class="o-title">${typeLabel} · ${o.rooms.length} комн.</div>
          <div class="o-meta">Срок ${o.deadlineMinutes} мин · Бюджет ${o.budget} ₽</div>
          <div class="o-tags">
            <span class="tag reward">+${o.totalReward} ₽</span>
            <span class="tag">${doneCount} задач</span>
            <span class="tag type">${o.tasks[0]?.label || ''}</span>
          </div>
          <div class="o-reward">${o.baseReward} ₽ базовая</div>
        </div>`;
      })
      .join('');

    this.ordersEl.innerHTML = `
      <h1 style="font-size:36px">Доступные заказы</h1>
      <div class="subtitle">Выбери объект — и вперёд к ремонту</div>
      <div class="orders-grid">${cards}</div>
      <div class="menu-buttons" style="margin-top:20px">
        <button class="btn small" id="orders-back">← Назад</button>
      </div>
    `;
    this.ordersEl.querySelectorAll('.order-card').forEach((c) =>
      c.addEventListener('click', () => this._emit('accept-order', Number(c.dataset.index)))
    );
    this.ordersEl.querySelector('#orders-back').addEventListener('click', () => this._emit('back-to-start'));
    this.ordersEl.classList.remove('hidden');
  }

  // --------------------------------------------------------- settings
  showSettings(backTarget = 'start') {
    this.hideAll();
    const s = this.settings;
    this.settingsEl.innerHTML = `
      <h1 style="font-size:34px">Настройки</h1>
      <div class="settings-panel">
        <div class="setting-row">
          <div class="s-label"><span>Громкость</span><span id="val-volume">${Math.round(s.volume * 100)}%</span></div>
          <input type="range" id="set-volume" min="0" max="100" value="${Math.round(s.volume * 100)}">
        </div>
        <div class="setting-row">
          <div class="s-label"><span>Чувствительность мыши</span><span id="val-sens">${s.sensitivity.toFixed(2)}×</span></div>
          <input type="range" id="set-sens" min="30" max="250" value="${Math.round(s.sensitivity * 100)}">
        </div>
        <div class="setting-row">
          <div class="s-label"><span>Поле зрения (FOV)</span><span id="val-fov">${s.fov}°</span></div>
          <input type="range" id="set-fov" min="60" max="100" value="${s.fov}">
        </div>
        <div class="setting-row">
          <div class="s-label"><span>Тени</span><span id="val-shadows">${s.shadows ? 'Вкл' : 'Выкл'}</span></div>
          <input type="range" id="set-shadows" min="0" max="1" value="${s.shadows ? 1 : 0}">
        </div>
        <button class="btn primary" id="settings-back">Готово</button>
      </div>
    `;
    const emit = (key, value) => this._emit('setting-changed', { key, value });
    this.settingsEl.querySelector('#set-volume').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      this.settings.volume = v;
      this.settingsEl.querySelector('#val-volume').textContent = `${e.target.value}%`;
      emit('volume', v);
    });
    this.settingsEl.querySelector('#set-sens').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      this.settings.sensitivity = v;
      this.settingsEl.querySelector('#val-sens').textContent = `${v.toFixed(2)}×`;
      emit('sensitivity', v);
    });
    this.settingsEl.querySelector('#set-fov').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      this.settings.fov = v;
      this.settingsEl.querySelector('#val-fov').textContent = `${v}°`;
      emit('fov', v);
    });
    this.settingsEl.querySelector('#set-shadows').addEventListener('input', (e) => {
      const v = e.target.value === '1';
      this.settings.shadows = v;
      this.settingsEl.querySelector('#val-shadows').textContent = v ? 'Вкл' : 'Выкл';
      emit('shadows', v);
    });
    this.settingsEl.querySelector('#settings-back').addEventListener('click', () => {
      if (backTarget === 'pause') this.showPause();
      else this.showStart();
      this._emit('settings-close', backTarget);
    });
    this.settingsEl.classList.remove('hidden');
  }

  // ------------------------------------------------------------ pause
  showPause() {
    this.hideAll();
    this.pauseEl.innerHTML = `
      <h1>Пауза</h1>
      <div class="subtitle">Ремонт ждёт</div>
      <div class="menu-buttons">
        <button class="btn primary" data-act="resume">▶ Продолжить</button>
        <button class="btn" data-act="settings">Настройки</button>
        <button class="btn" data-act="shop">Магазин</button>
        <button class="btn" data-act="quit">В главное меню</button>
      </div>
    `;
    this.pauseEl.querySelectorAll('[data-act]').forEach((b) =>
      b.addEventListener('click', () => this._emit('pause-action', b.dataset.act))
    );
    this.pauseEl.classList.remove('hidden');
  }

  // ---------------------------------------------------------- loading
  showLoading(title = 'Загрузка объекта…') {
    this.hideAll();
    this.loadingEl.innerHTML = `
      <div class="spinner"></div>
      <h1 style="font-size:30px">${title}</h1>
      <div class="bar-wrap"><div class="bar" id="load-bar"></div></div>
      <div id="loading-status">Подготовка…</div>
    `;
    this.loadingEl.classList.remove('hidden');
  }

  setLoadingProgress(ratio, status) {
    const bar = this.loadingEl.querySelector('#load-bar');
    const st = this.loadingEl.querySelector('#loading-status');
    if (bar) bar.style.width = `${Math.round(ratio * 100)}%`;
    if (st && status) st.textContent = status;
  }

  // --------------------------------------------------------- complete
  showComplete({ order, payout, money }) {
    this.hideAll();
    const bonusRows = payout.bonuses
      .map((b) => `<div class="row"><span>Бонус: ${b.label}</span><span class="pos">+${b.reward} ₽</span></div>`)
      .join('');
    const overspendRow = payout.overspend > 0
      ? `<div class="row"><span>Превышение бюджета</span><span class="neg">-${payout.overspend} ₽</span></div>`
      : '';
    const baseRow = payout.allDone
      ? `<div class="row"><span>Базовая награда</span><span class="pos">+${payout.base} ₽</span></div>`
      : `<div class="row"><span>Базовая награда (не всё выполнено)</span><span class="pos">+${payout.base} ₽</span></div>`;

    this.completeEl.innerHTML = `
      <h1 style="font-size:40px">${payout.allDone ? 'Заказ выполнен!' : 'Заказ сдан частично'}</h1>
      <div class="payout">+${payout.total} ₽</div>
      <div class="breakdown">
        ${baseRow}
        <div class="row"><span>Задачи (${order.tasks.filter((t) => t.done).length}/${order.tasks.length})</span><span class="pos">+${payout.taskSum} ₽</span></div>
        ${bonusRows}
        ${overspendRow}
        <div class="row total"><span>Итого</span><span>${payout.total} ₽</span></div>
        <div class="row"><span>Баланс</span><span>${Math.round(money)} ₽</span></div>
      </div>
      <div class="menu-buttons">
        <button class="btn primary" data-act="orders">Следующие заказы</button>
        <button class="btn" data-act="start">В главное меню</button>
      </div>
    `;
    this.completeEl.querySelectorAll('[data-act]').forEach((b) =>
      b.addEventListener('click', () => this._emit('complete-action', b.dataset.act))
    );
    this.completeEl.classList.remove('hidden');
  }
}
