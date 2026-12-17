// Game orchestrator: state machine wiring scene, physics, gameplay and UI.
import './style.css';
import * as THREE from 'three';
import { SceneManager } from './engine/scene.js';
import { PhysicsWorld } from './engine/physics.js';
import { AssetLoader, MODEL_MANIFEST } from './engine/loader.js';
import { Player } from './gameplay/player.js';
import { House } from './gameplay/house.js';
import { ToolSystem, TOOLS } from './gameplay/tools.js';
import { FurnitureSystem, FURNITURE_CATALOG } from './gameplay/furniture.js';
import { Economy } from './gameplay/economy.js';
import { TaskTracker } from './gameplay/taskTracker.js';
import { AudioSystem } from './audio.js';
import { generateOrders, orderSummary } from './orders/orderGenerator.js';
import { HOUSE_TEMPLATES, PAINT_COLORS } from './orders/orderTemplates.js';
import { HUD } from './ui/hud.js';
import { OrderPanel } from './ui/orderPanel.js';
import { Shop } from './ui/shop.js';
import { Menu } from './ui/menu.js';

const ACTIVE_KEY = 'hf_clone_active_v1';

class Game {
  constructor() {
    this.state = 'menu'; // menu | orders | loading | ready | playing | paused | complete
    this.canvas = document.getElementById('game-canvas');
    this.uiRoot = document.getElementById('ui-root');

    this.sceneMgr = new SceneManager(this.canvas);
    this.physics = new PhysicsWorld();
    this.assets = new AssetLoader();
    this.economy = new Economy();
    this.audio = new AudioSystem();

    this.hud = new HUD(this.uiRoot);
    this.orderPanel = new OrderPanel(this.uiRoot);
    this.shop = new Shop(this.uiRoot, this.economy);
    this.menu = new Menu(this.uiRoot);

    this.player = null;
    this.house = null;
    this.tools = null;
    this.furniture = null;

    this.order = null;
    this.offers = [];
    this.orderSpent = 0;
    this.suppressPause = false;
    this._lastHudTick = 0;

    this._bindMenu();
    this._bindKeys();
    this._bindPointerLock();
    this._applySettings(this.economy.settings);

    // Continuous render loop even in menus (nice animated background later).
    this.sceneMgr.start((dt) => this._update(dt));

    this.menu.refreshStart(this.economy.hasSave());
    this.hud.setMoney(this.economy.money);
    this.economy.onChange(() => {
      this.hud.setMoney(this.economy.money);
      this.shop.refreshMoney();
    });

    // Exposed for automated smoke tests.
    window.__HF__ = this;
  }

  // ------------------------------------------------------------ settings
  _applySettings(s) {
    this.menu.settings = { ...s };
    this.audio.setVolume(s.volume);
    if (this.player) this.player.setSensitivity(1.0 * s.sensitivity);
    this.sceneMgr.camera.fov = s.fov;
    this.sceneMgr.camera.updateProjectionMatrix();
    this.sceneMgr.renderer.shadowMap.enabled = !!s.shadows;
    this.sceneMgr.sun.castShadow = !!s.shadows;
  }

  // --------------------------------------------------------------- menu
  _bindMenu() {
    this.menu.on('start-action', (act) => {
      this.audio.resume();
      this.audio.play('click');
      if (act === 'new-game') {
        this.economy.reset();
        this._clearActiveOrder();
        this.openOrders(true);
      } else if (act === 'continue') {
        this._continueGame();
      } else if (act === 'orders') {
        this.openOffers();
      } else if (act === 'settings') {
        this.menu.showSettings('start');
      }
    });

    this.menu.on('back-to-start', () => {
      this.state = 'menu';
      this.menu.showStart();
      this.menu.refreshStart(this.economy.hasSave());
    });

    this.menu.on('accept-order', (idx) => this.startOrder(this.offers[idx]));

    this.menu.on('pause-action', (act) => {
      this.audio.play('click');
      if (act === 'resume') this.resumeFromPause();
      else if (act === 'settings') this.menu.showSettings('pause');
      else if (act === 'shop') {
        this.resumeGameplay(); // unlock-free: keep playing state but open shop
        this.shop.open();
      } else if (act === 'quit') this.quitToMenu();
    });

    this.menu.on('setting-changed', ({ key, value }) => {
      const settings = { ...this.economy.settings, [key]: value };
      this.economy.data.settings = settings;
      this.economy.save();
      this._applySettings(settings);
    });

    this.menu.on('settings-close', () => {
      /* state already correct */
    });

    this.menu.on('complete-action', (act) => {
      this.audio.play('click');
      if (act === 'orders') {
        this.offers = [];
        this.openOrders(true);
      }
      else {
        this.state = 'menu';
        this.menu.showStart();
        this.menu.refreshStart(this.economy.hasSave());
      }
    });

    // Shop wiring
    this.shop.onClose = () => {
      if (this.state === 'playing') this.player?.lock();
    };
    this.shop.onBuyFurniture = (item) => {
      this.audio.play('cash');
      this.orderSpent += item.price;
      this.hud.toast(`Куплено: ${item.name} — ${item.price} ₽`, 'success');
      this.furniture.enterPlacement(item.id);
      this.tools.select(3);
      this.hud.setTool(3);
      this.shop.close();
    };
    this.shop.onBuyPaint = (m) => {
      this.audio.play('cash');
      this.orderSpent += m.price;
      this.hud.toast(`Куплено: ${m.name}`, 'success');
      this.tools.setPaintColor(m.color);
      this.hud.setActiveColor(m.color);
    };

    // HUD palette
    this.hud.onPickColor = (hex) => {
      this.audio.resume();
      this.tools.setPaintColor(hex);
      this.hud.setActiveColor(hex);
    };

    // Submit order button
    this.orderPanel.onSubmit = () => this.submitOrder();
  }

  // -------------------------------------------------------------- offers
  _generateOffers() {
    const seed = (this.economy.data.ordersOfferedSeed || 1) * 7919 + 13;
    this.offers = generateOrders(4, seed, { now: Date.now() });
    this.economy.data.ordersOfferedSeed = (this.economy.data.ordersOfferedSeed || 1) + 1;
    this.economy.save();
  }

  openOrders(fresh) {
    if (fresh) this._generateOffers();
    else if (!this.offers.length) this._generateOffers();
    this.state = 'orders';
    this.menu.showOrders(this.offers, { canAccept: !this.order });
    if (this.order) this.hud.toast('Сначала завершите текущий заказ', 'error');
  }

  openOffers() {
    if (this.order) {
      // Offers regenerate only between orders; show current order screen.
      this.openOrders(false);
      return;
    }
    if (!this.offers.length) this._generateOffers();
    this.state = 'orders';
    this.menu.showOrders(this.offers, { canAccept: true });
  }

  _continueGame() {
    const raw = localStorage.getItem(ACTIVE_KEY);
    if (!raw) {
      this.openOffers();
      return;
    }
    try {
      const saved = JSON.parse(raw);
      this.order = saved.order;
      this.orderSpent = saved.spent || 0;
      this._savedHouse = saved.houseSnap || null;
      this._savedFurniture = saved.furnitureSnap || null;
      this.tracker = new TaskTracker(this.order);
      this.beginLoading();
    } catch (err) {
      console.warn('broken active-order save:', err);
      this._clearActiveOrder();
      this.openOffers();
    }
  }

  _saveActiveOrder() {
    if (!this.order || !this.house) return;
    try {
      localStorage.setItem(
        ACTIVE_KEY,
        JSON.stringify({
          order: this.order,
          spent: this.orderSpent,
          houseSnap: this.house.snapshot(),
          furnitureSnap: this.furniture.snapshot(),
        })
      );
    } catch (err) {
      console.warn('failed to save active order', err);
    }
  }

  _clearActiveOrder() {
    localStorage.removeItem(ACTIVE_KEY);
    this.order = null;
    this.orderSpent = 0;
    this._savedHouse = null;
    this._savedFurniture = null;
  }

  // ------------------------------------------------------- order lifecycle
  async startOrder(order) {
    if (!order) return;
    this.order = order;
    this.order.status = 'accepted';
    this.orderSpent = 0;
    this._savedHouse = null;
    this._savedFurniture = null;
    // Reset task progress for a fresh run.
    for (const t of this.order.tasks) {
      t.done = false;
      t.progress = 0;
      if (t.walls) t.paintedWalls = [];
    }
    this.tracker = new TaskTracker(this.order);
    this.audio.play('ui_open');
    this.beginLoading();
  }

  async beginLoading() {
    this.state = 'loading';
    this.menu.showLoading(`Загрузка: ${this.order.templateName}`);
    this.menu.setLoadingProgress(0.02, 'Загрузка моделей…');

    const template = HOUSE_TEMPLATES.find((t) => t.id === this.order.templateId);
    if (!template) {
      this.hud.toast('Ошибка: шаблон дома не найден', 'error');
      this.state = 'orders';
      this.menu.showOrders(this.offers, { canAccept: !this.order });
      return;
    }

    // Load available GLB models (falls back to procedural builders).
    const keys = Object.keys(MODEL_MANIFEST);
    this.assets.onProgress = (ratio, key) => {
      this.menu.setLoadingProgress(0.02 + ratio * 0.5, `Модели: ${key}`);
    };
    try {
      await this.assets.load(keys);
    } catch (err) {
      console.warn('asset load issue:', err);
    }

    this.menu.setLoadingProgress(0.6, 'Построение дома…');
    await this._raf();

    // Fresh world for the house.
    this._teardownWorld();

    this.furniture = new FurnitureSystem({
      scene: this.sceneMgr.scene,
      physics: this.physics,
      audio: this.audio,
      assets: this.assets,
    });

    this.house = new House({
      scene: this.sceneMgr.scene,
      physics: this.physics,
      order: this.order,
    });
    this.house.build(template);
    if (this._savedHouse) this.house.applySnapshot(this._savedHouse);
    if (this._savedFurniture) this.furniture.restore(this._savedFurniture, this.house);
    this.furniture.onPlaced = (item) => this._onFurniturePlaced(item);

    this.sceneMgr.focusSun(0, 0, Math.max(template.size[0], template.size[1]));

    this.menu.setLoadingProgress(0.85, 'Инструменты и физика…');
    await this._raf();

    this.player = new Player(this.sceneMgr.camera, this.canvas, this.physics);
    this.player.setSensitivity(this.economy.settings.sensitivity);
    this.player.enabled = false;
    this.player.spawn(this.house.spawn.x, 0, this.house.spawn.z);

    this.tools = new ToolSystem({
      camera: this.sceneMgr.camera,
      house: this.house,
      furniture: this.furniture,
      audio: this.audio,
      events: {
        emit: (name, payload) => this._onToolEvent(name, payload),
      },
    });
    this.tools.setPaintColor(this.order.rooms[0]?.wallColor || PAINT_COLORS[0].hex);
    this.hud.setActiveColor(this.tools.paintColor);
    this.tools.select(0);
    this.hud.setTool(0);

    this.menu.setLoadingProgress(1, 'Готово');
    this._saveActiveOrder();

    // Pointer lock requires a fresh user gesture after async loading.
    this.menu.loadingEl.innerHTML = `
            <h1 style="font-size:32px">${this.order.templateName}</h1>
      <div class="subtitle">${this.order.client.name} ждёт результат</div>
      <button class="btn primary" id="enter-btn" style="font-size:18px;padding:14px 34px">Войти в дом</button>
      <div class="footer-note"><kbd>WASD</kbd> · мышь · <kbd>1-4</kbd> инструменты · <kbd>Tab</kbd> магазин</div>
    `;
    this.menu.loadingEl.querySelector('#enter-btn').addEventListener('click', () => {
      this.audio.resume();
      this._beginPlay();
    });
    this.state = 'ready';
  }

  _beginPlay() {
    this.state = 'playing';
    this.menu.hideAll();
    this.hud.show();
    this.orderPanel.show(this.order);
    this.orderPanel.update(this.order, this.orderSpent);
    this.hud.setTasks(this.order);
    this.hud.setBudget(this.orderSpent, this.order.budget);
    this.hud.setMoney(this.economy.money);
    const alreadyComplete = this.tracker?.allDone() ?? false;
    this.player.enabled = !alreadyComplete;
    if (alreadyComplete) {
      this.hud.toast('Все задачи уже выполнены — нажмите «Сдать объект»!', 'success');
    } else {
      this.player.lock();
    }
    this.audio.play('ui_open');
  }

  _teardownWorld() {
    if (this.house) {
      this.house.dispose();
      this.house = null;
    }
    if (this.furniture) {
      this.furniture.clear();
      this.furniture.group && this.sceneMgr.scene.remove(this.furniture.group);
      this.furniture = null;
    }
    if (this.tools && this.tools.viewmodel) {
      this.sceneMgr.camera.remove(this.tools.viewmodel);
    }
    if (this.player) {
      this.player.dispose();
      this.player = null;
    }
    this.tools = null;
  }

  quitToMenu() {
    this._saveActiveOrder();
    this._teardownWorld();
    this.state = 'menu';
    this.hud.hide();
    this.orderPanel.hide();
    this.hud.showInteractHint(null);
    this.menu.showStart();
    this.menu.refreshStart(this.economy.hasSave());
  }

  resumeFromPause() {
    this.menu.hideAll();
    this.state = 'playing';
    this.hud.show();
    this.orderPanel.show(this.order);
    this.player?.lock();
  }

  resumeGameplay() {
    this.menu.hideAll();
    this.state = 'playing';
    this.hud.show();
    this.orderPanel.show(this.order);
    // keep pointer unlocked while the shop is open
  }

  // ---------------------------------------------------------- task logic
  _onFurniturePlaced(item) {
    this.hud.toast(`${item.name} установлен(а) в «${item.room || 'комната'}»`, 'success');
    this._checkFurnishTasks();
    this._saveActiveOrder();
  }

  _checkFurnishTasks() {
    if (!this.tracker) return;
    const res = this.tracker.checkFurnish((room) => this.furniture.itemsInRoom(room));
    if (!res.changed) return;
    for (const task of res.doneTasks) {
      this.audio.play('task');
      this.hud.toast(`${task.label} выполнено — +${task.reward} ₽`, 'reward');
    }
    this._afterTaskChange();
  }

  _onToolEvent(name, payload) {
    if (name !== 'tool-changed') return;
    this.hud.setTool(payload.index);
  }

  _handleAction(res) {
    if (!res || !this.order || !this.tracker) return;

    // Hammer demolition feedback (even when the wall wasn't part of a task).
    if (res.action === 'demolish-wall') this.audio.play('demolish');

    const result = this.tracker.apply(res);
    if (result.doneTasks.length) {
      for (const task of result.doneTasks) {
        this.audio.play('task');
        this.hud.toast(`${task.label} выполнено — +${task.reward} ₽`, 'reward');
      }
    }
    if (res.action === 'place-failed') {
      this.hud.toast('Здесь нельзя установить', 'error');
    }
    if (result.changed) this._afterTaskChange();
  }

  _afterTaskChange() {
    this.hud.setTasks(this.order);
    this.orderPanel.update(this.order, this.orderSpent);
    this._saveActiveOrder();

    const s = orderSummary(this.order);
    if (s.allDone) {
      this.hud.toast('Все задачи выполнены — нажмите «Сдать объект»!', 'success');
      this.audio.play('cash');
      // Pointer lock captures the mouse, so the HUD submit button would be
      // unreachable. Release it once the order is ready to hand in.
      if (this.player?.isLocked) {
        this.suppressPause = true;
        this.player.enabled = false;
        this.player.unlock();
      }
    }
  }

  submitOrder() {
    if (!this.order) return;
    const finishedOrder = this.order;
    const payout = this.economy.computePayout(finishedOrder, {
      finishedAt: Date.now(),
      spent: this.orderSpent,
    });
    finishedOrder.status = 'completed';
    this.economy.completeOrder(finishedOrder, payout);
    this.audio.play('cash');
    this._clearActiveOrder();

    this.player?.unlock();
    this.hud.hide();
    this.orderPanel.hide();
    this.state = 'complete';
    this.menu.showComplete({ order: finishedOrder, payout, money: this.economy.money });
    this._teardownWorld();
  }

  // ------------------------------------------------------------ controls
  _bindKeys() {
    window.addEventListener('keydown', (e) => {
      // Shop toggle
      if (e.code === 'Tab') {
        e.preventDefault();
        if (this.state === 'playing' || this.shop.isOpen) {
          this.audio.resume();
          if (this.shop.isOpen) {
            this.shop.close();
          } else {
            this.suppressPause = true;
            this.player?.unlock();
            this.shop.open();
          }
        }
        return;
      }

      if (this.state !== 'playing') return;
      if (this.shop.isOpen) return;

      // Tools 1..4
      if (e.code.startsWith('Digit')) {
        const n = Number(e.code.slice(5));
        if (n >= 1 && n <= 4 && this.tools) {
          this.audio.resume();
          this.tools.select(n - 1);
          this.hud.setTool(n - 1);
          if (n - 1 === 1) this.hud.setActiveColor(this.tools.paintColor);
          return;
        }
      }

      if (e.code === 'KeyX' && this.tools && this.tools.current === 1) {
        const idx = PAINT_COLORS.findIndex(
          (c) => c.hex.toLowerCase() === this.tools.paintColor.toLowerCase()
        );
        const next = PAINT_COLORS[(idx + 1) % PAINT_COLORS.length];
        this.tools.setPaintColor(next.hex);
        this.hud.setActiveColor(next.hex);
        this.hud.toast(`Цвет: ${next.name}`);
      }

      if (e.code === 'KeyR' && this.furniture?.ghost) {
        this.furniture.rotateGhost();
      }

      if (e.code === 'KeyE' && this.tools) {
        // quick pickup with hand tool
        this.tools.select(3);
        this.hud.setTool(3);
      }
    });
  }

  _bindPointerLock() {
    // The player instance is created per-order, so hook via canvas events.
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      if (!locked && this.state === 'playing' && !this.shop.isOpen && !this.suppressPause) {
        // User pressed Esc → pause.
        this.state = 'paused';
        this.player.enabled = false;
        this.hud.hide();
        this.menu.showPause();
        this.audio.play('ui_close');
      }
      if (locked && this.state === 'paused') {
        this.state = 'playing';
        this.menu.hideAll();
        this.hud.show();
        this.player.enabled = true;
      }
      if (!locked && this.shop.isOpen) {
        // keep shop open
      }
      this.suppressPause = false;
    });

    this.canvas.addEventListener('click', () => {
      if (this.state !== 'playing') return;
      if (this.shop.isOpen) return;
      if (document.pointerLockElement !== this.canvas) {
        this.player?.lock();
        return;
      }
      // Primary tool action.
      this.audio.resume();
      const res = this.tools?.primary();
      this._handleAction(res);
      this.orderPanel.update(this.order, this.orderSpent);
      this.hud.setBudget(this.orderSpent, this.order.budget);
    });

    // Right-click cancels placement
    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.furniture?.ghost) {
        this.furniture.cancelPlacement();
        this.hud.toast('Установка отменена');
      }
    });
  }

  // ------------------------------------------------------------ main loop
  _update(dt) {
    if (this.state === 'playing' || this.state === 'paused' || this.state === 'complete') {
      if (this.physics) this.physics.step(dt);
      if (this.player && this.state === 'playing') this.player.update(dt);
      if (this.tools && this.state === 'playing' && document.pointerLockElement === this.canvas) {
        this.tools.update(dt);
      }
      if (this.house) this.house.update(dt);
    }

    // HUD timer (throttled)
    if (this.state === 'playing' && this.order) {
      const now = performance.now();
      if (now - this._lastHudTick > 250) {
        this._lastHudTick = now;
        this.hud.setTimer(this.order.deadline - Date.now());
        this.hud.setBudget(this.orderSpent, this.order.budget);
      }
    }
  }

  _raf() {
    return new Promise((r) => requestAnimationFrame(() => r()));
  }
}

// ------------------------------------------------------------------ boot
window.addEventListener('DOMContentLoaded', () => {
  window.game = new Game();
  console.log('[HF] House Flipper Clone initialized');
});
