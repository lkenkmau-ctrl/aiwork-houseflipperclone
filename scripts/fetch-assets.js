#!/usr/bin/env node
/**
 * Fetch free, legally-redistributable 3D models into src/assets/models/
 * and generate CREDITS.md.
 *
 * Sources (checked manually for license compatibility — CC0 / CC-BY only):
 *   1. Direct CC0 asset sites (polyhaven.com, kenney.nl) — attempted first;
 *      may be unreachable behind restrictive network egress.
 *   2. GitHub repositories via api.github.com (git/blobs raw endpoint):
 *        - KhronosGroup/glTF-Sample-Assets   (per-model CC0 / CC-BY licenses)
 *        - BabylonJS/Assets                  (CC-BY-4.0)
 *        - KenneyNL/Starter-Kit-Basic-Scene  (Kenney.nl assets are CC0)
 *
 * Usage:
 *   node scripts/fetch-assets.js            # download missing files
 *   node scripts/fetch-assets.js --force    # re-download everything
 *
 * Notes:
 *   - GH_TOKEN is used if present (never printed).
 *   - Behind a TLS-intercepting proxy set NODE_EXTRA_CA_CERTS to your CA bundle.
 */
import { mkdir, writeFile, access, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODELS_DIR = path.join(ROOT, 'src', 'assets', 'models');
const CREDITS_PATH = path.join(ROOT, 'CREDITS.md');
const API = 'https://api.github.com';
const FORCE = process.argv.includes('--force');

const GH_TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
// Never log the token.

/** Files to fetch from GitHub. out = filename inside src/assets/models/. */
const GITHUB_FILES = [
  // --- Khronos glTF Sample Assets (per-model license in each README) ---
  {
    repo: 'KhronosGroup/glTF-Sample-Assets',
    path: 'Models/ChairDamaskPurplegold/glTF-Binary/ChairDamaskPurplegold.glb',
    out: 'chair.glb',
    title: 'Chair Damask Purplegold',
    author: 'Wayfair',
    license: 'CC-BY-4.0',
    source: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ChairDamaskPurplegold',
  },
  {
    repo: 'KhronosGroup/glTF-Sample-Assets',
    path: 'Models/CommercialRefrigerator/glTF-Binary/CommercialRefrigerator.glb',
    out: 'fridge.glb',
    title: 'Commercial Fridge',
    author: 'Sean Thomas (Sketchfab: foon)',
    license: 'CC-BY-4.0',
    source: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CommercialRefrigerator',
  },
  {
    repo: 'KhronosGroup/glTF-Sample-Assets',
    path: 'Models/AnisotropyBarnLamp/glTF-Binary/AnisotropyBarnLamp.glb',
    out: 'lamp.glb',
    title: 'Anisotropy Barn Lamp',
    author: 'Wayfair',
    license: 'CC-BY-4.0',
    source: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/AnisotropyBarnLamp',
  },
  {
    repo: 'KhronosGroup/glTF-Sample-Assets',
    path: 'Models/Avocado/glTF-Binary/Avocado.glb',
    out: 'avocado.glb',
    title: 'Avocado',
    author: 'Khronos Sample Assets',
    license: 'CC0-1.0',
    source: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Avocado',
  },
  {
    repo: 'KhronosGroup/glTF-Sample-Assets',
    path: 'Models/BoomBox/glTF-Binary/BoomBox.glb',
    out: 'boombox.glb',
    title: 'BoomBox',
    author: 'Khronos Sample Assets',
    license: 'CC0-1.0',
    source: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/BoomBox',
  },
  {
    repo: 'KhronosGroup/glTF-Sample-Assets',
    path: 'Models/ClearcoatWicker/glTF-Binary/ClearcoatWicker.glb',
    out: 'wicker.glb',
    title: 'Clearcoat Wicker',
    author: 'Khronos Sample Assets',
    license: 'CC0-1.0',
    source: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/ClearcoatWicker',
  },

  // --- BabylonJS/Assets (repository licensed CC-BY-4.0) ---
  {
    repo: 'BabylonJS/Assets',
    path: 'meshes/villagePack/cellarDoor/cellarDoor.glb',
    out: 'door.glb',
    title: 'Cellar Door (village pack)',
    author: 'Babylon.js team',
    license: 'CC-BY-4.0',
    source: 'https://github.com/BabylonJS/Assets/tree/master/meshes/villagePack/cellarDoor',
  },
  {
    repo: 'BabylonJS/Assets',
    path: 'meshes/Buildings/window.glb',
    out: 'window.glb',
    title: 'Modular window tile',
    author: 'Babylon.js team',
    license: 'CC-BY-4.0',
    source: 'https://github.com/BabylonJS/Assets/tree/master/meshes/Buildings',
  },
  {
    repo: 'BabylonJS/Assets',
    path: 'meshes/Demos/nmeGlow/lightFixture.glb',
    out: 'light_fixture.glb',
    title: 'Light fixture',
    author: 'Babylon.js team',
    license: 'CC-BY-4.0',
    source: 'https://github.com/BabylonJS/Assets/tree/master/meshes/Demos/nmeGlow',
  },
  {
    repo: 'BabylonJS/Assets',
    path: 'meshes/Buildings/straight.glb',
    out: 'wall_tile.glb',
    title: 'Modular wall tile (straight)',
    author: 'Babylon.js team',
    license: 'CC-BY-4.0',
    source: 'https://github.com/BabylonJS/Assets/tree/master/meshes/Buildings',
  },
  {
    repo: 'BabylonJS/Assets',
    path: 'meshes/Buildings/ceiling.glb',
    out: 'ceiling_tile.glb',
    title: 'Modular ceiling tile',
    author: 'Babylon.js team',
    license: 'CC-BY-4.0',
    source: 'https://github.com/BabylonJS/Assets/tree/master/meshes/Buildings',
  },

  // --- Kenney.nl (CC0) via KenneyNL GitHub ---
  {
    repo: 'KenneyNL/Starter-Kit-Basic-Scene',
    path: 'sample/Mini Arena/Models/GLB format/statue.glb',
    out: 'statue.glb',
    title: 'Statue',
    author: 'Kenney.nl (Kenney Vleugels)',
    license: 'CC0-1.0',
    source: 'https://kenney.nl/assets/',
  },
  {
    repo: 'KenneyNL/Starter-Kit-Basic-Scene',
    path: 'sample/Mini Arena/Models/GLB format/trophy.glb',
    out: 'trophy.glb',
    title: 'Trophy',
    author: 'Kenney.nl (Kenney Vleugels)',
    license: 'CC0-1.0',
    source: 'https://kenney.nl/assets/',
  },
  {
    repo: 'KenneyNL/Starter-Kit-Basic-Scene',
    path: 'sample/Mini Arena/Models/GLB format/bricks.glb',
    out: 'bricks.glb',
    title: 'Bricks',
    author: 'Kenney.nl (Kenney Vleugels)',
    license: 'CC0-1.0',
    source: 'https://kenney.nl/assets/',
  },
  {
    repo: 'KenneyNL/Starter-Kit-Basic-Scene',
    path: 'sample/Mini Arena/Models/GLB format/floor.glb',
    out: 'floor_tile.glb',
    title: 'Modular floor tile',
    author: 'Kenney.nl (Kenney Vleugels)',
    license: 'CC0-1.0',
    source: 'https://kenney.nl/assets/',
  },
  {
    repo: 'KenneyNL/Starter-Kit-Basic-Scene',
    path: 'sample/Mini Arena/Models/GLB format/wall.glb',
    out: 'wall_extra.glb',
    title: 'Modular wall block',
    author: 'Kenney.nl (Kenney Vleugels)',
    license: 'CC0-1.0',
    source: 'https://kenney.nl/assets/',
  },
  {
    repo: 'KenneyNL/Starter-Kit-Basic-Scene',
    path: 'sample/Mini Arena/Models/GLB format/Textures/colormap.png',
    out: 'Textures/colormap.png',
    title: 'Mini Arena colormap (texture used by Kenney GLB files)',
    author: 'Kenney.nl (Kenney Vleugels)',
    license: 'CC0-1.0',
    source: 'https://kenney.nl/assets/',
  },
];

/** Direct CC0 sources to attempt (may be unreachable — recorded either way). */
const DIRECT_SOURCES = [
  {
    name: 'Poly Haven (CC0 textures/models API)',
    url: 'https://api.polyhaven.com/assets?type=models',
    expected: 'JSON asset list',
  },
  {
    name: 'Kenney.nl asset pack page (CC0)',
    url: 'https://kenney.nl/assets/furniture-kit',
    expected: 'HTML page',
  },
];

const FAILED_DIRECT = [];

async function ghJson(urlPath) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'hf-clone-fetch' };
  if (GH_TOKEN) headers.Authorization = `Bearer ${GH_TOKEN}`;
  const res = await fetch(`${API}${urlPath}`, { headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`GET ${urlPath} -> ${res.status}`);
  return res.json();
}

async function ghDownloadBlob(repo, sha, dest) {
  const headers = { Accept: 'application/vnd.github.raw', 'User-Agent': 'hf-clone-fetch' };
  if (GH_TOKEN) headers.Authorization = `Bearer ${GH_TOKEN}`;
  const res = await fetch(`${API}/repos/${repo}/git/blobs/${sha}`, {
    headers,
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok) throw new Error(`blob ${sha} -> ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 100) throw new Error(`blob too small (${buf.length} bytes)`);
  await writeFile(dest, buf);
  return buf.length;
}

async function tryDirect(src) {
  try {
    const res = await fetch(src.url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    console.log(`  ✓ direct source reachable: ${src.name} (${text.length} bytes)`);
    return true;
  } catch (err) {
    FAILED_DIRECT.push({ ...src, error: err.message });
    console.log(`  ✗ direct source unreachable: ${src.name} — ${err.message}`);
    return false;
  }
}

async function fileExists(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  console.log('== fetch-assets ==');
  await mkdir(MODELS_DIR, { recursive: true });

  // 1) Probe direct sources (expected to fail behind restricted egress).
  console.log('-- direct CC0 sources --');
  for (const src of DIRECT_SOURCES) await tryDirect(src);

  // 2) GitHub downloads.
  console.log('-- github repositories --');
  const downloaded = [];
  const skipped = [];
  const failed = [];

  const repos = [...new Set(GITHUB_FILES.map((f) => f.repo))];
  const trees = {};
  for (const repo of repos) {
    try {
      const data = await ghJson(`/repos/${repo}/git/trees/HEAD?recursive=1`);
      trees[repo] = new Map(data.tree.map((t) => [t.path, t.sha]));
      console.log(`  tree indexed: ${repo} (${trees[repo].size} entries)`);
    } catch (err) {
      console.log(`  ✗ tree failed: ${repo} — ${err.message}`);
      for (const f of GITHUB_FILES.filter((x) => x.repo === repo)) failed.push({ ...f, error: err.message });
    }
  }

  for (const f of GITHUB_FILES) {
    const dest = path.join(MODELS_DIR, f.out);
    await mkdir(path.dirname(dest), { recursive: true });
    if (!FORCE && existsSync(dest)) {
      skipped.push(f);
      continue;
    }
    try {
      const tree = trees[f.repo];
      if (!tree) throw new Error('no tree');
      const sha = tree.get(f.path);
      if (!sha) {
        // Some repos may reorganize; try a suffix match as a fallback.
        const suffix = f.path.split('/').pop();
        const alt = [...tree.entries()].find(([p]) => p.endsWith(`/${suffix}`));
        if (!alt) throw new Error(`path not found in tree: ${f.path}`);
        const size = await ghDownloadBlob(f.repo, alt[1], dest);
        downloaded.push({ ...f, path: alt[0], size });
        console.log(`  ✓ ${f.out} (${size} bytes) [suffix match]`);
        continue;
      }
      const size = await ghDownloadBlob(f.repo, sha, dest);
      downloaded.push({ ...f, size });
      console.log(`  ✓ ${f.out} (${size} bytes)`);
    } catch (err) {
      failed.push({ ...f, error: err.message });
      console.log(`  ✗ ${f.out} — ${err.message}`);
    }
  }

  // 3) Write CREDITS.md (idempotent, reflects the last run + known files).
  await writeCredits({ downloaded, skipped, failed });

  console.log(`\nDone: ${downloaded.length} downloaded, ${skipped.length} skipped (exist), ${failed.length} failed.`);
  if (FAILED_DIRECT.length) {
    console.log(`Direct CC0 sites unreachable (${FAILED_DIRECT.length}) — GitHub sources used instead.`);
  }
  if (failed.length) {
    console.log('Some files failed; the game falls back to procedural models for those keys.');
    process.exitCode = 0; // graceful: fallbacks are built in
  }
}

async function writeCredits({ downloaded, skipped, failed }) {
  const now = new Date().toISOString().slice(0, 10);
  const all = [...downloaded, ...skipped];
  // Stable union of every file this script knows about (for re-runs).
  const known = new Map();
  for (const f of GITHUB_FILES) known.set(f.out, f);
  for (const f of failed) known.set(f.out, f);

  const rows = [...known.values()]
    .sort((a, b) => a.out.localeCompare(b.out))
    .map((f) => {
      const status = downloaded.some((d) => d.out === f.out)
        ? 'downloaded'
        : skipped.some((s) => s.out === f.out)
          ? 'present'
          : 'unavailable';
      return `| \`${f.out}\` | ${f.title} | ${f.author} | ${f.license} | ${status} | ${f.source} |`;
    })
    .join('\n');

  const directRows = FAILED_DIRECT.map((f) => `| ${f.name} | \`${f.url}\` | ${f.error} |`).join('\n');

  const content = `# CREDITS — House Flipper Clone

Generated by \`scripts/fetch-assets.js\` on ${now}.

All third-party assets below are redistributed under their original
**CC0 / CC-BY / MIT-compatible** licenses. No paid or pirated assets are used.

## Downloaded 3D models

| File | Title | Author | License | Status | Source |
|------|-------|--------|---------|--------|--------|
${rows}

## Direct CC0 sources attempted (may be blocked by network policy)

| Source | URL | Result |
|--------|-----|--------|
${directRows || '| — | — | all direct sources reachable |'}

## Procedural fallbacks (created by this project, MIT)

When a model above is unavailable, the game builds an equivalent from
primitives (\`BoxGeometry\` / \`CylinderGeometry\` / \`SphereGeometry\`) in
\`src/gameplay/furniture.js\` (\`BUILDERS\`):

- Furniture: chair, table, sofa, bed, wardrobe, lamp, rug, plant, TV, shelf,
  fridge, desk, mirror, statue, trophy, avocado, boombox, wicker basket, bricks
- Tools (view-models): hammer, brush, mop, sponge
- House elements: parametric walls, floors, ceilings, doors, windows
- Grime: floor splats, wall stains, trash, leaks, window dirt ( decals )
- Sounds: procedurally synthesized with WebAudio (\`src/audio.js\`)

## Third-party notices

- Kenney assets © Kenney Vleugels — CC0 1.0 (<https://kenney.nl/assets/>)
- Babylon.js sample assets © Microsoft / Babylon.js team — CC-BY 4.0
  (<https://github.com/BabylonJS/Assets>)
- Khronos glTF Sample Assets — individual per-model licenses (see table above;
  each model directory contains its own README/LICENSE)
- Three.js (MIT), cannon-es (MIT), Electron (MIT), Vite (MIT)

## License of this project

Source code: MIT (see repository). If you redistribute the game, keep this
file intact so authors of CC-BY models receive attribution.
`;

  await writeFile(CREDITS_PATH, content);
  console.log(`  CREDITS.md written (${content.length} bytes)`);
}

main().catch((err) => {
  console.error('fetch-assets failed:', err);
  process.exitCode = 1;
});
