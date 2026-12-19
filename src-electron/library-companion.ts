import type { NimiElectronAppBusinessServices } from '@nimiplatform/kit/shell/electron/main';
import type { NimiIntegrationProviderCall } from '@nimiplatform/sdk/app';
import type {
  GetProgressFilter,
  KomgaProgressEntry,
  KomgaReadStatusFilter,
  KomgaSeriesStatusFilter,
  KomgaSeriesSummary,
  ListSeriesFilter,
} from './library-store.js';

export type LibraryIntegrationClient = Pick<
  NimiElectronAppBusinessServices['integration'],
  'registerProvider' | 'pollProvider' | 'completeProvider' | 'unregisterProvider'
>;

export interface KomgaLibraryProviderBackend {
  getClaimStatus(signal?: AbortSignal): Promise<{ readonly isClaimed: boolean }>;
  getLibraryStore(): {
    listSeries(filter?: ListSeriesFilter): KomgaSeriesSummary[];
    getProgress(filter?: GetProgressFilter): KomgaProgressEntry[];
  };
}

export const KOMGA_LIBRARY_INTEGRATION_ID = 'io.github.nimiplatform.komga.library.v1';

const VALID_SERIES_STATUSES = new Set<KomgaSeriesStatusFilter>(['ENDED', 'ONGOING', 'ABANDONED', 'HIATUS']);
const VALID_READ_STATUSES = new Set<KomgaReadStatusFilter>(['UNREAD', 'IN_PROGRESS', 'READ']);

export const KOMGA_LIBRARY_OPERATIONS = [
  {
    name: 'library.list_series',
    description: 'List comic, manga, and eBook series from the live local Komga SQLite database',
    effect: 'read' as const,
    supportsCancel: false,
    retryPolicy: 'none' as const,
    inputSchemaJson: JSON.stringify({
      type: 'object',
      properties: {
        library_id: { type: 'string', minLength: 1, maxLength: 128 },
        search: { type: 'string', minLength: 1, maxLength: 200 },
        status: { type: 'string', enum: ['ENDED', 'ONGOING', 'ABANDONED', 'HIATUS'] },
        read_status: { type: 'string', enum: ['UNREAD', 'IN_PROGRESS', 'READ'] },
        limit: { type: 'integer', minimum: 1, maximum: 200 },
      },
      required: [],
      additionalProperties: false,
    }),
    outputSchemaJson: JSON.stringify({ type: 'object' }),
  },
  {
    name: 'library.get_progress',
    description: 'Read live per-book and per-series reading progress from Komga SQLite',
    effect: 'read' as const,
    supportsCancel: false,
    retryPolicy: 'none' as const,
    inputSchemaJson: JSON.stringify({
      type: 'object',
      properties: {
        series_id: { type: 'string', minLength: 1, maxLength: 128 },
        book_id: { type: 'string', minLength: 1, maxLength: 128 },
        include_completed: { type: 'boolean' },
        limit: { type: 'integer', minimum: 1, maximum: 200 },
      },
      required: [],
      additionalProperties: false,
    }),
    outputSchemaJson: JSON.stringify({ type: 'object' }),
  },
] as const;

type LibraryOperationName = (typeof KOMGA_LIBRARY_OPERATIONS)[number]['name'];
const OPERATION_NAMES = new Set<string>(KOMGA_LIBRARY_OPERATIONS.map((op) => op.name));

function parseJsonObjectInput(rawInputJson: string): Record<string, unknown> {
  const trimmed = rawInputJson.trim();
  if (!trimmed) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('LIBRARY_INVALID_INPUT');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('LIBRARY_INVALID_INPUT');
  }
  return parsed as Record<string, unknown>;
}

function assertOnlyAllowedKeys(input: Record<string, unknown>, allowed: readonly string[]): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(input)) {
    if (!allowedSet.has(key)) {
      throw new Error('LIBRARY_INVALID_INPUT');
    }
  }
}

export class KomgaLibraryCompanion {
  private readonly lifetime = new AbortController();
  private target?: string;
  private readonly active = new Map<string, AbortController>();

  constructor(
    private readonly integration: LibraryIntegrationClient,
    private readonly backend: KomgaLibraryProviderBackend,
  ) {}

  getTargetRef(): string | undefined {
    return this.target;
  }

  async serve(): Promise<void> {
    const registration = await this.integration.registerProvider({
      integrationId: KOMGA_LIBRARY_INTEGRATION_ID,
      displayName: 'Komga comic & manga library on this PC',
      operations: [...KOMGA_LIBRARY_OPERATIONS],
      skill: 'Read live comic, manga, and eBook series metadata, volume counts, and per-book page reading progress from the local Komga SQLite database. All operations are read-only; Home authorizes each operation individually.',
    });
    this.target = registration.targetRef;

    try {
      while (!this.lifetime.signal.aborted) {
        const batch = await this.integration.pollProvider({ waitMs: 25_000 });
        if (this.lifetime.signal.aborted) {
          break;
        }
        for (const canceledCallId of batch.canceledCallIds) {
          this.active.get(canceledCallId)?.abort();
        }
        for (const call of batch.calls) {
          void this.handleCall(call).catch(() => {
            // Invalidated sessions cannot deliver completions.
          });
        }
      }
    } finally {
      this.stop();
      if (this.target) {
        try {
          await this.integration.unregisterProvider({ targetRef: this.target });
        } catch {
          // Ignore unregister failure after session invalidation or shutdown.
        }
      }
    }
  }

  stop(): void {
    this.lifetime.abort();
    for (const controller of this.active.values()) {
      controller.abort();
    }
  }

  async executeOperation(
    operation: LibraryOperationName,
    rawInputJson: string,
    signal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const input = parseJsonObjectInput(rawInputJson);
    signal.throwIfAborted();

    const claim = await this.backend.getClaimStatus(signal);
    const store = this.backend.getLibraryStore();

    switch (operation) {
      case 'library.list_series': {
        assertOnlyAllowedKeys(input, ['library_id', 'search', 'status', 'read_status', 'limit']);

        let libraryId: string | undefined;
        if (input.library_id !== undefined) {
          if (typeof input.library_id !== 'string' || !input.library_id.trim() || input.library_id.length > 128) {
            throw new Error('LIBRARY_INVALID_INPUT');
          }
          libraryId = input.library_id.trim();
        }

        let search: string | undefined;
        if (input.search !== undefined) {
          if (typeof input.search !== 'string' || !input.search.trim() || input.search.length > 200) {
            throw new Error('LIBRARY_INVALID_INPUT');
          }
          search = input.search.trim();
        }

        let status: KomgaSeriesStatusFilter | undefined;
        if (input.status !== undefined) {
          if (typeof input.status !== 'string' || !VALID_SERIES_STATUSES.has(input.status as KomgaSeriesStatusFilter)) {
            throw new Error('LIBRARY_INVALID_INPUT');
          }
          status = input.status as KomgaSeriesStatusFilter;
        }

        let readStatus: KomgaReadStatusFilter | undefined;
        if (input.read_status !== undefined) {
          if (typeof input.read_status !== 'string' || !VALID_READ_STATUSES.has(input.read_status as KomgaReadStatusFilter)) {
            throw new Error('LIBRARY_INVALID_INPUT');
          }
          readStatus = input.read_status as KomgaReadStatusFilter;
        }

        let limit: number | undefined;
        if (input.limit !== undefined) {
          if (
            typeof input.limit !== 'number'
            || !Number.isSafeInteger(input.limit)
            || input.limit < 1
            || input.limit > 200
          ) {
            throw new Error('LIBRARY_INVALID_INPUT');
          }
          limit = input.limit;
        }

        const seriesList = store.listSeries({
          libraryId,
          search,
          status,
          readStatus,
          limit,
          includeBooks: true,
        });

        return {
          claimed: claim.isClaimed,
          count: seriesList.length,
          series: seriesList.map((series) => ({
            id: series.id,
            library_id: series.libraryId,
            library_name: series.libraryName,
            title: series.title,
            status: series.status,
            publisher: series.publisher,
            language: series.language,
            reading_direction: series.readingDirection,
            oneshot: series.oneshot,
            summary: series.summary,
            genres: series.genres,
            tags: series.tags,
            authors: series.authors,
            books_count: series.booksCount,
            books_read_count: series.booksReadCount,
            books_in_progress_count: series.booksInProgressCount,
            books_unread_count: series.booksUnreadCount,
            books: series.books.map((book) => ({
              id: book.id,
              title: book.title,
              number: book.number,
              number_sort: book.numberSort,
              pages_count: book.pagesCount,
              media_type: book.mediaType,
              read_progress: book.readProgress
                ? {
                  page: book.readProgress.page,
                  completed: book.readProgress.completed,
                  read_date: book.readProgress.readDate,
                }
                : null,
            })),
          })),
        };
      }

      case 'library.get_progress': {
        assertOnlyAllowedKeys(input, ['series_id', 'book_id', 'include_completed', 'limit']);

        let seriesId: string | undefined;
        if (input.series_id !== undefined) {
          if (typeof input.series_id !== 'string' || !input.series_id.trim() || input.series_id.length > 128) {
            throw new Error('LIBRARY_INVALID_INPUT');
          }
          seriesId = input.series_id.trim();
        }

        let bookId: string | undefined;
        if (input.book_id !== undefined) {
          if (typeof input.book_id !== 'string' || !input.book_id.trim() || input.book_id.length > 128) {
            throw new Error('LIBRARY_INVALID_INPUT');
          }
          bookId = input.book_id.trim();
        }

        let includeCompleted = true;
        if (input.include_completed !== undefined) {
          if (typeof input.include_completed !== 'boolean') {
            throw new Error('LIBRARY_INVALID_INPUT');
          }
          includeCompleted = input.include_completed;
        }

        let limit: number | undefined;
        if (input.limit !== undefined) {
          if (
            typeof input.limit !== 'number'
            || !Number.isSafeInteger(input.limit)
            || input.limit < 1
            || input.limit > 200
          ) {
            throw new Error('LIBRARY_INVALID_INPUT');
          }
          limit = input.limit;
        }

        const progressList = store.getProgress({ seriesId, bookId, includeCompleted, limit });
        return {
          claimed: claim.isClaimed,
          count: progressList.length,
          items: progressList.map((entry) => ({
            book_id: entry.bookId,
            book_title: entry.bookTitle,
            book_number: entry.bookNumber,
            book_number_sort: entry.bookNumberSort,
            series_id: entry.seriesId,
            series_title: entry.seriesTitle,
            library_id: entry.libraryId,
            library_name: entry.libraryName,
            page: entry.page,
            pages_count: entry.pagesCount,
            completed: entry.completed,
            progress_ratio: entry.progressRatio,
            read_date: entry.readDate,
            last_modified_date: entry.lastModifiedDate,
            series_books_count: entry.seriesBooksCount,
            series_books_read_count: entry.seriesBooksReadCount,
            series_books_in_progress_count: entry.seriesBooksInProgressCount,
          })),
        };
      }
    }
  }

  private async dispatch(call: NimiIntegrationProviderCall, signal: AbortSignal): Promise<Record<string, unknown>> {
    if (call.targetRef !== this.target || !call.consumerRef || !OPERATION_NAMES.has(call.operation)) {
      throw new Error('LIBRARY_OPERATION_UNAVAILABLE');
    }
    return this.executeOperation(call.operation as LibraryOperationName, call.inputJson, signal);
  }

  private async handleCall(call: NimiIntegrationProviderCall): Promise<void> {
    const controller = new AbortController();
    this.active.set(call.callId, controller);
    try {
      let resultJson = '';
      let errorCode = '';
      try {
        resultJson = JSON.stringify(await this.dispatch(call, controller.signal));
      } catch (error) {
        errorCode = error instanceof Error && /^LIBRARY_[A-Z0-9_]+$/u.test(error.message)
          ? error.message
          : 'LIBRARY_REQUEST_FAILED';
      }
      if (controller.signal.aborted || this.lifetime.signal.aborted) {
        return;
      }
      await this.integration.completeProvider({
        callId: call.callId,
        resultJson,
        errorCode,
      });
    } finally {
      this.active.delete(call.callId);
    }
  }
}
