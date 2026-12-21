import path from 'node:path';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { app, BrowserWindow, ipcMain, Menu, net, protocol, session, shell, webContents } from 'electron';
import { configureNimiElectronAppHostProfile } from '@nimiplatform/kit/shell/electron/host-profile';
import { isNimiKomgaApiPath, KomgaBackend, KomgaJavaRuntimeError } from './backend.js';
import { KomgaLibraryCompanion } from './library-companion.js';

declare const __NIMI_ELECTRON_PRODUCTION__: boolean;

// Bind user data, session data, and temp to the Nimi-assigned Host profile before
// any session, window, or embedded Komga Spring Boot server initializes.
try {
  configureNimiElectronAppHostProfile(app);
} catch (error) {
  process.stderr.write(`[nimi-app-host-profile] ${error instanceof Error ? error.message : String(error)}\n`);
  app.exit(78);
  throw error;
}

const {
  createNimiElectronAppChromeHost,
  isAllowedElectronRendererUrl,
  NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION,
  registerNimiElectronAppBridge,
} = await import('@nimiplatform/kit/shell/electron/main');

const APP_ID = 'io.github.nimiplatform.komga';
const NATIVE_BUNDLE_IDENTIFIER = 'ai.nimi.apps.io.github.nimiplatform.komga';
const IS_PRODUCTION_BUNDLE = typeof __NIMI_ELECTRON_PRODUCTION__ !== 'undefined'
  && __NIMI_ELECTRON_PRODUCTION__;
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(currentDir, '..');
const appIconPath = path.join(
  currentDir,
  process.platform === 'win32'
    ? 'app-icon.ico'
    : process.platform === 'darwin'
      ? 'app-icon-macos.png'
      : 'app-icon.png',
);
if (IS_PRODUCTION_BUNDLE && !existsSync(appIconPath)) {
  throw new Error('Packaged App icon is missing.');
}
const windowIcon = existsSync(appIconPath) ? appIconPath : undefined;
const preloadPath = path.join(currentDir, 'preload.cjs');
const productionRendererUrl = 'https://komga.invalid/';
const developmentRendererUrl = readDevelopmentRendererUrl();
const rendererUrl = developmentRendererUrl || productionRendererUrl;
const allowedRendererUrls = [rendererUrl];

const KOMGA_COOKIE_STORE_URL = 'http://127.0.0.1/';

let resettingRenderer = false;
let quitting = false;
let shutdownCompleted = false;
let backend: KomgaBackend | undefined;
let libraryCompanion: KomgaLibraryCompanion | undefined;
const allowedWindowWebContentsIds = new Set<number>();
const komgaSessionCookies = new Map<string, string>();

app.setName('Komga');
if (process.platform === 'win32') {
  app.setAppUserModelId(IS_PRODUCTION_BUNDLE ? NATIVE_BUNDLE_IDENTIFIER : `ai.nimi.dev.apps.${APP_ID}`);
}

const chromeHost = createNimiElectronAppChromeHost({
  metadata: { name: 'Komga', version: '1.30.3' },
  allowedRendererUrls,
  app,
  titleBarStyle: 'native',
  menu: {
    buildFromTemplate: (template) => Menu.buildFromTemplate(template as Electron.MenuItemConstructorOptions[]),
    setApplicationMenu: (menu) => Menu.setApplicationMenu(menu as Electron.Menu | null),
  },
});

protocol.registerSchemesAsPrivileged([
  NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION,
]);

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function safeParseUrl(rawUrl: string): URL | null {
  try {
    return new URL(rawUrl);
  } catch {
    return null;
  }
}

function jsonApiResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "sandbox; default-src 'none'",
      'x-content-type-options': 'nosniff',
    },
  });
}

function getHeaderCaseInsensitive(headers: Record<string, string>, targetName: string): { key: string; value: string } | null {
  const lower = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) {
      return { key, value };
    }
  }
  return null;
}

function setHeaderCaseInsensitive(headers: Record<string, string>, name: string, value: string): void {
  const existing = getHeaderCaseInsensitive(headers, name);
  if (existing && existing.key !== name) {
    delete headers[existing.key];
  }
  headers[name] = value;
}

function mergeCookieHeader(existingCookie: string | undefined, stored: ReadonlyMap<string, string>): string {
  const pairs = new Map<string, string>();
  if (existingCookie) {
    for (const part of existingCookie.split(';')) {
      const idx = part.indexOf('=');
      if (idx > 0) {
        const name = part.slice(0, idx).trim();
        const value = part.slice(idx + 1).trim();
        if (name) {
          pairs.set(name, value);
        }
      }
    }
  }
  for (const [name, value] of stored.entries()) {
    pairs.set(name, value);
  }
  return Array.from(pairs.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

function ingestKomgaSetCookies(rawSetCookies: readonly string[]): void {
  for (const raw of rawSetCookies) {
    const parts = raw.split(';').map((p) => p.trim()).filter(Boolean);
    const first = parts.shift();
    if (!first) continue;
    const eq = first.indexOf('=');
    if (eq <= 0) continue;
    const name = first.slice(0, eq).trim();
    const value = first.slice(eq + 1).trim();
    if (!name) continue;

    let cookiePath = '/';
    let httpOnly = false;
    let expirationDate: number | undefined;
    let remove = !value || value === 'deleted';

    for (const attr of parts) {
      const [rawKey, ...rest] = attr.split('=');
      const key = (rawKey ?? '').trim().toLowerCase();
      const val = rest.join('=').trim();
      if (key === 'path' && val) cookiePath = val;
      else if (key === 'httponly') httpOnly = true;
      else if (key === 'max-age') {
        const secs = Number.parseInt(val, 10);
        if (Number.isFinite(secs)) {
          if (secs <= 0) remove = true;
          else expirationDate = Math.floor(Date.now() / 1000) + secs;
        }
      } else if (key === 'expires') {
        const ms = Date.parse(val);
        if (Number.isFinite(ms)) {
          if (ms <= Date.now()) remove = true;
          else expirationDate = Math.floor(ms / 1000);
        }
      }
    }

    if (remove) {
      komgaSessionCookies.delete(name);
      void session.defaultSession.cookies.remove(KOMGA_COOKIE_STORE_URL, name).catch(() => {});
    } else {
      komgaSessionCookies.set(name, value);
      void session.defaultSession.cookies.set({
        url: KOMGA_COOKIE_STORE_URL,
        name,
        value,
        path: cookiePath,
        httpOnly,
        secure: false,
        sameSite: 'lax',
        ...(expirationDate !== undefined ? { expirationDate } : {}),
      }).catch(() => {});
    }
  }
}

async function handleNimiKomgaApi(pathname: string, request: Request): Promise<Response> {
  if (!backend) {
    return jsonApiResponse({ ok: false, error: 'Embedded Komga Spring Boot server is not running.' }, 503);
  }

  try {
    if (pathname === '/api/nimi-komga/runtime-info' && request.method === 'GET') {
      const info = await backend.waitForReady();
      const claim = await backend.getClaimStatus(request.signal).catch(() => ({
        isClaimed: info.isClaimed,
      }));
      return jsonApiResponse({
        ok: true,
        appUrl: info.appUrl,
        origin: info.origin,
        port: info.port,
        dataDir: info.dataDir,
        isClaimed: claim.isClaimed,
      });
    }

    if (pathname === '/api/nimi-komga/library-snapshot' && request.method === 'GET') {
      const info = await backend.waitForReady();
      const claim = await backend.getClaimStatus(request.signal).catch(() => ({
        isClaimed: info.isClaimed,
      }));
      const store = backend.getLibraryStore();
      const libraries = store.listLibraries();
      const series = store.listSeries({ limit: 150, includeBooks: true });
      const progress = store.getProgress({ includeCompleted: true, limit: 150 });
      const collections = store.listCollections();
      const readLists = store.listReadLists();
      return jsonApiResponse({
        ok: true,
        claimed: claim.isClaimed,
        dataDir: info.dataDir,
        libraries,
        series,
        progress,
        collections,
        readLists,
      });
    }

    if (pathname === '/api/nimi-komga/open-data-dir' && request.method === 'POST') {
      await shell.openPath(backend.getDataDir());
      return jsonApiResponse({ ok: true, dataDir: backend.getDataDir() });
    }

    return jsonApiResponse({ ok: false, error: 'Unknown Komga host API endpoint.' }, 404);
  } catch (error) {
    const errorCode = error instanceof KomgaJavaRuntimeError ? error.code : undefined;
    const isFatalBootError = error instanceof KomgaJavaRuntimeError || pathname === '/api/nimi-komga/runtime-info';
    return jsonApiResponse(
      {
        ok: false,
        error: error instanceof Error ? error.message : 'Komga host API request failed.',
        ...(errorCode ? { errorCode } : {}),
        ...(isFatalBootError ? { fatal: true } : {}),
      },
      isFatalBootError ? 503 : 400,
    );
  }
}

void app.whenReady().then(async () => {
  if (process.platform === 'darwin' && !IS_PRODUCTION_BUNDLE && windowIcon) {
    app.dock?.setIcon(windowIcon);
  }

  // Restore any persisted Komga session/remember-me cookies from Electron session storage.
  try {
    const persisted = await session.defaultSession.cookies.get({ url: KOMGA_COOKIE_STORE_URL });
    for (const cookie of persisted) {
      if (cookie.name && cookie.value) {
        komgaSessionCookies.set(cookie.name, cookie.value);
      }
    }
  } catch {
    // Proceed with empty cookie jar if session store is unavailable.
  }

  const renderer = new URL(rendererUrl);
  backend = new KomgaBackend({
    appRoot,
    userDataDir: app.getPath('userData'),
    packaged: IS_PRODUCTION_BUNDLE,
  });
  void backend.waitForReady().then(
    (info) => {
      process.stdout.write(
        `[komga-backend] Ready on ${info.origin} (pid=${info.pid}, data=${info.dataDir}, claimed=${String(info.isClaimed)})\n`,
      );
    },
    (error: unknown) => {
      process.stderr.write(`[komga-backend] ${error instanceof Error ? error.message : String(error)}\n`);
    },
  );

  // Persist Komga session cookies across Electron's https://komga.invalid/ -> http://127.0.0.1:<port>/
  // iframe boundary (where Chromium treats SameSite=Lax loopback cookies as third-party) and ensure
  // SSE (/sse/v1/events) and REST calls always carry the active KOMGA-SESSION / komga-remember-me cookies.
  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['http://127.0.0.1:*/*'] },
    (details, callback) => {
      const komgaHost = backend?.getHost();
      const parsed = safeParseUrl(details.url);
      if (
        !komgaHost
        || !parsed
        || parsed.host !== komgaHost
        || typeof details.webContentsId !== 'number'
        || !allowedWindowWebContentsIds.has(details.webContentsId)
        || komgaSessionCookies.size === 0
      ) {
        callback({ requestHeaders: details.requestHeaders });
        return;
      }

      const headers: Record<string, string> = { ...details.requestHeaders };
      const existingCookie = getHeaderCaseInsensitive(headers, 'cookie')?.value;
      const merged = mergeCookieHeader(existingCookie, komgaSessionCookies);
      if (merged) {
        setHeaderCaseInsensitive(headers, 'Cookie', merged);
      }
      callback({ requestHeaders: headers });
    },
  );

  session.defaultSession.webRequest.onHeadersReceived(
    { urls: ['http://127.0.0.1:*/*'] },
    (details, callback) => {
      const komgaHost = backend?.getHost();
      const parsed = safeParseUrl(details.url);
      if (
        !komgaHost
        || !parsed
        || parsed.host !== komgaHost
        || typeof details.webContentsId !== 'number'
        || !allowedWindowWebContentsIds.has(details.webContentsId)
      ) {
        callback({ responseHeaders: details.responseHeaders });
        return;
      }

      const responseHeaders: Record<string, string[]> = { ...(details.responseHeaders ?? {}) };
      for (const [key, values] of Object.entries(responseHeaders)) {
        const lower = key.toLowerCase();
        if (lower === 'set-cookie' && Array.isArray(values)) {
          ingestKomgaSetCookies(values);
        }
        // Allow our controlled BrowserWindow shell to frame the local loopback Komga WebUI cleanly.
        if (lower === 'x-frame-options') {
          delete responseHeaders[key];
        }
      }

      callback({ responseHeaders });
    },
  );

  registerNimiElectronAppBridge({
    chromeHost,
    appId: APP_ID,
    allowedRendererUrls,
    assetMediaPlatform: { protocol, webRequest: session.defaultSession.webRequest, webContents },
    ipcMain,
    onSessionReady: (services) => {
      libraryCompanion?.stop();
      if (!backend) {
        return;
      }
      const nextCompanion = new KomgaLibraryCompanion(services.integration, backend);
      libraryCompanion = nextCompanion;
      void nextCompanion.serve().catch((error: unknown) => {
        process.stderr.write(
          `[komga-library-companion] ${error instanceof Error ? error.message : 'Unavailable'}\n`,
        );
      });
    },
    onSessionInvalidated: () => {
      libraryCompanion?.stop();
      libraryCompanion = undefined;
      resetAccountScopedRenderer();
    },
  });

  protocol.handle(renderer.protocol.slice(0, -1), async (request) => {
    const url = new URL(request.url);

    // In dev mode (http://), pass requests for the embedded Komga loopback server directly through.
    if (developmentRendererUrl && backend?.getHost() && url.host === backend.getHost()) {
      return net.fetch(request, { bypassCustomProtocolHandlers: true });
    }

    if (url.host !== renderer.host) {
      return new Response(null, { status: 403 });
    }

    const origin = request.headers.get('origin');
    const isCrossSite = (origin && origin !== renderer.origin)
      || request.headers.get('sec-fetch-site') === 'cross-site';

    if (isNimiKomgaApiPath(url.pathname)) {
      if (isCrossSite) {
        return new Response(null, { status: 403 });
      }
      return handleNimiKomgaApi(url.pathname, request);
    }

    if (developmentRendererUrl) {
      return net.fetch(request, { bypassCustomProtocolHandlers: true });
    }

    const baseDir = path.join(appRoot, 'dist', 'renderer');
    const requestedPath = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
    const resolvedFile = path.resolve(baseDir, `.${requestedPath}`);
    const normalizedBase = path.resolve(baseDir);
    const within = process.platform === 'win32'
      ? resolvedFile.toLowerCase().startsWith(`${normalizedBase.toLowerCase()}${path.sep}`)
      : resolvedFile.startsWith(`${normalizedBase}${path.sep}`);
    if (within && existsSync(resolvedFile) && statSync(resolvedFile).isFile()) {
      return net.fetch(pathToFileURL(resolvedFile).href);
    }
    return new Response(null, { status: 404 });
  });

  await createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !resettingRenderer && BrowserWindow.getAllWindows().length === 0) {
    app.quit();
  }
});

app.on('before-quit', (event) => {
  quitting = true;
  libraryCompanion?.stop();
  libraryCompanion = undefined;
  const activeBackend = backend;
  if (!activeBackend || shutdownCompleted) {
    return;
  }
  event.preventDefault();
  backend = undefined;
  void activeBackend.stop().finally(() => {
    shutdownCompleted = true;
    app.exit(0);
  });
});

function resetAccountScopedRenderer(): void {
  const windows = BrowserWindow.getAllWindows();
  if (quitting || windows.length === 0) {
    return;
  }
  resettingRenderer = true;
  try {
    for (const win of windows) {
      win.destroy();
    }
    void createMainWindow().catch((error: unknown) => {
      process.stderr.write(`[nimi-app-session-reset] ${error instanceof Error ? error.message : String(error)}\n`);
    });
  } finally {
    resettingRenderer = false;
  }
}

async function createMainWindow(): Promise<void> {
  const renderer = new URL(rendererUrl);
  const win = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 680,
    minHeight: 560,
    title: 'Komga',
    icon: windowIcon,
    autoHideMenuBar: true,
    backgroundColor: '#121212',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const wcId = win.webContents.id;
  allowedWindowWebContentsIds.add(wcId);
  win.on('closed', () => {
    allowedWindowWebContentsIds.delete(wcId);
  });

  chromeHost.bindWindow(win);

  win.webContents.setWindowOpenHandler(({ url }) => {
    const parsed = safeParseUrl(url);
    const backendOrigin = backend?.getOrigin();
    if (
      parsed
      && parsed.origin !== renderer.origin
      && (!backendOrigin || parsed.origin !== backendOrigin)
      && isSafeExternalUrl(url)
    ) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    const parsed = safeParseUrl(url);
    if (
      !parsed
      || !isAllowedElectronRendererUrl(url, allowedRendererUrls)
      || isNimiKomgaApiPath(parsed.pathname)
    ) {
      event.preventDefault();
      if (parsed && parsed.origin !== renderer.origin && isSafeExternalUrl(url)) {
        void shell.openExternal(url);
      }
    }
  });

  win.webContents.on('will-frame-navigate', (event) => {
    if (event.isMainFrame || event.url === 'about:blank' || event.url.startsWith('blob:')) {
      return;
    }
    const parsed = safeParseUrl(event.url);
    if (!parsed) {
      event.preventDefault();
      return;
    }
    const backendOrigin = backend?.getOrigin();
    const isEmbeddedKomga = Boolean(backendOrigin && parsed.origin === backendOrigin);
    if (!isEmbeddedKomga) {
      event.preventDefault();
      if (parsed.origin !== renderer.origin && isSafeExternalUrl(event.url)) {
        void shell.openExternal(event.url);
      }
    }
  });

  try {
    await win.loadURL(rendererUrl);
  } catch (error) {
    if (!win.isDestroyed()) {
      throw error;
    }
  }
}

function readDevelopmentRendererUrl(): string {
  const flag = '--nimi-dev-renderer-url';
  const prefix = '--nimi-dev-renderer-url=';
  const hasDevelopmentRendererArgument = process.argv.some((value) => value === flag || value.startsWith(prefix));
  if (IS_PRODUCTION_BUNDLE && hasDevelopmentRendererArgument) {
    throw new Error('The production Electron bundle rejects --nimi-dev-renderer-url.');
  }
  if (process.argv.includes(flag)) {
    throw new Error('Nimi development renderer URL is missing.');
  }
  const values = process.argv.filter((value) => value.startsWith(prefix));
  if (values.length === 0) {
    return '';
  }
  if (values.length !== 1) {
    throw new Error('Nimi development renderer URL must be singular.');
  }
  const selected = values[0];
  if (!selected) {
    throw new Error('Nimi development renderer URL is missing.');
  }
  const raw = selected.slice(prefix.length);
  const parsed = new URL(raw);
  if (
    parsed.protocol !== 'http:'
    || !['127.0.0.1', 'localhost', '[::1]', '::1'].includes(parsed.hostname.toLowerCase())
    || !parsed.port
    || parsed.username
    || parsed.password
    || (parsed.pathname !== '/' && parsed.pathname !== '')
    || parsed.search
    || parsed.hash
  ) {
    throw new Error('Nimi development renderer URL must be exact loopback.');
  }
  return parsed.origin;
}
