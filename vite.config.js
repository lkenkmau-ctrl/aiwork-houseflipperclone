import { defineConfig } from 'vite';
import { resolve } from 'path';

// Renderer build config for Electron.
// root = src/, output = dist/ (loaded by main.js via file:// in production)
export default defineConfig({
  root: resolve(__dirname, 'src'),
  // src/assets (models/, textures/, sounds/) is served at the site root:
  //   src/assets/models/chair.glb  ->  /models/chair.glb  ->  dist/models/chair.glb
  publicDir: resolve(__dirname, 'src/assets'),
  base: './',
  build: {
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true,
    target: 'chrome120',
    sourcemap: false,
    rollupOptions: {
      input: resolve(__dirname, 'src/index.html'),
    },
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // Arena previews are served under a per-session hostname.
    allowedHosts: true,
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
});
