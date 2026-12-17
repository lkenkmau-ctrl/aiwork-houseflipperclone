// Furniture & materials shop modal.
import { FURNITURE_CATALOG, SHOP_MATERIALS } from '../gameplay/furniture.js';

const CATEGORY_ICONS = {
  seating: 'С',
  tables: 'Ст',
  bedroom: 'К',
  storage: 'Ш',
  lighting: 'С',
  decor: 'Д',
  electronics: 'Э',
  appliances: 'Б',
};

export class Shop {
  constructor(root, economy) {
    this.root = root;
    this.economy = economy;
    this.el = document.createElement('div');
    this.el.id = 'shop-screen';
    this.el.classList.add('screen', 'hidden');
    this.root.appendChild(this.el);
    this.tab = 'furniture';
    this.onBuyFurniture = null; // (item) => void
    this.onBuyPaint = null;     // (material) => void
    this.onClose = null;
    this._render();
  }

  open() {
    this._render();
    this.el.classList.remove('hidden');
  }

  close() {
    this.el.classList.add('hidden');
    if (this.onClose) this.onClose();
  }

  get isOpen() {
    return !this.el.classList.contains('hidden');
  }

  _render() {
    const money = this.economy.money;
    const body =
      this.tab === 'furniture'
        ? `<div class="shop-grid">
            ${FURNITURE_CATALOG.map(
              (item) => `
              <div class="shop-item">
                <div class="si-icon">${CATEGORY_ICONS[item.category] || 'М'}</div>
                <div class="si-name">${item.name}</div>
                <div class="si-price">${item.price} ₽</div>
                <button class="si-buy" data-buy="${item.id}" ${money < item.price ? 'disabled' : ''}>
                  ${money < item.price ? 'Не хватает' : 'Купить и поставить'}
                </button>
              </div>`
            ).join('')}
          </div>`
        : `<div class="shop-grid">
            ${SHOP_MATERIALS.map(
              (m) => `
              <div class="shop-item">
                <div class="si-icon"><span class="dot" style="display:inline-block;width:34px;height:34px;border-radius:8px;background:${m.color};border:1px solid rgba(255,255,255,.3)"></span></div>
                <div class="si-name">${m.name}</div>
                <div class="si-price">${m.price} ₽</div>
                <button class="si-buy" data-paint="${m.id}" ${money < m.price ? 'disabled' : ''}>
                  ${money < m.price ? 'Не хватает' : 'Купить'}
                </button>
              </div>`
            ).join('')}
          </div>`;

    this.el.innerHTML = `
      <div class="shop-panel">
        <div class="shop-head">
          <h2>Магазин</h2>
          <span class="money">Баланс: ${Math.round(money)} ₽</span>
          <button class="btn small" id="shop-close">Закрыть (Tab)</button>
        </div>
        <div class="shop-tabs">
          <button class="shop-tab ${this.tab === 'furniture' ? 'active' : ''}" data-tab="furniture">Мебель</button>
          <button class="shop-tab ${this.tab === 'paint' ? 'active' : ''}" data-tab="paint">Материалы</button>
        </div>
        ${body}
        <div class="shop-foot">
          <span style="color:var(--muted);font-size:13px">
            Купленная мебель сразу попадает в режим установки (<kbd>ЛКМ</kbd> — поставить, <kbd>R</kbd> — повернуть).
          </span>
        </div>
      </div>
    `;

    this.el.querySelectorAll('.shop-tab').forEach((t) =>
      t.addEventListener('click', () => {
        this.tab = t.dataset.tab;
        this._render();
      })
    );
    this.el.querySelector('#shop-close').addEventListener('click', () => this.close());
    this.el.querySelectorAll('[data-buy]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.buy;
        const item = FURNITURE_CATALOG.find((f) => f.id === id);
        if (!item) return;
        if (!this.economy.canAfford(item.price)) return;
        this.economy.spend(item.price, `furniture ${id}`);
        this._render();
        if (this.onBuyFurniture) this.onBuyFurniture(item);
      })
    );
    this.el.querySelectorAll('[data-paint]').forEach((b) =>
      b.addEventListener('click', () => {
        const id = b.dataset.paint;
        const m = SHOP_MATERIALS.find((p) => p.id === id);
        if (!m) return;
        if (!this.economy.canAfford(m.price)) return;
        this.economy.spend(m.price, `paint ${id}`);
        this._render();
        if (this.onBuyPaint) this.onBuyPaint(m);
      })
    );
  }

  refreshMoney() {
    if (this.isOpen) this._render();
  }
}
