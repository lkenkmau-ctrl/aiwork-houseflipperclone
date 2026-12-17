// Main Electron process.
// Loads the Vite dev server in development, the built dist/ bundle in production.
const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');

const isDev = !app.isPackaged && process.env.VITE_DEV_SERVER_URL !== undefined;
const devServerUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';

// Allow the renderer (file:// origin) to fetch bundled GLB models.
app.commandLine.appendSwitch('allow-file-access-from-files');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    title: 'House Flipper Clone',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: '#1a1a1f',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
    },
  });

  Menu.setApplicationMenu(null);

  if (isDev) {
    mainWindow.loadURL(devServerUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, 'dist', 'index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    if (process.env.HF_DEBUG === '1') mainWindow.webContents.openDevTools({ mode: 'detach' });
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Allow the renderer to report its state during automated smoke tests.
ipcMain.handle('app:get-info', () => ({
  name: app.getName(),
  version: app.getVersion(),
  electron: process.versions.electron,
  platform: process.platform,
}));

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
