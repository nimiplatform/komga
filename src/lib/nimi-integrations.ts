import {
  getNimiShell,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppScope,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { getBookProgress, getSeriesProgress } from '@/komga/engine';
import { loadLibraryState } from '@/komga/seed';
import type {
  KomgaLibraryState,
  ReadingDirection,
  ReadStatus,
  SeriesStatus,
} from '@/komga/types';

export const KOMGA_LIBRARY_INTEGRATION_ID = 'io.github.nimiplatform.komga.library.v1';
export const KOMGA_LIBRARY_DISPLAY_NAME = 'Komga · Comic & Manga Library';
export const KOMGA_LIST_SERIES_OP = 'library.list_series';
export const KOMGA_GET_READING_PROGRESS_OP = 'library.get_reading_progress';

export interface LibraryListSeriesInput {
  readonly genre?: string;
  readonly status?: SeriesStatus;
  readonly readStatus?: ReadStatus;
  readonly readingDirection?: ReadingDirection;
  readonly search?: string;
  readonly limit?: number;
}

export interface LibraryListSeriesOutput {
  readonly totalCount: number;
  readonly returnedCount: number;
  readonly series: readonly {
    readonly id: string;
    readonly title: string;
    readonly publisher: string;
    readonly writer: string;
    readonly artist: string;
    readonly status: SeriesStatus;
    readonly readingDirection: ReadingDirection;
    readonly year: number;
    readonly genres: readonly string[];
    readonly tags: readonly string[];
    readonly bookCount: number;
    readonly completedBooks: number;
    readonly unreadBooks: number;
    readonly readStatus: ReadStatus;
    readonly progressPct: number;
  }[];
}

export interface LibraryGetReadingProgressInput {
  readonly seriesId?: string;
  readonly bookId?: string;
  readonly onlyInProgress?: boolean;
}

export interface LibraryGetReadingProgressOutput {
  readonly totalSeries: number;
  readonly totalBooks: number;
  readonly completedBooks: number;
  readonly inProgressBooks: number;
  readonly unreadBooks: number;
  readonly overallCompletionPct: number;
  readonly entries: readonly {
    readonly seriesId: string;
    readonly seriesTitle: string;
    readonly bookId: string;
    readonly numberLabel: string;
    readonly bookTitle: string;
    readonly currentPage: number;
    readonly pageCount: number;
    readonly percent: number;
    readonly status: ReadStatus;
    readonly completed: boolean;
    readonly lastReadAt: string | null;
  }[];
}

const LIST_SERIES_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    genre: { type: 'string', maxLength: 64 },
    status: { type: 'string', enum: ['ONGOING', 'COMPLETED', 'HIATUS'] },
    readStatus: { type: 'string', enum: ['UNREAD', 'IN_PROGRESS', 'READ'] },
    readingDirection: { type: 'string', enum: ['LTR', 'RTL', 'VERTICAL'] },
    search: { type: 'string', maxLength: 128 },
    limit: { type: 'integer', minimum: 1, maximum: 200 },
  },
});

const LIST_SERIES_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalCount: { type: 'integer' },
    returnedCount: { type: 'integer' },
    series: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          publisher: { type: 'string' },
          writer: { type: 'string' },
          artist: { type: 'string' },
          status: { type: 'string' },
          readingDirection: { type: 'string' },
          year: { type: 'integer' },
          genres: { type: 'array', items: { type: 'string' } },
          tags: { type: 'array', items: { type: 'string' } },
          bookCount: { type: 'integer' },
          completedBooks: { type: 'integer' },
          unreadBooks: { type: 'integer' },
          readStatus: { type: 'string' },
          progressPct: { type: 'integer' },
        },
        required: [
          'id',
          'title',
          'publisher',
          'writer',
          'artist',
          'status',
          'readingDirection',
          'year',
          'genres',
          'tags',
          'bookCount',
          'completedBooks',
          'unreadBooks',
          'readStatus',
          'progressPct',
        ],
      },
    },
  },
  required: ['totalCount', 'returnedCount', 'series'],
});

const GET_READING_PROGRESS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    seriesId: { type: 'string', maxLength: 128 },
    bookId: { type: 'string', maxLength: 128 },
    onlyInProgress: { type: 'boolean' },
  },
});

const GET_READING_PROGRESS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    totalSeries: { type: 'integer' },
    totalBooks: { type: 'integer' },
    completedBooks: { type: 'integer' },
    inProgressBooks: { type: 'integer' },
    unreadBooks: { type: 'integer' },
    overallCompletionPct: { type: 'integer' },
    entries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          seriesId: { type: 'string' },
          seriesTitle: { type: 'string' },
          bookId: { type: 'string' },
          numberLabel: { type: 'string' },
          bookTitle: { type: 'string' },
          currentPage: { type: 'integer' },
          pageCount: { type: 'integer' },
          percent: { type: 'integer' },
          status: { type: 'string' },
          completed: { type: 'boolean' },
          lastReadAt: { type: ['string', 'null'] },
        },
        required: [
          'seriesId',
          'seriesTitle',
          'bookId',
          'numberLabel',
          'bookTitle',
          'currentPage',
          'pageCount',
          'percent',
          'status',
          'completed',
          'lastReadAt',
        ],
      },
    },
  },
  required: [
    'totalSeries',
    'totalBooks',
    'completedBooks',
    'inProgressBooks',
    'unreadBooks',
    'overallCompletionPct',
    'entries',
  ],
});

export const KOMGA_LIBRARY_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: KOMGA_LIST_SERIES_OP,
      displayName: 'List Komga comic & manga series',
      description:
        'Return comic and manga series in the active Komga library with optional filtering by genre, status, readStatus, readingDirection, or search query.',
      inputSchemaJson: LIST_SERIES_INPUT_SCHEMA,
      outputSchemaJson: LIST_SERIES_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: KOMGA_GET_READING_PROGRESS_OP,
      displayName: 'Get Komga reading progress summary',
      description:
        'Return library-wide completion counts and per-issue page progress across Komga comic and manga bookshelves.',
      inputSchemaJson: GET_READING_PROGRESS_INPUT_SCHEMA,
      outputSchemaJson: GET_READING_PROGRESS_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export function selectLibrarySeriesSnapshot(
  state: KomgaLibraryState,
  filter: LibraryListSeriesInput = {},
): LibraryListSeriesOutput {
  const genreNeedle = filter.genre?.trim().toLowerCase() ?? '';
  const searchNeedle = filter.search?.trim().toLowerCase() ?? '';
  const limit =
    typeof filter.limit === 'number' && Number.isFinite(filter.limit) && filter.limit > 0
      ? Math.min(200, Math.floor(filter.limit))
      : 100;

  const mapped = state.series
    .map((series) => {
      const progress = getSeriesProgress(series, state.progressByBookId);
      return { series, progress };
    })
    .filter(({ series, progress }) => {
      if (filter.status && series.status !== filter.status) return false;
      if (filter.readStatus && progress.status !== filter.readStatus) return false;
      if (filter.readingDirection && series.readingDirection !== filter.readingDirection) {
        return false;
      }
      if (genreNeedle && !series.genres.some((g) => g.toLowerCase() === genreNeedle)) {
        return false;
      }
      if (searchNeedle) {
        const hay = `${series.title} ${series.publisher} ${series.writer} ${series.artist} ${series.genres.join(' ')} ${series.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(searchNeedle)) return false;
      }
      return true;
    })
    .sort((a, b) => a.series.sortTitle.localeCompare(b.series.sortTitle));

  const sliced = mapped.slice(0, limit);
  return {
    totalCount: mapped.length,
    returnedCount: sliced.length,
    series: sliced.map(({ series, progress }) => ({
      id: series.id,
      title: series.title,
      publisher: series.publisher,
      writer: series.writer,
      artist: series.artist,
      status: series.status,
      readingDirection: series.readingDirection,
      year: series.year,
      genres: series.genres,
      tags: series.tags,
      bookCount: progress.totalBooks,
      completedBooks: progress.completedBooks,
      unreadBooks: progress.unreadBooks,
      readStatus: progress.status,
      progressPct: progress.percent,
    })),
  };
}

export function selectReadingProgressSnapshot(
  state: KomgaLibraryState,
  filter: LibraryGetReadingProgressInput = {},
): LibraryGetReadingProgressOutput {
  let totalBooks = 0;
  let completedBooks = 0;
  let inProgressBooks = 0;
  let unreadBooks = 0;
  let totalPages = 0;
  let pagesRead = 0;

  const entries: {
    readonly seriesId: string;
    readonly seriesTitle: string;
    readonly bookId: string;
    readonly numberLabel: string;
    readonly bookTitle: string;
    readonly currentPage: number;
    readonly pageCount: number;
    readonly percent: number;
    readonly status: ReadStatus;
    readonly completed: boolean;
    readonly lastReadAt: string | null;
  }[] = [];

  for (const series of state.series) {
    if (filter.seriesId && series.id !== filter.seriesId) continue;

    for (const book of series.books) {
      if (filter.bookId && book.id !== filter.bookId) continue;
      const bp = getBookProgress(book, state.progressByBookId);
      totalBooks += 1;
      totalPages += bp.pageCount;
      pagesRead += bp.completed ? bp.pageCount : bp.currentPage;

      if (bp.status === 'READ') completedBooks += 1;
      else if (bp.status === 'IN_PROGRESS') inProgressBooks += 1;
      else unreadBooks += 1;

      if (filter.onlyInProgress && bp.status !== 'IN_PROGRESS') continue;

      entries.push({
        seriesId: series.id,
        seriesTitle: series.title,
        bookId: book.id,
        numberLabel: book.numberLabel,
        bookTitle: book.title,
        currentPage: bp.currentPage,
        pageCount: bp.pageCount,
        percent: bp.percent,
        status: bp.status,
        completed: bp.completed,
        lastReadAt: bp.lastReadAt,
      });
    }
  }

  entries.sort((a, b) => (b.lastReadAt ?? '').localeCompare(a.lastReadAt ?? ''));

  const overallCompletionPct =
    totalPages > 0 ? Math.round((pagesRead / totalPages) * 100) : 0;

  return {
    totalSeries: filter.seriesId
      ? state.series.filter((s) => s.id === filter.seriesId).length
      : state.series.length,
    totalBooks,
    completedBooks,
    inProgressBooks,
    unreadBooks,
    overallCompletionPct,
    entries,
  };
}

const VALID_SERIES_STATUS = new Set<SeriesStatus>(['ONGOING', 'COMPLETED', 'HIATUS']);
const VALID_READ_STATUS = new Set<ReadStatus>(['UNREAD', 'IN_PROGRESS', 'READ']);
const VALID_DIRECTIONS = new Set<ReadingDirection>(['LTR', 'RTL', 'VERTICAL']);

export function dispatchKomgaLibraryOperation(
  readState: () => KomgaLibraryState,
  operation: string,
  inputJson: string,
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim()) {
    try {
      parsed = JSON.parse(inputJson);
    } catch {
      throw new Error('KOMGA_INVALID_INPUT');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('KOMGA_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === KOMGA_LIST_SERIES_OP) {
    const status =
      typeof obj.status === 'string' && VALID_SERIES_STATUS.has(obj.status as SeriesStatus)
        ? (obj.status as SeriesStatus)
        : undefined;
    const readStatus =
      typeof obj.readStatus === 'string' && VALID_READ_STATUS.has(obj.readStatus as ReadStatus)
        ? (obj.readStatus as ReadStatus)
        : undefined;
    const readingDirection =
      typeof obj.readingDirection === 'string' &&
      VALID_DIRECTIONS.has(obj.readingDirection as ReadingDirection)
        ? (obj.readingDirection as ReadingDirection)
        : undefined;

    return selectLibrarySeriesSnapshot(readState(), {
      genre: typeof obj.genre === 'string' ? obj.genre : undefined,
      status,
      readStatus,
      readingDirection,
      search: typeof obj.search === 'string' ? obj.search : undefined,
      limit: typeof obj.limit === 'number' ? obj.limit : undefined,
    });
  }

  if (operation === KOMGA_GET_READING_PROGRESS_OP) {
    return selectReadingProgressSnapshot(readState(), {
      seriesId: typeof obj.seriesId === 'string' ? obj.seriesId : undefined,
      bookId: typeof obj.bookId === 'string' ? obj.bookId : undefined,
      onlyInProgress: typeof obj.onlyInProgress === 'boolean' ? obj.onlyInProgress : undefined,
    });
  }

  throw new Error('KOMGA_UNSUPPORTED_OPERATION');
}

export async function serveKomgaIntegrationScope(
  provider: NimiAppIntegrationProvider,
  readState: () => KomgaLibraryState,
  signal: AbortSignal,
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: KOMGA_LIBRARY_INTEGRATION_ID,
    displayName: KOMGA_LIBRARY_DISPLAY_NAME,
    skill:
      'List Komga comic & manga series by genre, status, or reading direction and query per-issue reading progress across bookshelves.',
    operations: [...KOMGA_LIBRARY_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25_000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('KOMGA_TARGET_MISMATCH');
          }
          const payload = dispatchKomgaLibraryOperation(
            readState,
            call.operation,
            call.inputJson,
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^KOMGA_[A-Z_]+$/.test(cause.message)
              ? cause.message
              : 'KOMGA_OPERATION_FAILED';
        }
        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Resolves the integration provider directly from `scope.client.integration`
 * using a type-only `@nimiplatform/sdk` import.
 */
export function resolveIntegrationProviderFromScope(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * On-demand runtime check helper for integration actions — omits `action` in
 * `requireNimiRuntime` as required by the Nimi v2 integration contract.
 */
export async function requestKomgaIntegrationScope(
  signal?: AbortSignal,
): Promise<NimiAppScope | null> {
  const runtime = await requireNimiRuntime({
    feature: 'Komga Library Integration',
    silent: true,
    signal,
  });
  return runtime.ok ? runtime.scope : null;
}

/**
 * Passively attaches to `<nimi-shell>` and serves `io.github.nimiplatform.komga.library.v1`
 * whenever a connected Runtime scope exposes `scope.client.integration`.
 */
export function attachKomgaIntegrationProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly readState?: () => KomgaLibraryState;
  } = {},
): () => void {
  const readState = options.readState ?? (() => loadLibraryState());
  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = (): void => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined): void => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = resolveIntegrationProviderFromScope(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveKomgaIntegrationScope(provider, readState, controller.signal)
      .catch(() => {
        // Provider unavailable or integration.provide not active on this session.
      })
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event): void => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = (): void => {
    stopCurrent();
  };

  const onRevoked = (): void => {
    stopCurrent();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
