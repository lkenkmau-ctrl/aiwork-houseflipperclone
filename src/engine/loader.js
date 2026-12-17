// GLB asset loader with progress reporting and graceful fallbacks.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = 'models/'; // publicDir (src/assets) is served at the site root.

/**
 * Central registry of downloadable models.
 * `url` is fetched when present; when the fetch fails the `fallback`
 * factory builds a procedural stand-in so the game always runs.
 */
export const MODEL_MANIFEST = {
  hammer: { url: 'hammer.glb', fallback: 'hammer' },
  brush: { url: 'brush.glb', fallback: 'brush' },
  mop: { url: 'mop.glb', fallback: 'mop' },
  sponge: { url: 'sponge.glb', fallback: 'sponge' },
  chair: { url: 'chair.glb', fallback: 'chair' },
  table: { url: 'table.glb', fallback: 'table' },
  sofa: { url: 'sofa.glb', fallback: 'sofa' },
  bed: { url: 'bed.glb', fallback: 'bed' },
  wardrobe: { url: 'wardrobe.glb', fallback: 'wardrobe' },
  lamp: { url: 'lamp.glb', fallback: 'lamp' },
  rug: { url: 'rug.glb', fallback: 'rug' },
  plant: { url: 'plant.glb', fallback: 'plant' },
  tv: { url: 'tv.glb', fallback: 'tv' },
  shelf: { url: 'shelf.glb', fallback: 'shelf' },
  fridge: { url: 'fridge.glb', fallback: 'fridge' },
  desk: { url: 'desk.glb', fallback: 'desk' },
  door: { url: 'door.glb', fallback: 'door' },
  window: { url: 'window.glb', fallback: 'window' },
  // Real GLB models fetched by scripts/fetch-assets.js (CC0 / CC-BY only)
  statue: { url: 'statue.glb', fallback: 'statue' },
  trophy: { url: 'trophy.glb', fallback: 'trophy' },
  avocado: { url: 'avocado.glb', fallback: 'avocado' },
  boombox: { url: 'boombox.glb', fallback: 'boombox' },
  wicker: { url: 'wicker.glb', fallback: 'wicker' },
  bricks: { url: 'bricks.glb', fallback: 'bricks' },
  light_fixture: { url: 'light_fixture.glb', fallback: 'lamp' },
  // Modular wall/floor/ceiling tiles (fetched for the asset library)
  floor_tile: { url: 'floor_tile.glb', fallback: null, optional: true },
  wall_tile: { url: 'wall_tile.glb', fallback: null, optional: true },
  ceiling_tile: { url: 'ceiling_tile.glb', fallback: null, optional: true },
};

export class AssetLoader {
  constructor() {
    this.loader = new GLTFLoader();
    this.cache = new Map(); // key -> THREE.Group | null (null = use fallback)
    this.available = new Set(); // keys whose GLB actually loaded
    this.onProgress = null; // (ratio0..1, label) => void
  }

  /** Check which manifest models exist on disk (HEAD request). */
  async probe(keys) {
    const results = {};
    for (const key of keys) {
      const entry = MODEL_MANIFEST[key];
      if (!entry || entry.optional === undefined) continue;
      results[key] = await this._exists(BASE + entry.url);
    }
    return results;
  }

  async _exists(url) {
    try {
      const res = await fetch(url, { method: 'HEAD' });
      return res.ok;
    } catch {
      return false;
    }
  }

  /**
   * Load (or probe) a set of models with aggregated progress.
   * Returns Map<key, THREE.Group|null>; null means "use procedural fallback".
   */
  async load(keys, { useCache = true } = {}) {
    const unique = [...new Set(keys)];
    let done = 0;
    const total = unique.length || 1;
    const out = new Map();

    for (const key of unique) {
      if (useCache && this.cache.has(key)) {
        out.set(key, this.cache.get(key));
        done++;
        if (this.onProgress) this.onProgress(done / total, key);
        continue;
      }
      let gltf = null;
      const entry = MODEL_MANIFEST[key];
      if (entry && entry.url) {
        try {
          const exists = await this._exists(BASE + entry.url);
          if (exists) {
            const loaded = await this._loadOne(BASE + entry.url);
            if (loaded) {
              gltf = loaded;
              this.available.add(key);
            }
          }
        } catch (err) {
          console.warn(`[assets] failed to load "${key}":`, err.message);
        }
      }
      this.cache.set(key, gltf);
      out.set(key, gltf);
      done++;
      if (this.onProgress) this.onProgress(done / total, key);
    }
    return out;
  }

  _loadOne(url) {
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => reject(err)
      );
    });
  }

  /** Return a fresh clone of a cached model, or null. */
  instance(key) {
    const src = this.cache.get(key);
    if (!src) return null;
    const clone = src.clone(true);
    clone.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return clone;
  }
}
