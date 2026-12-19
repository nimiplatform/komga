// @vitest-environment node
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { KomgaBackend, resolveJavaBinaryPath, resolveKomgaJarPath } from '../../src-electron/backend.js';
import {
  KOMGA_LIBRARY_INTEGRATION_ID,
  KomgaLibraryCompanion,
  type LibraryIntegrationClient,
} from '../../src-electron/library-companion.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i]!;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Builds a standards-compliant stored (uncompressed) ZIP / CBZ buffer in memory.
 */
function createZipArchive(entries: readonly { readonly name: string; readonly data: Buffer }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = Buffer.from(entry.name, 'utf8');
    const data = entry.data;
    const checksum = crc32(data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // local file header signature
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // general purpose bit flag
    localHeader.writeUInt16LE(0, 8); // compression method: store
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5421, 12); // mod date
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBytes.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra length

    localParts.push(localHeader, nameBytes, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0); // central file header signature
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0, 8); // flags
    centralHeader.writeUInt16LE(0, 10); // compression method: store
    centralHeader.writeUInt16LE(0, 12); // mod time
    centralHeader.writeUInt16LE(0x5421, 14); // mod date
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBytes.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra length
    centralHeader.writeUInt16LE(0, 32); // comment length
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header

    centralParts.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // end of central dir signature
  eocd.writeUInt16LE(0, 4); // disk number
  eocd.writeUInt16LE(0, 6); // start disk
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBytes = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([length, typeBytes, data, crcBuf]);
}

function createTinyPng(r: number, g: number, b: number): Buffer {
  const width = 16;
  const height = 16;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const scanlines = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 3);
    scanlines[rowStart] = 0; // filter type None
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      scanlines[px] = r;
      scanlines[px + 1] = g;
      scanlines[px + 2] = b;
    }
  }

  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(scanlines)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

describe('Real upstream Komga Kotlin/Spring Boot + SQLite + Vue WebUI engine', () => {
  const cleanupDirs: string[] = [];
  const activeBackends: KomgaBackend[] = [];

  afterEach(async () => {
    while (activeBackends.length > 0) {
      const b = activeBackends.pop();
      if (b) {
        await b.stop();
      }
    }
    while (cleanupDirs.length > 0) {
      const dir = cleanupDirs.pop();
      if (dir) {
        await rm(dir, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  });

  it('resolves JDK 21 and compiled upstream komga.jar cleanly', () => {
    const javaPath = resolveJavaBinaryPath();
    const jarPath = resolveKomgaJarPath(REPO_ROOT, false);
    expect(existsSync(javaPath)).toBe(true);
    expect(existsSync(jarPath)).toBe(true);
  });

  it('boots real komga.jar, serves Vue WebUI & health/claim APIs, claims admin, scans real .cbz into SQLite, persists across full JVM restart, serves integration.provide, and exits with zero orphan java.exe', async () => {
    const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'nimi-komga-e2e-'));
    cleanupDirs.push(tempRoot);
    const userDataDir = path.join(tempRoot, 'userData');
    const libraryRoot = path.join(tempRoot, 'comics');
    const seriesDir = path.join(libraryRoot, 'Starlight Express');
    await mkdir(seriesDir, { recursive: true });

    // Create two real minimal .cbz archives with valid PNG pages + ComicInfo.xml metadata
    const comicInfo1 = Buffer.from(
      `<?xml version="1.0" encoding="utf-8"?>
<ComicInfo>
  <Series>Starlight Express</Series>
  <Title>Boarding at Dusk</Title>
  <Number>1</Number>
  <Publisher>Orbital Comics</Publisher>
  <Writer>Aoi Tanaka</Writer>
  <Genre>Sci-Fi, Adventure</Genre>
  <Summary>Two apprentices discover an abandoned rail map beneath the observatory.</Summary>
</ComicInfo>`,
      'utf8',
    );
    const comicInfo2 = Buffer.from(
      `<?xml version="1.0" encoding="utf-8"?>
<ComicInfo>
  <Series>Starlight Express</Series>
  <Title>Crossing the Nebula</Title>
  <Number>2</Number>
  <Publisher>Orbital Comics</Publisher>
  <Writer>Aoi Tanaka</Writer>
  <Summary>The hidden locomotive reaches the upper viaduct.</Summary>
</ComicInfo>`,
      'utf8',
    );

    const cbz1 = createZipArchive([
      { name: '001.png', data: createTinyPng(28, 92, 210) },
      { name: '002.png', data: createTinyPng(220, 160, 40) },
      { name: 'ComicInfo.xml', data: comicInfo1 },
    ]);
    const cbz2 = createZipArchive([
      { name: '001.png', data: createTinyPng(90, 40, 175) },
      { name: '002.png', data: createTinyPng(40, 185, 130) },
      { name: 'ComicInfo.xml', data: comicInfo2 },
    ]);
    await writeFile(path.join(seriesDir, 'Starlight Express 01.cbz'), cbz1);
    await writeFile(path.join(seriesDir, 'Starlight Express 02.cbz'), cbz2);

    // 1. Spawn real java -jar komga.jar against isolated temp userData
    const backend1 = new KomgaBackend({
      appRoot: REPO_ROOT,
      userDataDir,
      startupTimeoutMs: 90_000,
    });
    activeBackends.push(backend1);
    const ready1 = await backend1.waitForReady();
    const pid1 = ready1.pid;

    expect(ready1.port).toBeGreaterThan(0);
    expect(pid1).toBeGreaterThan(0);
    expect(ready1.isClaimed).toBe(false);
    expect(existsSync(ready1.dbPath)).toBe(true);
    expect(existsSync(ready1.tasksDbPath)).toBe(true);
    expect(ready1.dataDir).toBe(path.join(userDataDir, 'komga-data'));

    // 2. Verify /actuator/health, /api/v1/claim, and real Komga Vue WebUI HTML (200 OK)
    const healthResp = await fetch(`${ready1.origin}/actuator/health`);
    expect(healthResp.status).toBe(200);
    const healthJson = (await healthResp.json()) as { status?: string };
    expect(healthJson.status).toBe('UP');

    const claimCheckResp = await fetch(`${ready1.origin}/api/v1/claim`);
    expect(claimCheckResp.status).toBe(200);
    expect(await claimCheckResp.json()).toEqual({ isClaimed: false });

    const webuiResp = await fetch(`${ready1.origin}/`);
    expect(webuiResp.status).toBe(200);
    const webuiHtml = await webuiResp.text();
    expect(webuiHtml).toContain('Komga');
    expect(webuiHtml).toMatch(/js\/app\.[a-z0-9]+\.js/iu);

    // 3. Claim initial admin account via real /api/v1/claim
    const adminEmail = 'admin@komga.local';
    const adminPassword = 'nimi-komga-test-password-2026';
    const claimResp = await fetch(`${ready1.origin}/api/v1/claim`, {
      method: 'POST',
      headers: {
        'X-Komga-Email': adminEmail,
        'X-Komga-Password': adminPassword,
      },
    });
    expect(claimResp.status).toBe(200);
    const claimedUser = (await claimResp.json()) as { email?: string; roles?: string[] };
    expect(claimedUser.email).toBe(adminEmail);
    expect(claimedUser.roles).toContain('ADMIN');

    const authHeader = `Basic ${Buffer.from(`${adminEmail}:${adminPassword}`).toString('base64')}`;

    // 4. Create a real library pointing at temp dir with our .cbz files & scan
    const createLibResp = await fetch(`${ready1.origin}/api/v1/libraries`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: 'Test Comics',
        root: libraryRoot,
        importComicInfoBook: true,
        importComicInfoSeries: true,
        scanOnStartup: false,
      }),
    });
    expect(createLibResp.status).toBe(200);
    const createdLib = (await createLibResp.json()) as { id: string; name: string };
    expect(createdLib.id).toBeTruthy();

    // Trigger explicit scan and wait for Komga to index the real .cbz series & books into database.sqlite
    await fetch(`${ready1.origin}/api/v1/libraries/${createdLib.id}/scan`, {
      method: 'POST',
      headers: { Authorization: authHeader },
    });

    let indexedSeriesId = '';
    let indexedBook1Id = '';
    const scanDeadline = Date.now() + 45_000;
    while (Date.now() < scanDeadline) {
      const seriesList = backend1.getLibraryStore().listSeries({ includeBooks: true });
      const match = seriesList.find(
        (s) => s.title.includes('Starlight Express') && s.books.length >= 2 && s.publisher === 'Orbital Comics',
      );
      const book1 = match?.books.find((b) => b.pagesCount === 2 && b.mediaStatus === 'READY');
      if (match && book1) {
        indexedSeriesId = match.id;
        indexedBook1Id = book1.id;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    expect(indexedSeriesId).toBeTruthy();
    expect(indexedBook1Id).toBeTruthy();

    // Record real reading progress on book 1 (page 1 of 2, in progress) via Komga REST API
    const progressResp = await fetch(`${ready1.origin}/api/v1/books/${indexedBook1Id}/read-progress`, {
      method: 'PATCH',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ page: 1, completed: false }),
    });
    expect(progressResp.status).toBe(204);

    // Confirm live SQLite store sees the series, books, and read progress before restart
    const preRestartSeries = backend1.getLibraryStore().listSeries({ includeBooks: true });
    expect(preRestartSeries.length).toBe(1);
    expect(preRestartSeries[0]!.publisher).toBe('Orbital Comics');
    expect(preRestartSeries[0]!.booksCount).toBe(2);

    // 5. Stop java.exe and confirm PID actually exited (zero orphan java.exe)
    await backend1.stop();
    activeBackends.pop();
    expect(isProcessAlive(pid1)).toBe(false);

    // 6. Restart a brand-new java -jar komga.jar against the SAME userData/komga-data/
    const backend2 = new KomgaBackend({
      appRoot: REPO_ROOT,
      userDataDir,
      startupTimeoutMs: 90_000,
    });
    activeBackends.push(backend2);
    const ready2 = await backend2.waitForReady();
    const pid2 = ready2.pid;

    expect(pid2).toBeGreaterThan(0);
    expect(pid2).not.toBe(pid1);
    expect(ready2.isClaimed).toBe(true);

    // Confirm claimed user, library, indexed .cbz series, and read progress persisted in database.sqlite
    const persistedLibResp = await fetch(`${ready2.origin}/api/v1/libraries`, {
      headers: { Authorization: authHeader },
    });
    expect(persistedLibResp.status).toBe(200);
    const persistedLibs = (await persistedLibResp.json()) as Array<{ id: string; name: string }>;
    expect(persistedLibs.some((l) => l.name === 'Test Comics')).toBe(true);

    // 7. Test integration.provide (io.github.nimiplatform.komga.library.v1) against live restarted engine
    const registered: Array<{ integrationId: string; operations: readonly { name: string }[] }> = [];
    const completions: Array<{ callId: string; resultJson: string; errorCode: string }> = [];
    let pollCount = 0;

    let resolveAllCompleted: (() => void) | null = null;
    const allCompleted = new Promise<void>((resolve) => {
      resolveAllCompleted = resolve;
    });

    const fakeIntegrationClient = {
      registerProvider: async (req: { integrationId: string; operations: readonly { name: string }[] }) => {
        registered.push({ integrationId: req.integrationId, operations: req.operations });
        return { targetRef: 'target-komga-1' };
      },
      pollProvider: async () => {
        pollCount += 1;
        if (pollCount === 1) {
          return {
            canceledCallIds: [],
            calls: [
              {
                callId: 'call-list-series',
                targetRef: 'target-komga-1',
                consumerRef: 'consumer-readest',
                consumerDisplayName: 'Readest',
                operation: 'library.list_series',
                inputJson: JSON.stringify({ search: 'Starlight', limit: 10 }),
                inputAssets: [],
              },
              {
                callId: 'call-get-progress',
                targetRef: 'target-komga-1',
                consumerRef: 'consumer-readest',
                consumerDisplayName: 'Readest',
                operation: 'library.get_progress',
                inputJson: JSON.stringify({ series_id: indexedSeriesId }),
                inputAssets: [],
              },
              {
                callId: 'call-invalid-input',
                targetRef: 'target-komga-1',
                consumerRef: 'consumer-readest',
                consumerDisplayName: 'Readest',
                operation: 'library.list_series',
                inputJson: JSON.stringify({ unknown_key: true }),
                inputAssets: [],
              },
              {
                callId: 'call-invalid-json',
                targetRef: 'target-komga-1',
                consumerRef: 'consumer-readest',
                consumerDisplayName: 'Readest',
                operation: 'library.get_progress',
                inputJson: '{bad json',
                inputAssets: [],
              },
            ],
          };
        }
        await allCompleted;
        companion.stop();
        return { canceledCallIds: [], calls: [] };
      },
      completeProvider: async (req: { callId: string; resultJson: string; errorCode: string }) => {
        completions.push(req);
        if (completions.length >= 4) {
          resolveAllCompleted?.();
        }
        return {};
      },
      unregisterProvider: async () => ({}),
    } as unknown as LibraryIntegrationClient;

    const companion = new KomgaLibraryCompanion(fakeIntegrationClient, backend2);
    await companion.serve();

    expect(registered).toHaveLength(1);
    expect(registered[0]?.integrationId).toBe(KOMGA_LIBRARY_INTEGRATION_ID);
    expect(registered[0]?.operations.map((o) => o.name)).toEqual([
      'library.list_series',
      'library.get_progress',
    ]);

    const byId = new Map(completions.map((c) => [c.callId, c]));

    const listResult = byId.get('call-list-series');
    expect(listResult?.errorCode).toBe('');
    const parsedSeries = JSON.parse(listResult?.resultJson ?? '{}') as {
      claimed: boolean;
      count: number;
      series: Array<{ id: string; title: string; books_count: number; publisher: string }>;
    };
    expect(parsedSeries.claimed).toBe(true);
    expect(parsedSeries.count).toBe(1);
    expect(parsedSeries.series[0]?.id).toBe(indexedSeriesId);
    expect(parsedSeries.series[0]?.books_count).toBe(2);
    expect(parsedSeries.series[0]?.publisher).toBe('Orbital Comics');

    const progressResult = byId.get('call-get-progress');
    expect(progressResult?.errorCode).toBe('');
    const parsedProgress = JSON.parse(progressResult?.resultJson ?? '{}') as {
      claimed: boolean;
      count: number;
      items: Array<{ book_id: string; page: number; pages_count: number; completed: boolean }>;
    };
    expect(parsedProgress.claimed).toBe(true);
    expect(parsedProgress.count).toBe(1);
    expect(parsedProgress.items[0]?.book_id).toBe(indexedBook1Id);
    expect(parsedProgress.items[0]?.page).toBe(1);
    expect(parsedProgress.items[0]?.pages_count).toBe(2);
    expect(parsedProgress.items[0]?.completed).toBe(false);

    // Fail-closed invalid inputs
    expect(byId.get('call-invalid-input')?.errorCode).toBe('LIBRARY_INVALID_INPUT');
    expect(byId.get('call-invalid-json')?.errorCode).toBe('LIBRARY_INVALID_INPUT');

    // Direct fail-closed boundary checks
    await expect(
      companion.executeOperation('library.list_series', JSON.stringify({ status: 'BOGUS' }), new AbortController().signal),
    ).rejects.toThrow('LIBRARY_INVALID_INPUT');
    await expect(
      companion.executeOperation('library.get_progress', JSON.stringify({ limit: 9999 }), new AbortController().signal),
    ).rejects.toThrow('LIBRARY_INVALID_INPUT');

    // 8. Stop backend2 and verify PID exited cleanly (0 orphan java.exe)
    await backend2.stop();
    activeBackends.pop();
    expect(isProcessAlive(pid2)).toBe(false);
  });
});
