// End-to-end browser test + screenshot capture using headless Chromium
// (@sparticuz/chromium from npm — works without browser-CDN access).
// Requires the Vite dev server on :5173 (npm run dev).
// Run: node scripts/e2e-test.mjs
import { mkdir } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';

/** Extract the NSS/NSPR runtime libs bundled with @sparticuz/chromium
 *  (needed on minimal systems that lack libnss3). */
function ensureRuntimeLibs() {
  const marker = '/tmp/hf-al2023/lib/libnss3.so';
  if (!existsSync(marker)) {
    const br = path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      '..', 'node_modules', '@sparticuz', 'chromium', 'bin', 'al2023.tar.br'
    );
    if (existsSync(br)) {
      const tar = zlib.brotliDecompressSync(readFileSync(br));
      const tarPath = '/tmp/hf-al2023.tar';
      writeFileSync(tarPath, tar);
      mkdirSync('/tmp/hf-al2023', { recursive: true });
      spawnSync('tar', ['-xf', tarPath, '-C', '/tmp/hf-al2023']);
    }
  }
  const libDir = '/tmp/hf-al2023/lib';
  if (existsSync(path.join(libDir, 'libnss3.so'))) {
    process.env.LD_LIBRARY_PATH = [libDir, process.env.LD_LIBRARY_PATH]
      .filter(Boolean)
      .join(':');
  }
}
ensureRuntimeLibs();

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const URL = process.env.E2E_URL || 'http://127.0.0.1:5173/';

const log = (...a) => console.log('[e2e]', ...a);
let failures = 0;
const check = (name, cond, extra = '') => {
  if (cond) log(`✓ ${name}`);
  else {
    failures++;
    log(`✗ ${name} ${extra}`);
  }
};

let browser = null;

async function main() {
  await mkdir(SHOTS, { recursive: true });

  const executablePath = await chromium.executablePath();
  log('chromium at', executablePath);

  browser = await puppeteer.launch({
    executablePath,
    headless: 'shell',
    args: [
      // Drop Lambda-specific flags that break compositor layer order
      // (the WebGL canvas was painting over the DOM UI in screenshots).
      ...chromium.args.filter(
        (a) => !['--single-process', '--in-process-gpu', '--use-gl=angle'].includes(a)
      ),
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      '--hide-scrollbars',
      '--no-sandbox',
    ],
    defaultViewport: { width: 1280, height: 800 },
  });

  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
  });

  log('goto', URL);
  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 });

  // 1) Boot
  await page.waitForFunction(() => window.game && window.__HF__, { timeout: 20000 });
  check('game booted', true);

  const webgl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  });
  check('webgl available', webgl);

  // 2) Menu screenshot
  await new Promise((r) => setTimeout(r, 800));
  await page.screenshot({ path: path.join(SHOTS, '01-main-menu.png') });
  log('shot: 01-main-menu.png');

  // 3) Orders screen
  await page.click('[data-act="orders"]');
  await page.waitForSelector('.order-card', { visible: true, timeout: 10000 });
  const orderCount = await page.$$eval('.order-card', (els) => els.length);
  check('orders offered (>=3)', orderCount >= 3, `got ${orderCount}`);
  await new Promise((r) => setTimeout(r, 400));
  await page.screenshot({ path: path.join(SHOTS, '02-orders.png') });
  log('shot: 02-orders.png');

  // 4) Accept first order -> loading -> "enter" button
  await page.click('.order-card');
  await page.waitForSelector('#enter-btn', { timeout: 30000 });
  check('house loaded, ready prompt shown', true);

  const assetInfo = await page.evaluate(() => {
    const g = window.game;
    return {
      available: [...g.assets.available],
      walls: g.house ? g.house.walls.length : 0,
      grime: g.house ? g.house.grime.length : 0,
      tasks: g.order ? g.order.tasks.length : 0,
    };
  });
  check(
    'real GLB models loaded (>0)',
    assetInfo.available.length > 0,
    `loaded: ${assetInfo.available.join(',')}`
  );
  check('house has walls', assetInfo.walls >= 4, `walls=${assetInfo.walls}`);
  check('house has grime targets', assetInfo.grime >= 5, `grime=${assetInfo.grime}`);
  check('order has tasks', assetInfo.tasks >= 3, `tasks=${assetInfo.tasks}`);

  // 5) Enter the house
  await page.click('#enter-btn');
  await new Promise((r) => setTimeout(r, 1500));
  const state = await page.evaluate(() => window.game.state);
  check('state = playing', state === 'playing', `state=${state}`);
  // The automated click that obtains pointer lock can move the cursor across
  // the page first; reset the view so the captured gameplay frame is legible.
  await page.evaluate(() => window.game.sceneMgr.camera.rotation.set(0, -Math.PI / 2, 0));
  const cameraPose = await page.evaluate(() => {
    const camera = window.game.sceneMgr.camera;
    return {
      position: camera.position.toArray(),
      rotation: camera.rotation.toArray(),
      locked: window.game.player.isLocked,
    };
  });
  log('camera pose', JSON.stringify(cameraPose));
  await page.screenshot({ path: path.join(SHOTS, '03-gameplay.png') });
  log('shot: 03-gameplay.png');

  // 6) Tool switching (keyboard)
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2', bubbles: true }));
  });
  await new Promise((r) => setTimeout(r, 300));
  const toolIdx = await page.evaluate(() => window.game.tools.current);
  check('tool switch to brush (index1)', toolIdx === 1, `tool=${toolIdx}`);
  await page.screenshot({ path: path.join(SHOTS, '04-brush-palette.png') });

  // 7) Programmatically complete every task through the real code paths and
  //    verify the tracker + payout flow.
  const result = await page.evaluate(() => {
    const g = window.game;
    const order = g.order;
    // emulate house actions for each task kind (same calls the tools make)
    for (const task of order.tasks) {
      if (task.done) continue;
      const kindMap = {
        clean_floor: 'floor_splat', clean_wall: 'wall_stain', remove_trash: 'trash',
        scrub_bathroom: 'bathroom_grime', polish_floor: 'polish_spot',
        fix_leak: 'leak', clean_window: 'window', demolish_clutter: 'clutter',
      };
      if (kindMap[task.kind]) {
        let guard = 0;
        while (!task.done && guard++ < 80) {
          const target = g.house.grime.find(
            (x) => !x.removed && x.kind === kindMap[task.kind] &&
              (task.kind === 'clean_window' || x.room === task.room)
          );
          if (!target) break;
          g.house.removeGrime(target.id);
          g._handleAction({ action: 'remove-grime', kind: kindMap[task.kind], room: target.room });
        }
      } else if (task.kind === 'demolish_wall') {
        const wall = g.house.walls.find((w) => w.idx === task.walls[0]);
        g.house.demolishWall(wall.id);
        g._handleAction({ action: 'demolish-wall', wallIdx: task.walls[0] });
      } else if (task.kind === 'paint_wall' || task.kind === 'repaint_accent') {
        for (const idx of task.walls) {
          const wall = g.house.walls.find((w) => w.idx === idx);
          g.house.paintWall(wall.id, task.color);
          g._handleAction({ action: 'paint-wall', wallIdx: idx, color: task.color });
        }
      } else if (task.kind === 'paint_ceiling') {
        g.house.paintCeiling(task.room, task.color);
        g._handleAction({ action: 'paint-ceiling', room: task.room, color: task.color });
      } else if (task.kind === 'paint_door') {
        const d = g.house.doors[0];
        if (d) {
          g.house.paintDoor(d.id, task.color);
          g._handleAction({ action: 'paint-door', color: task.color });
        }
      } else if (task.requiredItems) {
        const troom = g.order._template.rooms.find((r) => r.name === task.room);
        let off = 0;
        for (const id of task.requiredItems) {
          g.furniture.restore(
            [{ itemId: id, x: troom.rect[0] + 1 + off, z: troom.rect[1] + 1, rot: 0, room: task.room }],
            g.house
          );
          off += 0.8;
        }
        g._checkFurnishTasks();
      }
    }
    return {
      done: order.tasks.filter((t) => t.done).length,
      total: order.tasks.length,
    };
  });
  check(
    'all tasks completable in-browser',
    result.done === result.total,
    `${result.done}/${result.total}`
  );

  // 8) HUD reflects progress
  await new Promise((r) => setTimeout(r, 500));
  const hudCount = await page.$eval('#hud-taskcount', (el) => el.textContent);
  check('HUD task counter updated', hudCount.includes(`${result.total}/${result.total}`), hudCount);
  await page.screenshot({ path: path.join(SHOTS, '05-all-tasks-done.png') });

  // 9) Submit order -> payout screen
  const canSubmit = await page.$eval('#submit-order-btn', (b) => !b.disabled).catch(() => null);
  check('submit button enabled', canSubmit === true);
  if (canSubmit) {
    await page.click('#submit-order-btn');
    try {
      await page.waitForSelector('#complete-screen:not(.hidden)', { timeout: 8000 });
    } catch (err) {
      const diagnostic = await page.evaluate(() => {
        const game = window.game;
        const button = document.querySelector('#submit-order-btn');
        const rect = button?.getBoundingClientRect();
        const target = rect && document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
        return {
          state: game?.state,
          completeClass: game?.menu?.completeEl?.className,
          hasSubmitCallback: typeof game?.orderPanel?.onSubmit,
          pointerLock: document.pointerLockElement?.id || null,
          buttonPresent: !!button,
          buttonDisabled: button?.disabled,
          targetAtButton: target ? `${target.tagName}#${target.id}.${target.className}` : null,
          completedTasks: game?.order?.tasks?.filter((task) => task.done).length,
          orderTasks: game?.order?.tasks?.length,
        };
      });
      log('submit diagnostic', JSON.stringify(diagnostic), 'page errors:', errors.join(' | '));
      throw err;
    }
    const payout = await page.$eval('#complete-screen .payout', (el) => el.textContent);
    check('payout shown', /₽/.test(payout), payout);
    await page.screenshot({ path: path.join(SHOTS, '06-order-complete.png') });
    log('shot: 06-order-complete.png');
  }

  // 10) Shop screen
  await page.evaluate(() => {
    const g = window.game;
    g.menu.hideAll();
    g.state = 'playing';
    g.shop.open();
  });
  await new Promise((r) => setTimeout(r, 500));
  const shopItems = await page.$$eval('.shop-item', (els) => els.length);
  check('shop renders items', shopItems >= 10, `items=${shopItems}`);
  await page.screenshot({ path: path.join(SHOTS, '07-shop.png') });

  // 11) No page errors
  const realErrors = errors.filter(
    (e) => !/favicon|Failed to load resource: the server responded with a status of 404/i.test(e)
  );
  check('no console/page errors', realErrors.length === 0, realErrors.slice(0, 5).join(' | '));

  console.log(failures === 0 ? '\nE2E: ALL CHECKS PASSED' : `\nE2E: ${failures} FAILURES`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main()
  .catch((err) => {
    console.error('[e2e] fatal:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      if (browser) await browser.close();
    } catch { /* ignore */ }
    // Hard-exit: chromium child processes can keep the event loop alive.
    setTimeout(() => process.exit(process.exitCode ?? 0), 500).unref();
  });
