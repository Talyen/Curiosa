// Desktop window for Curiosa on macOS and Windows.
// `npm run dev:desktop` plays the source with live reload. `npm run desktop` plays the production build.
// `--check` opens the game out of sight with an empty save, and exits once it has drawn. Releases run it.
import { app, BrowserWindow, ipcMain, Menu, net, protocol, shell } from 'electron';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const NAME = 'Curiosa';
const ORIGIN = 'curiosa://game';
// Fixed, because saves belong to the address. Differs from the browser's ports so both can run at once.
const DEV_PORT = 5176;
const root = fileURLToPath(new URL('..', import.meta.url));
const dist = path.join(root, 'dist');
const icon = path.join(root, 'desktop/icon.png');
const dev = !app.isPackaged && process.argv.includes('--dev');
const check = process.argv.includes('--check');

let win;

app.setName(NAME);
app.setPath('userData', check
  ? mkdtempSync(path.join(app.getPath('temp'), 'curiosa-check-'))
  : path.join(app.getPath('appData'), dev ? `${NAME} Dev` : NAME));
protocol.registerSchemesAsPrivileged([
  { scheme: 'curiosa', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

/** Serves the production build, and nothing outside it. */
function serveBuild() {
  protocol.handle('curiosa', async (request) => {
    const file = path.join(dist, decodeURIComponent(new URL(request.url).pathname));
    const missing = () => new Response('Not found', { status: 404 });
    if (!file.startsWith(dist + path.sep)) return missing();
    const page = file === dist + path.sep ? path.join(dist, 'index.html') : file;
    const whole = await net.fetch(pathToFileURL(page).href).catch(missing);
    // Music is asked for in pieces. Without them a song can't start partway in, or come round again.
    const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '') ?? [];
    if (!from || !whole.ok) return whole;
    const body = await whole.blob();
    const start = Number(from);
    const end = Math.min(to ? Number(to) : Infinity, body.size - 1);
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${body.size}` } });
    return new Response(body.slice(start, end + 1), {
      status: 206,
      headers: {
        'accept-ranges': 'bytes',
        'content-length': String(end - start + 1),
        'content-range': `bytes ${start}-${end}/${body.size}`,
        'content-type': whole.headers.get('content-type') ?? 'application/octet-stream',
      },
    });
  });
  return `${ORIGIN}/`;
}

async function serveSource() {
  const { createServer } = await import('vite');
  const server = await createServer({ root, server: { host: '127.0.0.1', port: DEV_PORT, strictPort: true, open: false } });
  await server.listen();
  return `http://127.0.0.1:${DEV_PORT}/`;
}

/**
 * The game's saves in one plain file, which Steam Cloud carries between computers when the game is played through Steam.
 * The folder is set in Steamworks, so it can't move. See Docs/Saves.md.
 */
function keepSaves(url) {
  const file = path.join(app.getPath('userData'), 'saves', 'curiosa.json');
  const ours = (event) => event.senderFrame?.url.startsWith(url);
  ipcMain.handle('save:read', (event) => {
    if (!ours(event)) return null;
    try {
      return readFileSync(file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      // Better to play without the file than to replace one that is only locked.
      throw error;
    }
  });
  ipcMain.on('save:write', (event, text) => {
    if (!ours(event) || typeof text !== 'string') return;
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      // Moved into place whole, so a crash never leaves half a save.
      writeFileSync(`${file}.new`, text);
      renameSync(`${file}.new`, file);
    } catch (error) {
      console.error('The save file could not be written.', error);
    }
  });
}

function openWindow(url) {
  keepSaves(url);
  win = new BrowserWindow({
    title: NAME,
    icon,
    show: !check,
    width: 1280,
    height: 720,
    minWidth: 1280,
    minHeight: 600,
    useContentSize: true,
    backgroundColor: '#0a2019',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(root, 'desktop/preload.cjs'),
      devTools: dev,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    }
  });
  // Web links open in the browser. The window only ever shows the game.
  win.webContents.setWindowOpenHandler((link) => {
    if (link.url.startsWith('https://')) void shell.openExternal(link.url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event) => {
    if (new URL(event.url).host !== new URL(url).host) event.preventDefault();
  });
  return win.loadURL(url);
}

function buildMenu() {
  const mac = process.platform === 'darwin';
  return Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu' }, { role: 'editMenu' }] : []),
    {
      label: 'View',
      submenu: [...(dev ? [{ role: 'reload' }, { role: 'toggleDevTools' }] : []), { role: 'togglefullscreen' }]
    },
    ...(mac ? [{ role: 'windowMenu' }] : [])
  ]);
}

/** Resolves once the game has put something on the table, and fails if it never does. */
async function untilDrawn() {
  for (let tries = 0; tries < 150; tries += 1) {
    if (await win.webContents.executeJavaScript("document.getElementById('root')?.childElementCount > 0")) return;
    await new Promise((resolve) => { setTimeout(resolve, 200); });
  }
  throw new Error('The game never appeared.');
}

async function start() {
  if (check) app.dock?.hide();
  await app.whenReady();
  Menu.setApplicationMenu(buildMenu());
  if (!app.isPackaged) app.dock?.setIcon(icon);
  await openWindow(dev ? await serveSource() : serveBuild());
  if (check) {
    await untilDrawn();
    app.exit(0);
  }
}

// A second launch brings the open window forward, since two copies would fight over one save.
if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  start().catch((error) => {
    console.error(error);
    app.exit(1);
  });
} else {
  console.log(`${NAME} is already open.`);
  app.quit();
}
