import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { KomgaLibraryStore } from './library-store.js';

export const NIMI_KOMGA_API_PREFIX = '/api/nimi-komga/';

export function isNimiKomgaApiPath(pathname: string): boolean {
  return pathname === '/api/nimi-komga' || pathname.startsWith(NIMI_KOMGA_API_PREFIX);
}

export interface KomgaClaimStatus {
  readonly isClaimed: boolean;
}

export interface KomgaBackendOptions {
  readonly appRoot: string;
  readonly userDataDir: string;
  readonly packaged?: boolean;
  readonly javaPath?: string;
  readonly jarPath?: string;
  readonly startupTimeoutMs?: number;
  readonly maxHeapMb?: number;
}

export interface KomgaReadyInfo {
  readonly port: number;
  readonly host: string;
  readonly origin: string;
  readonly appUrl: string;
  readonly dataDir: string;
  readonly dbPath: string;
  readonly tasksDbPath: string;
  readonly sessionsDbPath: string;
  readonly javaPath: string;
  readonly jarPath: string;
  readonly isClaimed: boolean;
  readonly pid: number;
}

function javaExecutableName(): string {
  return process.platform === 'win32' ? 'java.exe' : 'java';
}

function getElectronResourcesPath(): string | null {
  const value = (process as NodeJS.Process & { readonly resourcesPath?: unknown }).resourcesPath;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function findInPathEnv(exeName: string): string | null {
  const pathEnv = process.env.PATH || process.env.Path || '';
  for (const dir of pathEnv.split(path.delimiter)) {
    const trimmed = dir.trim();
    if (!trimmed) continue;
    const candidate = path.join(trimmed, exeName);
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function resolveJavaBinaryPath(options: {
  readonly packaged?: boolean;
  readonly explicitPath?: string;
} = {}): string {
  const exeName = javaExecutableName();

  if (options.explicitPath?.trim() && existsSync(options.explicitPath.trim())) {
    return options.explicitPath.trim();
  }

  const envExplicit = process.env.KOMGA_JAVA_BIN?.trim();
  if (envExplicit && existsSync(envExplicit)) {
    return envExplicit;
  }

  const resourcesPath = getElectronResourcesPath();
  if (options.packaged && resourcesPath) {
    const bundledJre = path.join(resourcesPath, 'komga-runtime', 'jre', 'bin', exeName);
    if (existsSync(bundledJre)) {
      return bundledJre;
    }
  }

  const envJavaHome = process.env.JAVA_HOME?.trim();
  if (envJavaHome) {
    const fromJavaHome = path.join(envJavaHome, 'bin', exeName);
    if (existsSync(fromJavaHome)) {
      return fromJavaHome;
    }
  }

  if (process.platform === 'win32') {
    const verifiedHostJdk = 'D:\\tools\\jdk-21.0.12.1+1\\bin\\java.exe';
    if (existsSync(verifiedHostJdk)) {
      return verifiedHostJdk;
    }

    const searchRoots = [
      'D:\\tools',
      'C:\\Program Files\\Eclipse Adoptium',
      'C:\\Program Files\\Java',
      'C:\\Program Files\\Microsoft',
      'C:\\Program Files\\Amazon Corretto',
      path.join(process.env.USERPROFILE || os.homedir(), '.jdks'),
      path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Programs'),
    ];
    for (const root of searchRoots) {
      if (!existsSync(root)) continue;
      try {
        const dirs = readdirSync(root, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && /jdk[-_ ]?(21|22|23|24|25)|temurin[-_ ]?21|corretto[-_ ]?21|jre[-_ ]?21/iu.test(entry.name))
          .map((entry) => path.join(root, entry.name))
          .sort((a, b) => b.localeCompare(a));
        for (const dir of dirs) {
          const candidate = path.join(dir, 'bin', exeName);
          if (existsSync(candidate)) {
            return candidate;
          }
        }
      } catch {
        // Ignore unreadable search root.
      }
    }
  } else if (process.platform === 'darwin') {
    const jvmRoot = '/Library/Java/JavaVirtualMachines';
    if (existsSync(jvmRoot)) {
      try {
        const dirs = readdirSync(jvmRoot, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => path.join(jvmRoot, entry.name, 'Contents', 'Home', 'bin', exeName))
          .sort((a, b) => b.localeCompare(a));
        for (const candidate of dirs) {
          if (existsSync(candidate)) {
            return candidate;
          }
        }
      } catch {
        // Ignore unreadable JVM directory.
      }
    }
    for (const candidate of ['/opt/homebrew/opt/openjdk@21/bin/java', '/usr/local/opt/openjdk@21/bin/java']) {
      if (existsSync(candidate)) {
        return candidate;
      }
    }
  } else {
    for (const candidate of [
      '/usr/lib/jvm/java-21-openjdk-amd64/bin/java',
      '/usr/lib/jvm/java-21-openjdk/bin/java',
      '/usr/lib/jvm/temurin-21-jdk/bin/java',
    ]) {
      if (existsSync(candidate)) {
        return candidate;
      }
    }
  }

  const fromPath = findInPathEnv(exeName);
  if (fromPath) {
    return fromPath;
  }

  throw new Error(
    'Unable to locate Java 21 runtime (java). Set JAVA_HOME or install JDK 21 (e.g. D:\\tools\\jdk-21.0.12.1+1).',
  );
}

export function resolveKomgaJarPath(
  appRoot: string,
  packaged: boolean,
  explicitJarPath?: string,
): string {
  if (explicitJarPath?.trim() && existsSync(explicitJarPath.trim())) {
    return explicitJarPath.trim();
  }

  const resourcesPath = getElectronResourcesPath();
  if (packaged && resourcesPath) {
    const packagedJar = path.join(resourcesPath, 'komga-runtime', 'komga.jar');
    if (existsSync(packagedJar)) {
      return packagedJar;
    }
  }

  const localJar = path.join(appRoot, 'dist-electron', 'bin', 'komga.jar');
  if (existsSync(localJar)) {
    return localJar;
  }

  throw new Error(
    `Compiled Komga Boot JAR not found at ${localJar}. Run "pnpm run build:backend" to compile upstream Komga.`,
  );
}

function selectEphemeralLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once('error', reject);
    server.listen({ host: '127.0.0.1', port: 0, exclusive: true }, () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : 0;
      server.close(() => {
        if (!boundPort) {
          reject(new Error('Unable to allocate an ephemeral loopback port for Komga.'));
          return;
        }
        resolve(boundPort);
      });
    });
  });
}

function buildJavaChildEnv(javaPath: string, dataDir: string, tmpDir: string): Record<string, string | undefined> {
  const baseEnv = process.env;
  const javaHome = path.dirname(path.dirname(javaPath));
  const localAppData = baseEnv.LOCALAPPDATA
    || (process.platform === 'win32' ? path.join(os.homedir(), 'AppData', 'Local') : undefined);
  const appData = baseEnv.APPDATA
    || (process.platform === 'win32' ? path.join(os.homedir(), 'AppData', 'Roaming') : undefined);
  return {
    ...baseEnv,
    JAVA_HOME: javaHome,
    HOME: dataDir,
    USERPROFILE: baseEnv.USERPROFILE || os.homedir(),
    LOCALAPPDATA: localAppData,
    APPDATA: appData,
    TEMP: tmpDir,
    TMP: tmpDir,
    TMPDIR: tmpDir,
    PATH: `${path.dirname(javaPath)}${path.delimiter}${baseEnv.PATH || baseEnv.Path || ''}`,
  };
}

function isPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

export class KomgaBackend {
  private readonly dataDir: string;
  private readonly dbPath: string;
  private readonly tasksDbPath: string;
  private readonly sessionsDbPath: string;
  private readonly luceneDir: string;
  private readonly fontsDir: string;
  private readonly logsDir: string;
  private readonly tmpDir: string;
  private readonly libraryStore: KomgaLibraryStore;
  private readonly readyPromise: Promise<KomgaReadyInfo>;

  private child: ChildProcessWithoutNullStreams | null = null;
  private readyInfo: KomgaReadyInfo | null = null;
  private stopped = false;
  private stopPromise: Promise<void> | null = null;
  private readonly recentLogs: string[] = [];

  constructor(private readonly options: KomgaBackendOptions) {
    this.dataDir = path.join(options.userDataDir, 'komga-data');
    this.dbPath = path.join(this.dataDir, 'database.sqlite');
    this.tasksDbPath = path.join(this.dataDir, 'tasks.sqlite');
    this.sessionsDbPath = path.join(this.dataDir, 'sessions.sqlite');
    this.luceneDir = path.join(this.dataDir, 'lucene');
    this.fontsDir = path.join(this.dataDir, 'fonts');
    this.logsDir = path.join(this.dataDir, 'logs');
    this.tmpDir = path.join(this.dataDir, 'tmp');
    this.libraryStore = new KomgaLibraryStore(this.dbPath);
    this.readyPromise = this.start();
  }

  getDataDir(): string {
    return this.dataDir;
  }

  getDbPath(): string {
    return this.dbPath;
  }

  getOrigin(): string | null {
    return this.readyInfo?.origin ?? null;
  }

  getHost(): string | null {
    return this.readyInfo?.host ?? null;
  }

  getChildPid(): number | null {
    return this.child?.pid ?? this.readyInfo?.pid ?? null;
  }

  getLibraryStore(): KomgaLibraryStore {
    return this.libraryStore;
  }

  waitForReady(): Promise<KomgaReadyInfo> {
    return this.readyPromise;
  }

  async getClaimStatus(signal?: AbortSignal): Promise<KomgaClaimStatus> {
    const info = await this.waitForReady();
    const response = await fetch(`${info.origin}/api/v1/claim`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) {
      throw new Error(`Komga claim status returned HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { isClaimed?: unknown };
    return { isClaimed: Boolean(payload.isClaimed) };
  }

  async getHealthStatus(signal?: AbortSignal): Promise<{ readonly status: string }> {
    const info = await this.waitForReady();
    const response = await fetch(`${info.origin}/actuator/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!response.ok) {
      throw new Error(`Komga health endpoint returned HTTP ${response.status}`);
    }
    const payload = (await response.json()) as { status?: unknown };
    return { status: typeof payload.status === 'string' ? payload.status : 'UNKNOWN' };
  }

  private pushLogLine(chunk: string): void {
    for (const line of chunk.split(/\r?\n/u)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      this.recentLogs.push(trimmed);
      if (this.recentLogs.length > 60) {
        this.recentLogs.shift();
      }
    }
  }

  private async start(): Promise<KomgaReadyInfo> {
    const javaPath = resolveJavaBinaryPath({
      packaged: this.options.packaged,
      explicitPath: this.options.javaPath,
    });
    const jarPath = resolveKomgaJarPath(
      this.options.appRoot,
      Boolean(this.options.packaged),
      this.options.jarPath,
    );

    await Promise.all([
      mkdir(this.dataDir, { recursive: true }),
      mkdir(this.luceneDir, { recursive: true }),
      mkdir(this.fontsDir, { recursive: true }),
      mkdir(this.logsDir, { recursive: true }),
      mkdir(this.tmpDir, { recursive: true }),
    ]);

    const port = await selectEphemeralLoopbackPort();
    const host = `127.0.0.1:${port}`;
    const origin = `http://${host}`;
    const maxHeapMb = Math.max(256, Math.min(2048, this.options.maxHeapMb ?? 512));

    const args = [
      `-Xmx${maxHeapMb}m`,
      '-Djava.awt.headless=true',
      `-Duser.home=${this.dataDir}`,
      `-Djava.io.tmpdir=${this.tmpDir}`,
      '-jar',
      jarPath,
      '--server.address=127.0.0.1',
      `--server.port=${port}`,
      `--komga.config-dir=${this.dataDir}`,
      `--komga.database.file=${this.dbPath}`,
      `--komga.tasks-db.file=${this.tasksDbPath}`,
      `--komga.sessions-db.file=${this.sessionsDbPath}`,
      `--komga.lucene.data-directory=${this.luceneDir}`,
      `--komga.fonts.data-directory=${this.fontsDir}`,
      `--logging.file.name=${path.join(this.logsDir, 'komga.log')}`,
      '--komga.kobo.enabled=false',
      '--komga.libraries-scan-startup=false',
    ];

    const child = spawn(javaPath, args, {
      cwd: this.dataDir,
      env: buildJavaChildEnv(javaPath, this.dataDir, this.tmpDir),
      stdio: 'pipe',
      windowsHide: true,
    });
    this.child = child;

    let earlyExitError: Error | null = null;
    child.stdout.on('data', (chunk: Buffer) => {
      this.pushLogLine(chunk.toString('utf8'));
    });
    child.stderr.on('data', (chunk: Buffer) => {
      this.pushLogLine(chunk.toString('utf8'));
    });
    child.once('error', (error) => {
      earlyExitError = error;
    });
    child.once('exit', (code, signal) => {
      if (!this.stopped && !this.readyInfo) {
        const tail = this.recentLogs.slice(-12).join('\n');
        earlyExitError = new Error(
          `Komga JVM exited before ready (code=${String(code)}, signal=${String(signal)}).${tail ? `\n${tail}` : ''}`,
        );
      }
    });

    const timeoutMs = this.options.startupTimeoutMs ?? 90_000;
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      if (this.stopped) {
        throw new Error('Komga backend stopped before becoming ready.');
      }
      if (earlyExitError) {
        throw earlyExitError;
      }

      try {
        const response = await fetch(`${origin}/api/v1/claim`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(2000),
        });
        if (response.ok) {
          const payload = (await response.json()) as { isClaimed?: unknown };
          const info: KomgaReadyInfo = {
            port,
            host,
            origin,
            appUrl: `${origin}/`,
            dataDir: this.dataDir,
            dbPath: this.dbPath,
            tasksDbPath: this.tasksDbPath,
            sessionsDbPath: this.sessionsDbPath,
            javaPath,
            jarPath,
            isClaimed: Boolean(payload.isClaimed),
            pid: child.pid ?? 0,
          };
          this.readyInfo = info;
          return info;
        }
      } catch {
        // Spring Boot still initializing.
      }

      await new Promise((resolve) => setTimeout(resolve, 250));
    }

    await this.stop();
    const tail = this.recentLogs.slice(-15).join('\n');
    throw new Error(
      `Timed out waiting ${timeoutMs}ms for Komga server on ${origin}.${tail ? `\n${tail}` : ''}`,
    );
  }

  stop(): Promise<void> {
    if (this.stopPromise) {
      return this.stopPromise;
    }
    this.stopped = true;
    this.stopPromise = this.performStop();
    return this.stopPromise;
  }

  private async performStop(): Promise<void> {
    const child = this.child;
    if (!child) {
      return;
    }
    const pid = child.pid;
    if (child.exitCode !== null || child.signalCode !== null) {
      this.child = null;
      return;
    }

    const exitPromise = new Promise<void>((resolve) => {
      child.once('exit', () => resolve());
    });

    try {
      child.kill('SIGTERM');
    } catch {
      // Ignore if process already exited.
    }

    const gracefulWinner = await Promise.race([
      exitPromise.then(() => 'exited' as const),
      new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), 4000)),
    ]);

    if (gracefulWinner === 'timeout' && pid && isPidAlive(pid)) {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
          stdio: 'ignore',
          windowsHide: true,
        });
      } else {
        try {
          child.kill('SIGKILL');
        } catch {
          // Ignore already dead process.
        }
      }
      await Promise.race([
        exitPromise,
        new Promise<void>((resolve) => setTimeout(resolve, 3000)),
      ]);
    }

    this.child = null;
  }
}
