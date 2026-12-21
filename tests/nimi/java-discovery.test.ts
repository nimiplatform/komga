// @vitest-environment node
import { readFileSync, type Dirent } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  collectStandardJavaCandidates,
  KomgaBackend,
  KomgaJavaRuntimeError,
  parseJavaMajorVersion,
  resolveJavaBinaryPath,
} from '../../src-electron/backend.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

interface BuildKomgaBackendModule {
  readonly collectStandardJdkCandidates: (options?: {
    readonly explicitPath?: string;
    readonly platform?: NodeJS.Platform;
    readonly env?: NodeJS.ProcessEnv;
    readonly existsSyncImpl?: typeof import('node:fs').existsSync;
    readonly readdirSyncImpl?: typeof import('node:fs').readdirSync;
  }) => string[];
  readonly parseJavaMajorVersion: (versionOutput: string) => number | null;
  readonly resolveJdk21: (options?: {
    readonly explicitPath?: string;
    readonly platform?: NodeJS.Platform;
    readonly env?: NodeJS.ProcessEnv;
    readonly existsSyncImpl?: typeof import('node:fs').existsSync;
    readonly readdirSyncImpl?: typeof import('node:fs').readdirSync;
    readonly probeVersionImpl?: (javaBin: string) => number | null;
  }) => { readonly javaHome: string; readonly javaBin: string; readonly majorVersion: number };
}

const buildBackendModule = (await import(
  pathToFileURL(path.join(REPO_ROOT, 'scripts', 'build-komga-backend.mjs')).href
)) as BuildKomgaBackendModule;
const {
  collectStandardJdkCandidates,
  parseJavaMajorVersion: parseBuildJavaMajorVersion,
  resolveJdk21,
} = buildBackendModule;

function makeDirEntry(name: string): Dirent<string> {
  return {
    name,
    isDirectory: () => true,
    isFile: () => false,
    isBlockDevice: () => false,
    isCharacterDevice: () => false,
    isFIFO: () => false,
    isSocket: () => false,
    isSymbolicLink: () => false,
    parentPath: '',
  };
}

describe('Komga Java 21+ discovery and missing-Java guidance', () => {
  it('contains zero dev-machine-specific JDK paths or examples in source, docs, and discovery candidates', () => {
    const inspectedFiles = [
      'src-electron/backend.ts',
      'scripts/build-komga-backend.mjs',
      'NIMI_APP.md',
      'NIMI_APP.zh.md',
    ];
    for (const rel of inspectedFiles) {
      const content = readFileSync(path.join(REPO_ROOT, rel), 'utf8');
      expect(content).not.toMatch(/D:\\+tools/iu);
      expect(content).not.toMatch(/jdk-21\.0\.12\.1\+1/iu);
      expect(content).not.toContain('.jdks');
    }

    const fakeReaddir = ((dir: string) => {
      if (dir === 'C:\\Program Files\\Eclipse Adoptium') {
        return [makeDirEntry('jdk-21.0.5.11-hotspot')];
      }
      if (dir === '/Library/Java/JavaVirtualMachines') {
        return [makeDirEntry('temurin-21.jdk')];
      }
      if (dir === '/usr/lib/jvm') {
        return [makeDirEntry('java-21-openjdk-amd64')];
      }
      return [];
    }) as unknown as typeof import('node:fs').readdirSync;

    const fakeExists = ((p: string) =>
      p === 'C:\\Program Files\\Eclipse Adoptium'
      || p === '/Library/Java/JavaVirtualMachines'
      || p === '/usr/lib/jvm') as unknown as typeof import('node:fs').existsSync;

    const homeDir = os.homedir().toLowerCase();
    for (const platform of ['win32', 'darwin', 'linux'] as const) {
      const runtimeCandidates = collectStandardJavaCandidates({
        platform,
        env: {},
        existsSyncImpl: fakeExists,
        readdirSyncImpl: fakeReaddir,
      });
      const buildCandidates = collectStandardJdkCandidates({
        platform,
        env: {},
        existsSyncImpl: fakeExists,
        readdirSyncImpl: fakeReaddir,
      });
      for (const candidate of [...runtimeCandidates, ...buildCandidates]) {
        expect(candidate).not.toMatch(/D:\\tools/iu);
        expect(candidate).not.toMatch(/jdk-21\.0\.12\.1\+1/iu);
        expect(candidate.toLowerCase()).not.toContain('.jdks');
        expect(candidate.toLowerCase()).not.toContain('appdata\\local\\programs');
        if (homeDir.length > 3) {
          expect(candidate.toLowerCase()).not.toContain(homeDir);
        }
      }
    }
  });

  it('parses java -version major versions across legacy and modern OpenJDK formats', () => {
    for (const parse of [parseJavaMajorVersion, parseBuildJavaMajorVersion]) {
      expect(parse('java version "1.8.0_402"\nJava(TM) SE Runtime Environment')).toBe(8);
      expect(parse('openjdk version "11.0.22" 2024-01-16')).toBe(11);
      expect(parse('openjdk version "17.0.11" 2024-04-16')).toBe(17);
      expect(parse('openjdk version "21" 2023-09-19')).toBe(21);
      expect(parse('openjdk version "21.0.12.1" 2026-08-18 LTS')).toBe(21);
      expect(parse('openjdk version "25-ea" 2025-09-16')).toBe(25);
      expect(parse('openjdk 21.0.4 2024-07-16')).toBe(21);
      expect(parse('The operation couldn’t be completed. Unable to locate a Java Runtime.')).toBeNull();
      expect(parse('')).toBeNull();
    }
  });

  it('resolves Java 21+ from KOMGA_JAVA_BIN, JAVA_HOME, PATH, and standard OS locations while skipping older Java', () => {
    // 1. Explicit KOMGA_JAVA_BIN wins when Java 21+
    const fromEnvBin = resolveJavaBinaryPath({
      platform: 'win32',
      env: {
        KOMGA_JAVA_BIN: 'C:\\CustomJava\\bin\\java.exe',
        JAVA_HOME: 'C:\\Program Files\\Java\\jdk-21',
      },
      existsSyncImpl: ((p: string) => p === 'C:\\CustomJava\\bin\\java.exe') as unknown as typeof import('node:fs').existsSync,
      probeVersionImpl: () => 21,
    });
    expect(fromEnvBin).toBe('C:\\CustomJava\\bin\\java.exe');

    // 2. Skips Java 17 in JAVA_HOME and selects Java 21 from PATH
    const java17Bin = 'C:\\Program Files\\Java\\jdk-17\\bin\\java.exe';
    const java21InPath = 'C:\\Program Files\\Eclipse Adoptium\\jdk-21\\bin\\java.exe';
    const fromPath = resolveJavaBinaryPath({
      platform: 'win32',
      env: {
        JAVA_HOME: 'C:\\Program Files\\Java\\jdk-17',
        PATH: 'C:\\Windows\\System32;C:\\Program Files\\Eclipse Adoptium\\jdk-21\\bin',
      },
      existsSyncImpl: ((p: string) => p === java17Bin || p === java21InPath) as unknown as typeof import('node:fs').existsSync,
      probeVersionImpl: (p) => (p === java17Bin ? 17 : p === java21InPath ? 21 : null),
    });
    expect(fromPath).toBe(java21InPath);

    // 3. Discovers standard macOS Homebrew OpenJDK 21 when JAVA_HOME and PATH are empty
    const macBrewJava = '/opt/homebrew/opt/openjdk@21/bin/java';
    const fromMacStandard = resolveJavaBinaryPath({
      platform: 'darwin',
      env: {},
      existsSyncImpl: ((p: string) => p === macBrewJava) as unknown as typeof import('node:fs').existsSync,
      probeVersionImpl: (p) => (p === macBrewJava ? 21 : null),
    });
    expect(fromMacStandard).toBe(macBrewJava);

    // 4. Build script resolveJdk21 prefers JDK (with javac) over JRE on standard JAVA_HOME/PATH
    const jreBin = '/usr/lib/jvm/jre-21/bin/java';
    const jdkBin = '/usr/lib/jvm/jdk-21/bin/java';
    const jdkJavac = '/usr/lib/jvm/jdk-21/bin/javac';
    const buildResolved = resolveJdk21({
      platform: 'linux',
      env: {
        JAVA_HOME: '/usr/lib/jvm/jre-21',
        PATH: '/usr/lib/jvm/jdk-21/bin:/usr/bin',
      },
      existsSyncImpl: ((p: string) => p === jreBin || p === jdkBin || p === jdkJavac) as unknown as typeof import('node:fs').existsSync,
      probeVersionImpl: () => 21,
    });
    expect(buildResolved).toEqual({
      javaHome: '/usr/lib/jvm/jdk-21',
      javaBin: jdkBin,
      majorVersion: 21,
    });
  });

  it('produces clear actionable user errors without dev-machine paths when Java 21+ is missing or too old', () => {
    // Missing Java entirely
    let missingRuntimeError: unknown;
    try {
      resolveJavaBinaryPath({
        platform: 'win32',
        env: {},
        existsSyncImpl: (() => false) as unknown as typeof import('node:fs').existsSync,
        probeVersionImpl: () => null,
      });
    } catch (error) {
      missingRuntimeError = error;
    }
    expect(missingRuntimeError).toBeInstanceOf(KomgaJavaRuntimeError);
    const missingErr = missingRuntimeError as KomgaJavaRuntimeError;
    expect(missingErr.code).toBe('JAVA_21_REQUIRED');
    expect(missingErr.detectedMajorVersion).toBeNull();
    expect(missingErr.message).toContain('Java 21');
    expect(missingErr.message).toContain('https://adoptium.net/');
    expect(missingErr.message).toContain('JAVA_HOME');
    expect(missingErr.message).toContain('PATH');
    expect(missingErr.message).toContain('KOMGA_JAVA_BIN');
    expect(missingErr.message).toMatch(/reopen Komga/iu);
    expect(missingErr.message).not.toMatch(/D:\\tools|jdk-21\.0\.12\.1\+1/iu);

    // Only Java 17 installed
    let oldRuntimeError: unknown;
    try {
      resolveJavaBinaryPath({
        platform: 'win32',
        env: { JAVA_HOME: 'C:\\Program Files\\Java\\jdk-17' },
        existsSyncImpl: ((p: string) => p === 'C:\\Program Files\\Java\\jdk-17\\bin\\java.exe') as unknown as typeof import('node:fs').existsSync,
        probeVersionImpl: () => 17,
      });
    } catch (error) {
      oldRuntimeError = error;
    }
    expect(oldRuntimeError).toBeInstanceOf(KomgaJavaRuntimeError);
    const oldErr = oldRuntimeError as KomgaJavaRuntimeError;
    expect(oldErr.code).toBe('JAVA_21_REQUIRED');
    expect(oldErr.detectedMajorVersion).toBe(17);
    expect(oldErr.message).toContain('found Java 17');
    expect(oldErr.message).not.toMatch(/D:\\tools|jdk-21\.0\.12\.1\+1/iu);

    // Build script missing JDK 21 error
    let buildError: unknown;
    try {
      resolveJdk21({
        platform: 'win32',
        env: {},
        existsSyncImpl: (() => false) as unknown as typeof import('node:fs').existsSync,
        probeVersionImpl: () => null,
      });
    } catch (error) {
      buildError = error;
    }
    expect(buildError).toBeInstanceOf(Error);
    const buildMsg = (buildError as Error).message;
    expect(buildMsg).toContain('Java 21');
    expect(buildMsg).toContain('https://adoptium.net/');
    expect(buildMsg).toContain('JAVA_HOME');
    expect(buildMsg).not.toMatch(/D:\\tools|jdk-21\.0\.12\.1\+1/iu);
  });

  it('rejects KomgaBackend.waitForReady() cleanly without hanging when no Java 21 runtime is available in env', async () => {
    const savedEnv = {
      JAVA_HOME: process.env.JAVA_HOME,
      KOMGA_JAVA_BIN: process.env.KOMGA_JAVA_BIN,
      PATH: process.env.PATH ?? process.env.Path,
      ProgramFiles: process.env.ProgramFiles,
    };

    const backend = (() => {
      delete process.env.JAVA_HOME;
      delete process.env.KOMGA_JAVA_BIN;
      process.env.PATH = '';
      process.env.ProgramFiles = path.join(os.tmpdir(), 'nimi-komga-no-java-pf');
      try {
        return new KomgaBackend({
          appRoot: REPO_ROOT,
          userDataDir: path.join(os.tmpdir(), 'nimi-komga-missing-java-test'),
          startupTimeoutMs: 5_000,
        });
      } finally {
        if (savedEnv.JAVA_HOME !== undefined) process.env.JAVA_HOME = savedEnv.JAVA_HOME;
        if (savedEnv.KOMGA_JAVA_BIN !== undefined) process.env.KOMGA_JAVA_BIN = savedEnv.KOMGA_JAVA_BIN;
        if (savedEnv.PATH !== undefined) process.env.PATH = savedEnv.PATH;
        if (savedEnv.ProgramFiles !== undefined) process.env.ProgramFiles = savedEnv.ProgramFiles;
        else delete process.env.ProgramFiles;
      }
    })();

    let caught: unknown;
    try {
      await backend.waitForReady();
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(KomgaJavaRuntimeError);
    expect((caught as KomgaJavaRuntimeError).code).toBe('JAVA_21_REQUIRED');
    expect((caught as KomgaJavaRuntimeError).message).not.toMatch(/D:\\tools|jdk-21\.0\.12\.1\+1/iu);
    await expect(backend.stop()).resolves.toBeUndefined();
  });
});
