import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCompanionMessages,
  buildSpoilerSafeSeriesContext,
  COMPANION_SLOT_ID,
} from '../../src/nimi/companion.js';
import type { KomgaSeriesView } from '../../src/nimi/komga-api.js';
import { mountKomgaOverlayApp } from '../../src/overlay/app.js';

function makeSampleSeries(): KomgaSeriesView {
  return {
    id: 'series-moonlight',
    libraryId: 'lib-manga',
    libraryName: 'Manga Shelf',
    name: 'Moonlight Express',
    title: 'Moonlight Express',
    titleSort: 'Moonlight Express',
    status: 'ONGOING',
    summary: 'A nocturnal courier navigates floating rail stations across the archipelago.',
    publisher: 'Nightline Press',
    language: 'en',
    readingDirection: 'RIGHT_TO_LEFT',
    ageRating: 13,
    oneshot: false,
    booksCount: 3,
    booksReadCount: 1,
    booksInProgressCount: 1,
    booksUnreadCount: 1,
    releaseDate: '2025-01-10',
    genres: ['Mystery', 'Sci-Fi'],
    tags: ['trains', 'cyberpunk'],
    authors: [
      { name: 'Hana Sato', role: 'writer' },
      { name: 'Kenji Mori', role: 'penciller' },
    ],
    books: [
      {
        id: 'book-1',
        seriesId: 'series-moonlight',
        libraryId: 'lib-manga',
        name: 'Moonlight Express Vol 01',
        title: 'Vol. 1: Departure at Platform Zero',
        number: '1',
        numberSort: 1,
        summary: 'Mina accepts her first midnight manifest on the coastal express.',
        releaseDate: '2025-01-10',
        pagesCount: 180,
        mediaType: 'application/zip',
        mediaStatus: 'READY',
        oneshot: false,
        authors: [{ name: 'Hana Sato', role: 'writer' }],
        tags: ['pilot'],
        readProgress: {
          page: 180,
          completed: true,
          readDate: '2026-01-01T10:00:00Z',
          lastModifiedDate: '2026-01-01T10:00:00Z',
        },
      },
      {
        id: 'book-2',
        seriesId: 'series-moonlight',
        libraryId: 'lib-manga',
        name: 'Moonlight Express Vol 02',
        title: 'Vol. 2: Fog Over Harbor Nine',
        number: '2',
        numberSort: 2,
        summary: 'A signal outage traps the express between tide locks.',
        releaseDate: '2025-05-12',
        pagesCount: 192,
        mediaType: 'application/zip',
        mediaStatus: 'READY',
        oneshot: false,
        authors: [{ name: 'Hana Sato', role: 'writer' }],
        tags: [],
        readProgress: {
          page: 64,
          completed: false,
          readDate: '2026-01-05T14:00:00Z',
          lastModifiedDate: '2026-01-05T14:00:00Z',
        },
      },
      {
        id: 'book-3',
        seriesId: 'series-moonlight',
        libraryId: 'lib-manga',
        name: 'Moonlight Express Vol 03',
        title: 'Vol. 3: SECRET_FUTURE_TWIST_STATION_COLLAPSE',
        number: '3',
        numberSort: 3,
        summary: 'SPOILER_TEXT_THE_CONDUCTOR_WAS_A_HOLOGRAM_ALL_ALONG',
        releaseDate: '2025-11-20',
        pagesCount: 204,
        mediaType: 'application/zip',
        mediaStatus: 'READY',
        oneshot: false,
        authors: [{ name: 'Hana Sato', role: 'writer' }],
        tags: ['finale'],
        readProgress: null,
      },
    ],
  };
}

describe('Komga Reading Companion & floating overlay', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('strictly withholds unread future volumes from spoiler-free recap prompts', () => {
    const series = makeSampleSeries();
    const ctx = buildSpoilerSafeSeriesContext(series);

    expect(ctx.isStarted).toBe(true);
    expect(ctx.isAllCompleted).toBe(false);
    expect(ctx.currentBook?.id).toBe('book-2');
    expect(ctx.currentPage).toBe(64);
    expect(ctx.currentBookPagesCount).toBe(192);
    expect(ctx.allowedBooks.map((b) => b.id)).toEqual(['book-1', 'book-2']);
    expect(ctx.excludedBookCount).toBe(1);

    const messages = buildCompanionMessages({ mode: 'recap', series });
    const systemPrompt = messages[0]?.text ?? '';

    expect(systemPrompt).toContain('Vol. 1: Departure at Platform Zero');
    expect(systemPrompt).toContain('Vol. 2: Fog Over Harbor Nine');
    expect(systemPrompt).toContain('page 64/192');
    expect(systemPrompt).toContain('1 unread later volume(s) have been intentionally withheld');
    expect(systemPrompt).not.toContain('SECRET_FUTURE_TWIST_STATION_COLLAPSE');
    expect(systemPrompt).not.toContain('SPOILER_TEXT_THE_CONDUCTOR_WAS_A_HOLOGRAM_ALL_ALONG');
  });

  it('grounds reading-order and metadata-helper prompts in live collections and metadata', () => {
    const series = makeSampleSeries();
    const orderMessages = buildCompanionMessages({
      mode: 'reading-order',
      series,
      collections: [{ id: 'col-1', name: 'Sci-Fi Favorites', ordered: true, seriesIds: [series.id] }],
      readLists: [{ id: 'rl-1', name: 'Weekend Marathon', summary: 'Evening reads', ordered: true, bookIds: ['book-1', 'book-2'] }],
    });
    expect(orderMessages[0]?.text).toContain('Sci-Fi Favorites');
    expect(orderMessages[0]?.text).toContain('Weekend Marathon');
    expect(orderMessages[0]?.text).toContain('IN PROGRESS (p.64/192)');

    const metaMessages = buildCompanionMessages({ mode: 'metadata-helper', series });
    expect(metaMessages[0]?.text).toContain('Nightline Press');
    expect(metaMessages[0]?.text).toContain('RIGHT_TO_LEFT');
    expect(metaMessages[0]?.text).toContain('Mystery, Sci-Fi');
  });

  it('mounts non-intrusive floating drawer (Alt+K), streams companion output, and respects passive nimi-shell lifecycle', async () => {
    const mount = document.createElement('div');
    mount.id = 'app';
    const shell = document.createElement('nimi-shell');
    shell.setAttribute('app-id', 'io.github.nimiplatform.komga');
    document.body.append(mount, shell);

    const sampleSeries = makeSampleSeries();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/nimi-komga/library-snapshot')) {
        return new Response(
          JSON.stringify({
            ok: true,
            claimed: true,
            dataDir: '/tmp/komga-data',
            libraries: [{ id: 'lib-manga', name: 'Manga Shelf', root: '/comics', lastModifiedDate: null }],
            series: [sampleSeries],
            collections: [],
            readLists: [],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as unknown as typeof fetch;

    const streamDeltas = ['## Previously On Moonlight Express\n', '- Mina finished Platform Zero and is now on p.64 of Vol. 2.'];
    const requireRuntimeMock = vi.fn(async (args: { slotId?: string }) => {
      expect(args.slotId).toBe(COMPANION_SLOT_ID);
      const scopeController = new AbortController();
      return {
        ok: true as const,
        scope: {
          signal: scopeController.signal,
          client: {
            ai: {
              text: {
                streamTurn: async () => ({
                  cancel: async () => undefined,
                  async *[Symbol.asyncIterator]() {
                    for (const text of streamDeltas) {
                      yield { type: 'delta' as const, text };
                    }
                    yield { type: 'completed' as const };
                  },
                }),
              },
            },
          },
        },
      };
    });

    const controller = mountKomgaOverlayApp(mount, {
      skipIframeBoot: true,
      fetchImpl: fetchMock,
      requireRuntime: requireRuntimeMock as unknown as NonNullable<Parameters<typeof mountKomgaOverlayApp>[1]>['requireRuntime'],
    });

    // Empty <nimi-shell> sibling must remain untouched outside #app.
    expect(shell.childElementCount).toBe(0);

    // Open via Alt+K keyboard shortcut.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', altKey: true }));
    await vi.waitFor(() => {
      const drawer = mount.querySelector('[data-testid="nimi-komga-companion-drawer"]');
      expect(drawer?.classList.contains('is-open')).toBe(true);
    });
    await vi.waitFor(() => {
      const ctx = mount.querySelector('[data-testid="nimi-komga-series-context"]')?.textContent ?? '';
      expect(ctx).toContain('Spoiler shield:');
      expect(ctx).toContain('1 unread volume withheld');
    });

    // Click Generate Recap and confirm streamed output appears in scrollable output box.
    const runBtn = mount.querySelector<HTMLButtonElement>('[data-testid="nimi-komga-run-btn"]');
    runBtn?.click();

    await vi.waitFor(() => {
      expect(controller.getOutputText()).toContain('Previously On Moonlight Express');
    });
    const outputEl = mount.querySelector('[data-testid="nimi-komga-output"]');
    expect(outputEl?.textContent).toContain('p.64 of Vol. 2');

    // Explicit revocation clears transient AI prose.
    shell.dispatchEvent(new CustomEvent('nimi:revoked'));
    expect(controller.getOutputText()).toBe('');

    // Close via Escape.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(mount.querySelector('[data-testid="nimi-komga-companion-drawer"]')?.classList.contains('is-open')).toBe(false);

    controller.destroy();
  });

  it('displays clear actionable Java 21 setup guidance and stops polling when Java 21 is missing', async () => {
    const mount = document.createElement('div');
    mount.id = 'app';
    document.body.append(mount);

    const fetchMock = vi.fn(async () => new Response(
      JSON.stringify({
        ok: false,
        errorCode: 'JAVA_21_REQUIRED',
        fatal: true,
        error: 'Java 21 or newer is required to run Komga, but no compatible Java runtime was found. Install Eclipse Temurin / OpenJDK 21 (JRE or JDK) from https://adoptium.net/, ensure Java 21 is available in JAVA_HOME or PATH (or set KOMGA_JAVA_BIN), and reopen Komga.',
      }),
      { status: 503, headers: { 'content-type': 'application/json' } },
    )) as unknown as typeof fetch;

    const controller = mountKomgaOverlayApp(mount, {
      skipIframeBoot: false,
      fetchImpl: fetchMock,
    });

    await vi.waitFor(() => {
      const errorCard = mount.querySelector('[data-testid="komga-boot-error"]');
      expect(errorCard).not.toBeNull();
    });

    const errorCard = mount.querySelector('[data-testid="komga-boot-error"]');
    expect(errorCard?.textContent).toContain('Java 21 Runtime Required');
    expect(errorCard?.textContent).toContain('JAVA_HOME');
    expect(errorCard?.textContent).toContain('reopen Komga');
    expect(errorCard?.textContent).not.toMatch(/D:\\tools|jdk-21\.0\.12\.1\+1/iu);

    const downloadLink = errorCard?.querySelector<HTMLAnchorElement>('a[href^="https://adoptium.net/"]');
    expect(downloadLink).not.toBeNull();
    expect(downloadLink?.target).toBe('_blank');

    // Spinner is removed and floating Reading Companion trigger is hidden during fatal startup error.
    expect(mount.querySelector('.komga-boot-spinner')).toBeNull();
    expect(mount.querySelector('[data-testid="nimi-komga-companion-btn"]')?.classList.contains('is-hidden')).toBe(true);

    // Polling stopped immediately after fatal JAVA_21_REQUIRED response (no endless loop / hang).
    await new Promise((resolve) => setTimeout(resolve, 450));
    expect(fetchMock).toHaveBeenCalledTimes(1);

    controller.destroy();
  });
});
