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

function javaExeName() {
  return process.platform === 'win32' ? 'java.exe' : 'java';
}

function findJdkHomeCandidates() {
  const candidates = [];
  if (process.env.JAVA_HOME?.trim()) {
    candidates.push(process.env.JAVA_HOME.trim());
  }
  if (process.platform === 'win32') {
    candidates.push('D:\\tools\\jdk-21.0.12.1+1');
    const roots = [
      'D:\\tools',
      'C:\\Program Files\\Eclipse Adoptium',
      'C:\\Program Files\\Java',
      'C:\\Program Files\\Microsoft',
      path.join(os.homedir(), '.jdks'),
    ];
    for (const root of roots) {
      if (!existsSync(root)) continue;
      try {
        const dirs = readdirSync(root, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && /jdk[-_ ]?21|temurin[-_ ]?21|corretto[-_ ]?21/iu.test(entry.name))
          .map((entry) => path.join(root, entry.name))
          .sort((a, b) => b.localeCompare(a));
        candidates.push(...dirs);
      } catch {
        // Ignore unreadable system directories.
      }
    }
  } else if (process.platform === 'darwin') {
    const jvmRoot = '/Library/Java/JavaVirtualMachines';
    if (existsSync(jvmRoot)) {
      try {
        const dirs = readdirSync(jvmRoot, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => path.join(jvmRoot, entry.name, 'Contents', 'Home'))
          .sort((a, b) => b.localeCompare(a));
        candidates.push(...dirs);
      } catch {
        // Ignore unreadable JVM root.
      }
    }
  } else {
    candidates.push('/usr/lib/jvm/java-21-openjdk-amd64', '/usr/lib/jvm/java-21-openjdk', '/usr/lib/jvm/temurin-21-jdk');
  }
  return candidates;
}

function resolveJdk21() {
  const exe = javaExeName();
  for (const home of findJdkHomeCandidates()) {
    const javaBin = path.join(home, 'bin', exe);
    if (existsSync(javaBin)) {
      return { javaHome: home, javaBin };
    }
  }

  const pathEnv = process.env.PATH || process.env.Path || '';
  for (const dir of pathEnv.split(path.delimiter)) {
    const trimmed = dir.trim();
    if (!trimmed) continue;
    const candidate = path.join(trimmed, exe);
    if (existsSync(candidate)) {
      const parentDir = path.dirname(trimmed);
      return { javaHome: parentDir, javaBin: candidate };
    }
  }

  throw new Error(
    'Unable to locate Java 21 (JDK 21). Set JAVA_HOME or install JDK 21 (e.g. D:\\tools\\jdk-21.0.12.1+1) to build Komga.',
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

const { javaHome, javaBin } = resolveJdk21();
const komgaVersion = await resolveKomgaVersion();
process.stdout.write(`[komga-build] Using JDK: ${javaHome} (${javaBin}) for Komga ${komgaVersion}\n`);

buildWebuiIfNeeded();

const existingBootJar = findBuiltBootJar(komgaVersion);
if (!forceRebuild && existingBootJar && existsSync(outputJarPath) && statSync(outputJarPath).size > 10 * 1024 * 1024) {
  const builtMtime = statSync(existingBootJar).mtimeMs;
  const stagedMtime = statSync(outputJarPath).mtimeMs;
  if (stagedMtime >= builtMtime) {
    process.stdout.write(`[komga-build] Reusing staged Komga Boot JAR: ${outputJarPath}\n`);
    process.exit(0);
  }
}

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
