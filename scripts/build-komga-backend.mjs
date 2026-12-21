import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webuiDir = path.join(appRoot, 'komga-webui');
const webuiDistIndex = path.join(webuiDir, 'dist', 'index.html');
const outputJarPath = path.join(appRoot, 'dist-electron', 'bin', 'komga.jar');
const forceRebuild = process.argv.includes('--force');

export const KOMGA_MIN_JAVA_MAJOR = 21;

function javaExeName(platform = process.platform) {
  return platform === 'win32' ? 'java.exe' : 'java';
}

function javacExeName(platform = process.platform) {
  return platform === 'win32' ? 'javac.exe' : 'javac';
}

export function parseJavaMajorVersion(versionOutput) {
  const quoted = versionOutput.match(/version\s+"([^"]+)"/iu)?.[1]?.trim();
  if (quoted) {
    const legacyMatch = quoted.match(/^1\.(\d+)/u);
    if (legacyMatch?.[1]) {
      const major = Number.parseInt(legacyMatch[1], 10);
      return Number.isSafeInteger(major) ? major : null;
    }
    const modernMatch = quoted.match(/^(\d+)/u);
    if (modernMatch?.[1]) {
      const major = Number.parseInt(modernMatch[1], 10);
      return Number.isSafeInteger(major) ? major : null;
    }
  }
  const unquoted = versionOutput.match(/\b(?:openjdk|java)\s+(?:1\.)?(\d+)(?:\.\d+)?/iu)?.[1];
  if (unquoted) {
    const major = Number.parseInt(unquoted, 10);
    return Number.isSafeInteger(major) ? major : null;
  }
  return null;
}

export function probeJavaMajorVersion(javaBin) {
  const result = spawnSync(javaBin, ['-version'], {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 5000,
  });
  if (result.error || result.status !== 0) {
    return null;
  }
  return parseJavaMajorVersion(`${result.stderr || ''}\n${result.stdout || ''}`);
}

export function collectStandardJdkCandidates(options = {}) {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const existsCheck = options.existsSyncImpl ?? existsSync;
  const readdirCheck = options.readdirSyncImpl ?? readdirSync;
  const pathApi = platform === 'win32' ? path.win32 : path.posix;
  const exe = javaExeName(platform);

  const candidates = [];
  const seen = new Set();
  const addJavaBin = (rawJavaBin) => {
    const trimmed = rawJavaBin?.trim();
    if (!trimmed) return;
    const key = platform === 'win32' ? trimmed.toLowerCase() : trimmed;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(trimmed);
  };

  addJavaBin(options.explicitPath);
  addJavaBin(env.KOMGA_JAVA_BIN);

  if (env.JAVA_HOME?.trim()) {
    addJavaBin(pathApi.join(env.JAVA_HOME.trim(), 'bin', exe));
  }

  const pathEnv = env.PATH || env.Path || '';
  const pathDelimiter = platform === 'win32' ? ';' : ':';
  for (const dir of pathEnv.split(pathDelimiter)) {
    const trimmed = dir.trim();
    if (!trimmed) continue;
    addJavaBin(pathApi.join(trimmed, exe));
  }

  if (platform === 'win32') {
    const programFiles = env.ProgramFiles?.trim() || 'C:\\Program Files';
    const roots = [
      pathApi.join(programFiles, 'Eclipse Adoptium'),
      pathApi.join(programFiles, 'Java'),
      pathApi.join(programFiles, 'Microsoft'),
      pathApi.join(programFiles, 'Amazon Corretto'),
      pathApi.join(programFiles, 'Zulu'),
      pathApi.join(programFiles, 'BellSoft'),
    ];
    for (const root of roots) {
      if (!existsCheck(root)) continue;
      try {
        const dirs = readdirCheck(root, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => pathApi.join(root, entry.name))
          .sort((a, b) => b.localeCompare(a));
        for (const dir of dirs) {
          addJavaBin(pathApi.join(dir, 'bin', exe));
        }
      } catch {
        // Ignore unreadable standard system Java directories.
      }
    }
  } else if (platform === 'darwin') {
    const jvmRoot = '/Library/Java/JavaVirtualMachines';
    if (existsCheck(jvmRoot)) {
      try {
        const dirs = readdirCheck(jvmRoot, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => pathApi.join(jvmRoot, entry.name, 'Contents', 'Home', 'bin', exe))
          .sort((a, b) => b.localeCompare(a));
        for (const candidate of dirs) {
          addJavaBin(candidate);
        }
      } catch {
        // Ignore unreadable JVM root.
      }
    }
    for (const candidate of [
      '/opt/homebrew/opt/openjdk@21/bin/java',
      '/opt/homebrew/opt/openjdk/bin/java',
      '/usr/local/opt/openjdk@21/bin/java',
      '/usr/local/opt/openjdk/bin/java',
    ]) {
      addJavaBin(candidate);
    }
  } else {
    for (const jvmRoot of ['/usr/lib/jvm', '/usr/lib64/jvm']) {
      if (!existsCheck(jvmRoot)) continue;
      try {
        const dirs = readdirCheck(jvmRoot, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => pathApi.join(jvmRoot, entry.name, 'bin', exe))
          .sort((a, b) => b.localeCompare(a));
        for (const candidate of dirs) {
          addJavaBin(candidate);
        }
      } catch {
        // Ignore unreadable JVM root.
      }
    }
    for (const candidate of [
      '/usr/lib/jvm/java-21-openjdk-amd64/bin/java',
      '/usr/lib/jvm/java-21-openjdk/bin/java',
      '/usr/lib/jvm/temurin-21-jdk/bin/java',
    ]) {
      addJavaBin(candidate);
    }
  }

  return candidates;
}

export function resolveJdk21(options = {}) {
  const platform = options.platform ?? process.platform;
  const pathApi = platform === 'win32' ? path.win32 : path.posix;
  const existsCheck = options.existsSyncImpl ?? existsSync;
  const probeVersion = options.probeVersionImpl ?? probeJavaMajorVersion;
  const javacName = javacExeName(platform);

  const candidates = collectStandardJdkCandidates(options);
  let fallbackJava21 = null;
  let incompatible = null;

  for (const javaBin of candidates) {
    if (!existsCheck(javaBin)) continue;
    const major = probeVersion(javaBin);
    if (major !== null && major >= KOMGA_MIN_JAVA_MAJOR) {
      const binDir = pathApi.dirname(javaBin);
      const javaHome = pathApi.dirname(binDir);
      if (existsCheck(pathApi.join(binDir, javacName))) {
        return { javaHome, javaBin, majorVersion: major };
      }
      if (!fallbackJava21) {
        fallbackJava21 = { javaHome, javaBin, majorVersion: major };
      }
    } else if (major !== null && !incompatible) {
      incompatible = { javaBin, major };
    }
  }

  if (fallbackJava21) {
    return fallbackJava21;
  }

  const foundNote = incompatible ? ` (found Java ${incompatible.major})` : '';
  throw new Error(
    `Unable to locate Java 21 or newer (JDK 21)${foundNote}. Install Eclipse Temurin / OpenJDK 21 JDK from https://adoptium.net/, set JAVA_HOME or add JDK 21 to PATH (or set KOMGA_JAVA_BIN), and re-run the build.`,
  );
}

function runCommand(command, args, options) {
  const result = spawnSync(command, args, {
    stdio: 'inherit',
    windowsHide: true,
    ...options,
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`Command failed (${result.status}): ${command} ${args.join(' ')}`);
  }
}

function buildWebuiIfNeeded() {
  if (!forceRebuild && existsSync(webuiDistIndex)) {
    process.stdout.write(`[komga-build] Reusing built komga-webui at ${path.dirname(webuiDistIndex)}\n`);
    return;
  }

  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const envBase = {
    ...process.env,
    HOME: process.env.HOME || os.homedir(),
    USERPROFILE: process.env.USERPROFILE || os.homedir(),
    npm_config_allow_git: 'all',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'url.https://github.com/.insteadOf',
    GIT_CONFIG_VALUE_0: 'ssh://git@github.com/',
  };

  if (!existsSync(path.join(webuiDir, 'node_modules', '@vue', 'cli-service'))) {
    process.stdout.write('[komga-build] Installing upstream komga-webui dependencies...\n');
    runCommand(npmCmd, ['ci', '--allow-git=all', '--no-audit', '--no-fund'], {
      cwd: webuiDir,
      env: envBase,
      shell: process.platform === 'win32',
    });
  }

  const buildNodeOptions = [process.env.NODE_OPTIONS || '', '--max-old-space-size=4096']
    .filter(Boolean)
    .join(' ');
  process.stdout.write('[komga-build] Building upstream komga-webui (Vue)...\n');
  const firstAttempt = spawnSync(npmCmd, ['run', 'build'], {
    cwd: webuiDir,
    env: { ...envBase, NODE_OPTIONS: buildNodeOptions },
    stdio: 'inherit',
    windowsHide: true,
    shell: process.platform === 'win32',
  });
  if (firstAttempt.error) {
    throw firstAttempt.error;
  }
  if (firstAttempt.status !== 0) {
    process.stdout.write('[komga-build] Retrying komga-webui build with --openssl-legacy-provider...\n');
    runCommand(npmCmd, ['run', 'build'], {
      cwd: webuiDir,
      env: { ...envBase, NODE_OPTIONS: `${buildNodeOptions} --openssl-legacy-provider` },
      shell: process.platform === 'win32',
    });
  }

  if (!existsSync(webuiDistIndex)) {
    throw new Error(`komga-webui build did not produce ${webuiDistIndex}`);
  }
}

async function resolveKomgaVersion() {
  const gradleProps = await readFile(path.join(appRoot, 'gradle.properties'), 'utf8');
  const match = gradleProps.match(/^version=(.+)$/mu);
  if (!match?.[1]) {
    throw new Error('Could not read Komga version from gradle.properties');
  }
  return match[1].trim();
}

function findBuiltBootJar(version) {
  const libsDir = path.join(appRoot, 'komga', 'build', 'libs');
  const exact = path.join(libsDir, `komga-${version}.jar`);
  if (existsSync(exact)) {
    return exact;
  }
  if (existsSync(libsDir)) {
    const candidates = readdirSync(libsDir)
      .filter((name) => name.startsWith('komga-') && name.endsWith('.jar') && !name.endsWith('-plain.jar'))
      .map((name) => path.join(libsDir, name))
      .sort((a, b) => statSync(b).size - statSync(a).size);
    if (candidates[0]) {
      return candidates[0];
    }
  }
  return null;
}

function detectWindowsSystemProxy() {
  if (process.platform !== 'win32') return null;
  const envProxy = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy;
  if (envProxy) {
    try {
      const parsed = new URL(envProxy.includes('://') ? envProxy : `http://${envProxy}`);
      if (parsed.hostname && parsed.port) {
        return { host: parsed.hostname, port: parsed.port };
      }
    } catch {
      // Ignore malformed env proxy.
    }
  }
  const regResult = spawnSync(
    'reg',
    ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings', '/v', 'ProxyEnable'],
    { encoding: 'utf8', windowsHide: true },
  );
  if (regResult.status !== 0 || !/0x1\b/iu.test(regResult.stdout || '')) {
    return null;
  }
  const serverResult = spawnSync(
    'reg',
    ['query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings', '/v', 'ProxyServer'],
    { encoding: 'utf8', windowsHide: true },
  );
  const match = (serverResult.stdout || '').match(/ProxyServer\s+REG_SZ\s+([^\r\n]+)/iu);
  const raw = match?.[1]?.trim();
  if (!raw) return null;
  const pair = raw.includes('=')
    ? raw.split(';').find((part) => part.toLowerCase().startsWith('https='))?.slice(6) || raw.split(';')[0]?.split('=')[1]
    : raw;
  if (!pair) return null;
  const [host, port] = pair.split(':');
  return host && port ? { host: host.trim(), port: port.trim() } : null;
}

async function prepareGradleMirrorInitScriptIfNeeded() {
  let needsMirror = process.env.KOMGA_USE_MAVEN_MIRROR === '1';
  if (!needsMirror) {
    try {
      const probe = await fetch(
        'https://repo.maven.apache.org/maven2/com/squareup/moshi/moshi-kotlin/1.15.2/moshi-kotlin-1.15.2.pom',
        { method: 'HEAD', signal: AbortSignal.timeout(4000) },
      );
      if (probe.status === 403 || probe.status >= 500) {
        needsMirror = true;
      }
    } catch {
      needsMirror = true;
    }
  }
  if (!needsMirror) {
    return null;
  }

  const initScriptDir = path.join(appRoot, '.nimi', 'local', 'gradle');
  await mkdir(initScriptDir, { recursive: true });
  const initScriptPath = path.join(initScriptDir, 'maven-mirror.init.gradle');
  const scriptContent = `
System.setProperty('http.nonProxyHosts', 'localhost|127.*|*.aliyun.com|*.tencent.com')

def configureMirrors = { RepositoryHandler repos, boolean includePluginMirrors ->
    repos.all { ArtifactRepository repo ->
        if (repo instanceof MavenArtifactRepository) {
            def urlStr = repo.url.toString()
            if (urlStr.startsWith('https://repo.maven.apache.org/maven2') || urlStr.startsWith('https://repo1.maven.org/maven2')) {
                repo.setUrl('https://maven.aliyun.com/repository/public')
            } else if (urlStr.startsWith('https://plugins.gradle.org/m2')) {
                repo.setUrl('https://maven.aliyun.com/repository/gradle-plugin')
            }
        }
    }
    if (includePluginMirrors) {
        repos.maven { url = 'https://maven.aliyun.com/repository/gradle-plugin' }
    }
    repos.maven { url = 'https://maven.aliyun.com/repository/public' }
    repos.maven { url = 'https://maven.aliyun.com/repository/central' }
    repos.maven { url = 'https://mirrors.cloud.tencent.com/nexus/repository/maven-public/' }
}

beforeSettings { settings ->
    configureMirrors(settings.buildscript.repositories, true)
    configureMirrors(settings.pluginManagement.repositories, true)
}

allprojects {
    buildscript {
        configureMirrors(repositories, true)
    }
    configureMirrors(repositories, false)
}
`.trim() + '\n';
  await writeFile(initScriptPath, scriptContent, 'utf8');
  process.stdout.write(`[komga-build] Maven Central returned 403/unreachable; using Gradle mirror init script: ${initScriptPath}\n`);
  return initScriptPath;
}

async function main() {
  const komgaVersion = await resolveKomgaVersion();
  const existingBootJar = findBuiltBootJar(komgaVersion);
  if (!forceRebuild && existingBootJar && statSync(existingBootJar).size > 10 * 1024 * 1024) {
    if (existsSync(outputJarPath) && statSync(outputJarPath).size > 10 * 1024 * 1024) {
      const builtMtime = statSync(existingBootJar).mtimeMs;
      const stagedMtime = statSync(outputJarPath).mtimeMs;
      if (stagedMtime >= builtMtime) {
        process.stdout.write(`[komga-build] Reusing staged Komga Boot JAR: ${outputJarPath}\n`);
        return;
      }
    }
    if (existsSync(webuiDistIndex)) {
      await mkdir(path.dirname(outputJarPath), { recursive: true });
      await copyFile(existingBootJar, outputJarPath);
      const jarSizeMb = (statSync(outputJarPath).size / (1024 * 1024)).toFixed(1);
      process.stdout.write(`[komga-build] Reusing prebuilt Komga Boot JAR (${jarSizeMb} MB): ${outputJarPath}\n`);
      return;
    }
  }

  const { javaHome, javaBin } = resolveJdk21();
  process.stdout.write(`[komga-build] Using JDK: ${javaHome} (${javaBin}) for Komga ${komgaVersion}\n`);

  buildWebuiIfNeeded();

  const gradlew = process.platform === 'win32'
    ? path.join(appRoot, 'gradlew.bat')
    : path.join(appRoot, 'gradlew');

  const currentGradleOpts = process.env.GRADLE_OPTS || '';
  const gradleOpts = currentGradleOpts.includes('useSystemProxies')
    ? currentGradleOpts
    : `${currentGradleOpts} -Djava.net.useSystemProxies=true`.trim();

  const gradleEnv = {
    ...process.env,
    JAVA_HOME: javaHome,
    PATH: `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH || process.env.Path || ''}`,
    GRADLE_OPTS: gradleOpts,
    HOME: process.env.HOME || os.homedir(),
    USERPROFILE: process.env.USERPROFILE || os.homedir(),
  };

  const mirrorInitScript = await prepareGradleMirrorInitScriptIfNeeded();
  const proxy = detectWindowsSystemProxy();
  const proxyArgs = proxy
    ? [
      `-Dhttp.proxyHost=${proxy.host}`,
      `-Dhttp.proxyPort=${proxy.port}`,
      `-Dhttps.proxyHost=${proxy.host}`,
      `-Dhttps.proxyPort=${proxy.port}`,
    ]
    : [];

  const gradleArgs = [
    ...(mirrorInitScript ? ['--init-script', mirrorInitScript] : []),
    ...proxyArgs,
    ':komga:webuiCopyIndex',
    ':komga:bootJar',
    '-x',
    'test',
    '--no-daemon',
    '-Djava.net.useSystemProxies=true',
  ];

  process.stdout.write('[komga-build] Running Gradle :komga:webuiCopyIndex :komga:bootJar -x test...\n');
  runCommand(
    gradlew,
    gradleArgs,
    {
      cwd: appRoot,
      env: gradleEnv,
      shell: process.platform === 'win32',
    },
  );

  const builtJar = findBuiltBootJar(komgaVersion);
  if (!builtJar) {
    throw new Error(`Expected Komga Spring Boot JAR in komga/build/libs/komga-${komgaVersion}.jar`);
  }

  await mkdir(path.dirname(outputJarPath), { recursive: true });
  await copyFile(builtJar, outputJarPath);
  const jarSizeMb = (statSync(outputJarPath).size / (1024 * 1024)).toFixed(1);
  process.stdout.write(`[komga-build] Staged Komga Boot JAR (${jarSizeMb} MB): ${outputJarPath}\n`);
}

const isMainModule = Boolean(
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url),
);
if (isMainModule) {
  await main();
}
