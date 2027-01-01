// Shared headless Chrome, static dist/ server, and CDP WebSocket harness for layout, motion, and first-paint checks.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { plainArt } from './plain-art.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
};

export function findChrome() {
  return [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
  ].find((p) => p && fs.existsSync(p));
}

export function requireChrome() {
  const chrome = findChrome();
  if (!chrome) {
    console.error('This check needs Chrome. Set CHROME to its path.');
    process.exit(1);
  }
  return chrome;
}

/** Serves a production dist/ folder over loopback HTTP with optional plain-art stand-ins or WebP latency. */
export async function serveDist(dist, { base = '/', port = 0, plain = false, delayWebpMs = 0, cacheControl, extraRoutes = {} } = {}) {
  const fileCache = new Map();
  const server = http.createServer((req, res) => {
    const route = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!route.startsWith(base)) return res.writeHead(404).end();
    const rel = route.slice(base.length);
    if (rel in extraRoutes) return res.writeHead(200, { 'content-type': 'text/html' }).end(extraRoutes[rel]);
    const pathname = '/' + (rel || 'index.html');
    const file = path.join(dist, pathname);
    if (!file.startsWith(dist + path.sep)) return res.writeHead(404).end();
    let cached = fileCache.get(file);
    if (!cached) {
      if (!fs.statSync(file, { throwIfNoEntry: false })?.isFile()) return res.writeHead(404).end();
      const ext = path.extname(file);
      cached = { body: fs.readFileSync(file), type: TYPES[ext] ?? 'application/octet-stream', ext };
      if (plain && cached.type === 'image/webp') {
        const standIn = plainArt(cached.body);
        if (standIn) cached = { body: standIn, type: TYPES['.svg'], ext: '.svg' };
      }
      fileCache.set(file, cached);
    }
    const headers = { 'content-type': cached.type, 'content-length': cached.body.length };
    if (cacheControl) headers['cache-control'] = cacheControl;
    else if (pathname.startsWith('/assets/')) headers['cache-control'] = 'public, max-age=31536000, immutable';
    const respond = () => res.writeHead(200, headers).end(cached.body);
    if (delayWebpMs && cached.ext === '.webp') setTimeout(respond, delayWebpMs);
    else respond();
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { server, url: `http://127.0.0.1:${server.address().port}${base}` };
}

/** Polls Chrome/Electron's DevToolsActivePort file and returns either the browser or page WebSocket URL. */
export async function waitForDevTools(home, { timeoutMs = 30000, pageTarget = false, initialDelayMs = 0 } = {}) {
  const portFile = path.join(home, 'DevToolsActivePort');
  const deadline = Date.now() + timeoutMs;
  if (initialDelayMs) {
    while (!fs.existsSync(portFile) && Date.now() < deadline) await wait(100);
    await wait(initialDelayMs);
  }
  while (true) {
    if (Date.now() > deadline) throw new Error('Chrome did not open its debugging port');
    const [port, address] = fs.existsSync(portFile) ? fs.readFileSync(portFile, 'utf8').trim().split('\n') : [];
    if (port && address) {
      if (!pageTarget) return `ws://127.0.0.1:${port}${address}`;
      const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((p) => p.type === 'page');
      if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
    }
    await wait(40);
  }
}

/** Connects to a CDP WebSocket endpoint with per-command timeouts, one-shot event listeners, and persistent handlers. */
export async function connectCDP(wsUrl, { timeoutMs = 30000 } = {}) {
  const socket = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  const waiting = new Map();
  const onceListeners = new Map();
  const persistentListeners = new Map();
  let nextId = 0;

  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (!msg.id) {
      if (msg.method) {
        persistentListeners.get(msg.method)?.(msg.params);
        const key = `${msg.sessionId ?? ''}:${msg.method}`;
        const list = onceListeners.get(key);
        if (list) {
          onceListeners.delete(key);
          for (const fn of list) fn(msg.params);
        }
      }
      return;
    }
    const entry = waiting.get(msg.id);
    if (!entry) return;
    clearTimeout(entry.timer);
    waiting.delete(msg.id);
    if (msg.error) entry.fail(new Error(msg.error.message));
    else entry.done(msg.result);
  };

  socket.onclose = () => {
    for (const { timer, fail } of waiting.values()) {
      clearTimeout(timer);
      fail(new Error('Chrome disconnected'));
    }
    waiting.clear();
  };

  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    if (socket.readyState !== WebSocket.OPEN) return fail(new Error('Chrome disconnected'));
    const id = ++nextId;
    const timer = timeoutMs ? setTimeout(() => {
      waiting.delete(id);
      fail(new Error(`Chrome timed out on ${method}`));
    }, timeoutMs) : null;
    waiting.set(id, { done, fail, timer });
    socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  send.once = (method, sessionId, waitMs = 15000) => new Promise((resolve) => {
    const key = `${sessionId ?? ''}:${method}`;
    let settled = false;
    const finish = (val) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(val);
      }
    };
    const timer = setTimeout(() => finish(null), waitMs);
    const list = onceListeners.get(key) ?? [];
    list.push(finish);
    onceListeners.set(key, list);
  });

  send.on = (method, handler) => persistentListeners.set(method, handler);
  return send;
}

const activeBrowsers = new Set();
let signalsBound = false;

function bindCleanup() {
  if (signalsBound) return;
  signalsBound = true;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      for (const { browser, home, keepHome } of activeBrowsers) {
        try { browser.kill('SIGKILL'); } catch {}
        if (!keepHome) try { fs.rmSync(home, { recursive: true, force: true }); } catch {}
      }
      process.exit(128 + os.constants.signals[signal]);
    });
  }
}

/** Spawns headless Chrome with a clean profile directory and connects CDP. */
export async function launchChrome({ chrome = requireChrome(), prefix = 'curiosa-chrome-', args = [], timeoutMs = 30000, pageTarget = false } = {}) {
  bindCleanup();
  const home = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const browser = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--no-default-browser-check',
    '--mute-audio', '--hide-scrollbars', '--disable-extensions', '--disable-sync', '--disable-default-apps',
    '--disable-background-networking', '--disable-component-update',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    ...args,
    ...(process.env.CI ? ['--no-sandbox'] : []),
    'about:blank',
  ], { stdio: 'ignore' });
  const entry = { browser, home, keepHome: false };
  activeBrowsers.add(entry);
  const exited = new Promise((r) => browser.once('exit', r));
  const close = async () => {
    activeBrowsers.delete(entry);
    if (!browser.killed) browser.kill();
    const stuck = setTimeout(() => browser.kill('SIGKILL'), 5000);
    await exited;
    clearTimeout(stuck);
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  try {
    const wsUrl = await waitForDevTools(home, { timeoutMs, pageTarget });
    const browse = await connectCDP(wsUrl, { timeoutMs });
    return { browse, close };
  } catch (error) {
    await close();
    throw error;
  }
}
