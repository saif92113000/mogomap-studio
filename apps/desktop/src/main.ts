import { app, BrowserWindow, ipcMain, Menu, screen } from 'electron';
import path from 'path';
import fs from 'fs';
import { startLanServer, type LanServerHandle } from './server';

let mainWindow: BrowserWindow | null = null;
let outputWindow: BrowserWindow | null = null;
let lanServer: LanServerHandle | null = null;

function resolveWebDistDir(): string {
  // Packaged via electron-builder extra files: resources/app/web
  const packaged = path.join(__dirname, '..', 'web');
  if (fs.existsSync(path.join(packaged, 'index.html'))) {
    return packaged;
  }
  // Workspace dev path: apps/web/dist
  return path.resolve(__dirname, '..', '..', 'web', 'dist');
}

function isSameOrigin(url: string, allowedOrigin: string): boolean {
  try {
    return new URL(url).origin === allowedOrigin;
  } catch {
    return false;
  }
}

function createMainWindow(port: number) {
  const allowedOrigin = `http://127.0.0.1:${port}`;
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 980,
    minHeight: 620,
    backgroundColor: '#0d0e10',
    title: 'MoGoMap Studio — XGIMI MoGo 4 Laser',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      allowRunningInsecureContent: false,
      webSecurity: true,
    },
  });

  mainWindow.webContents.on('will-navigate', (ev, url) => {
    if (!isSameOrigin(url, allowedOrigin)) ev.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSameOrigin(url, allowedOrigin)) return { action: 'allow' };
    return { action: 'deny' };
  });

  void mainWindow.loadURL(`${allowedOrigin}/`);
  mainWindow.on('closed', () => {
    mainWindow = null;
    if (outputWindow) {
      outputWindow.close();
      outputWindow = null;
    }
  });
}

function openOutputOnDisplay(displayId?: number) {
  if (!lanServer) return { ok: false };
  const allowedOrigin = `http://127.0.0.1:${lanServer.port}`;
  const all = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay();
  const target =
    all.find((d) => d.id === displayId) ??
    all.find((d) => d.id !== primary.id) ??
    primary;

  if (outputWindow && !outputWindow.isDestroyed()) {
    outputWindow.setBounds(target.bounds);
    outputWindow.setFullScreen(true);
    outputWindow.show();
    outputWindow.focus();
    return { ok: true };
  }

  outputWindow = new BrowserWindow({
    x: target.bounds.x,
    y: target.bounds.y,
    width: target.bounds.width,
    height: target.bounds.height,
    frame: false,
    fullscreen: true,
    alwaysOnTop: target.id !== primary.id,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    title: 'MoGoMap Output Stage',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      allowRunningInsecureContent: false,
    },
  });

  outputWindow.webContents.on('will-navigate', (ev, url) => {
    if (!isSameOrigin(url, allowedOrigin)) ev.preventDefault();
  });
  outputWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  void outputWindow.loadURL(`${allowedOrigin}/?mode=output`);
  outputWindow.on('closed', () => {
    outputWindow = null;
  });
  return { ok: true };
}

function buildMenu() {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: 'MoGoMap',
      submenu: [
        { label: 'Launch Projector Output (Auto HDMI)', accelerator: 'CmdOrCtrl+Shift+O', click: () => openOutputOnDisplay() },
        { label: 'Close Projector Output', click: () => outputWindow?.close() },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function bootstrap() {
  // Enable smooth GPU acceleration for WebGL2 projection mapping on Windows 11
  app.commandLine.appendSwitch('ignore-gpu-blocklist');
  app.commandLine.appendSwitch('enable-webgl');

  const webDist = resolveWebDistDir();
  lanServer = await startLanServer(webDist, 5179);

  ipcMain.handle('mogomap:get-displays', () => {
    const primaryId = screen.getPrimaryDisplay().id;
    return screen.getAllDisplays().map((d) => ({
      id: d.id,
      label: d.label || (d.id === primaryId ? 'Primary Display' : 'External HDMI Projector'),
      bounds: d.bounds,
      isPrimary: d.id === primaryId,
      isExternal: d.id !== primaryId,
    }));
  });

  ipcMain.handle('mogomap:open-output', (_ev, displayId: unknown) => {
    const validId = typeof displayId === 'number' && Number.isFinite(displayId) ? displayId : undefined;
    return openOutputOnDisplay(validId);
  });
  ipcMain.handle('mogomap:close-output', () => {
    outputWindow?.close();
    outputWindow = null;
  });
  ipcMain.handle('mogomap:is-output-open', () => Boolean(outputWindow && !outputWindow.isDestroyed()));
  ipcMain.handle('mogomap:get-server-info', () => {
    if (!lanServer) return { running: false, port: 0, lanUrls: [], wsUrl: '', outputUrl: '' };
    return {
      running: true,
      port: lanServer.port,
      lanUrls: lanServer.lanUrls,
      wsUrl: lanServer.wsUrl,
      outputUrl: lanServer.outputUrl,
    };
  });

  buildMenu();
  createMainWindow(lanServer.port);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && lanServer) {
      createMainWindow(lanServer.port);
    }
  });
}

void app.whenReady().then(bootstrap);

app.on('window-all-closed', () => {
  void lanServer?.close();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
