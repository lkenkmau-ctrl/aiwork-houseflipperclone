// Preload script: exposes a minimal, safe API to the renderer.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('houseFlipper', {
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),
  isElectron: true,
  platform: process.platform,
});
