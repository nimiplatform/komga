import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export interface KomgaLibrarySummary {
  readonly id: string;
  readonly name: string;
  readonly root: string;
  readonly lastModifiedDate: string | null;
}

export interface KomgaAuthor {
  readonly name: string;
  readonly role: string;
}

export interface KomgaBookReadProgress {
  readonly page: number;
  readonly completed: boolean;
  readonly readDate: string | null;
  readonly lastModifiedDate: string | null;
}

export interface KomgaBookSummary {
  readonly id: string;
  readonly seriesId: string;
  readonly libraryId: string;
  readonly name: string;
  readonly title: string;
  readonly number: string;
  readonly numberSort: number;
  readonly summary: string;
  readonly releaseDate: string | null;
  readonly pagesCount: number;
  readonly mediaType: string | null;
  readonly mediaStatus: string;
  readonly oneshot: boolean;
  readonly authors: readonly KomgaAuthor[];
  readonly tags: readonly string[];
  readonly readProgress: KomgaBookReadProgress | null;
}

export interface KomgaSeriesSummary {
  readonly id: string;
  readonly libraryId: string;
  readonly libraryName: string;
  readonly name: string;
  readonly title: string;
  readonly titleSort: string;
  readonly status: string;
  readonly summary: string;
  readonly publisher: string;
  readonly language: string;
  readonly readingDirection: string | null;
  readonly ageRating: number | null;
  readonly oneshot: boolean;
  readonly booksCount: number;
  readonly booksReadCount: number;
  readonly booksInProgressCount: number;
  readonly booksUnreadCount: number;
  readonly releaseDate: string | null;
  readonly genres: readonly string[];
  readonly tags: readonly string[];
  readonly authors: readonly KomgaAuthor[];
  readonly books: readonly KomgaBookSummary[];
}

export interface KomgaProgressEntry {
  readonly bookId: string;
  readonly bookTitle: string;
  readonly bookNumber: string;
  readonly bookNumberSort: number;
  readonly seriesId: string;
  readonly seriesTitle: string;
  readonly libraryId: string;
  readonly libraryName: string;
  readonly page: number;
  readonly pagesCount: number;
  readonly completed: boolean;
  readonly progressRatio: number;
  readonly readDate: string | null;
  readonly lastModifiedDate: string | null;
  readonly seriesBooksCount: number;
  readonly seriesBooksReadCount: number;
  readonly seriesBooksInProgressCount: number;
}

export interface KomgaCollectionSummary {
  readonly id: string;
  readonly name: string;
  readonly ordered: boolean;
  readonly seriesIds: readonly string[];
}

export interface KomgaReadListSummary {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly ordered: boolean;
  readonly bookIds: readonly string[];
}

export type KomgaSeriesStatusFilter = 'ENDED' | 'ONGOING' | 'ABANDONED' | 'HIATUS';
export type KomgaReadStatusFilter = 'UNREAD' | 'IN_PROGRESS' | 'READ';

export interface ListSeriesFilter {
  readonly libraryId?: string;
  readonly search?: string;
  readonly status?: KomgaSeriesStatusFilter;
  readonly readStatus?: KomgaReadStatusFilter;
  readonly limit?: number;
  readonly includeBooks?: boolean;
}

export interface GetProgressFilter {
  readonly seriesId?: string;
  readonly bookId?: string;
  readonly includeCompleted?: boolean;
  readonly limit?: number;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'bigint') return Number(value);
  return fallback;
}

function asNullableNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'bigint') return Number(value);
  return null;
}

function asBool(value: unknown): boolean {
  return value === 1 || value === true || value === 1n;
}

function clampLimit(raw: number | undefined, fallback: number, max = 200): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.max(1, Math.min(max, Math.floor(raw)));
}

function safeOpenReadOnly<T>(dbPath: string, fallback: T, fn: (db: DatabaseSync) => T): T {
  if (!existsSync(dbPath)) {
    return fallback;
  }
  let db: DatabaseSync | null = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: 5000 });
    return fn(db);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (/no such table|unable to open database|database is locked/iu.test(msg)) {
      return fallback;
    }
    throw error;
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore close error on read-only handle.
    }
  }
}

function tableExists(db: DatabaseSync, tableName: string): boolean {
  const row = db
    .prepare("SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND UPPER(name) = UPPER(?) LIMIT 1")
    .get(tableName) as Record<string, unknown> | undefined;
  return Boolean(row?.found);
}

function resolvePrimaryUserId(db: DatabaseSync): string | null {
  if (!tableExists(db, 'USER')) return null;
  if (tableExists(db, 'USER_ROLE')) {
    const adminRow = db
      .prepare(
        `SELECT u.ID
         FROM USER u
         LEFT JOIN USER_ROLE ur ON ur.USER_ID = u.ID AND ur.ROLE = 'ADMIN'
         ORDER BY CASE WHEN ur.ROLE IS NOT NULL THEN 0 ELSE 1 END ASC, u.CREATED_DATE ASC
         LIMIT 1`,
      )
      .get() as Record<string, unknown> | undefined;
    return asNullableString(adminRow?.ID);
  }
  const row = db
    .prepare('SELECT ID FROM USER ORDER BY CREATED_DATE ASC LIMIT 1')
    .get() as Record<string, unknown> | undefined;
  return asNullableString(row?.ID);
}

export class KomgaLibraryStore {
  constructor(private readonly dbPath: string) {}

  getDbPath(): string {
    return this.dbPath;
  }

  listLibraries(): KomgaLibrarySummary[] {
    return safeOpenReadOnly(this.dbPath, [], (db) => {
      if (!tableExists(db, 'LIBRARY')) return [];
      const rows = db
        .prepare('SELECT ID, NAME, ROOT, LAST_MODIFIED_DATE FROM LIBRARY ORDER BY LOWER(NAME) ASC')
        .all() as Record<string, unknown>[];
      return rows.map((row) => ({
        id: asString(row.ID),
        name: asString(row.NAME),
        root: asString(row.ROOT),
        lastModifiedDate: asNullableString(row.LAST_MODIFIED_DATE),
      }));
    });
  }

  listSeries(filter: ListSeriesFilter = {}): KomgaSeriesSummary[] {
    return safeOpenReadOnly(this.dbPath, [], (db) => {
      if (!tableExists(db, 'SERIES') || !tableExists(db, 'SERIES_METADATA')) {
        return [];
      }

      const primaryUserId = resolvePrimaryUserId(db);
      const hasBma = tableExists(db, 'BOOK_METADATA_AGGREGATION');
      const hasRps = tableExists(db, 'READ_PROGRESS_SERIES');

      const rows = db
        .prepare(
          `SELECT
             s.ID AS series_id,
             s.LIBRARY_ID AS library_id,
             COALESCE(l.NAME, '') AS library_name,
             s.NAME AS series_name,
             COALESCE(s.BOOK_COUNT, 0) AS book_count,
             COALESCE(s.ONESHOT, 0) AS oneshot,
             sm.TITLE AS title,
             sm.TITLE_SORT AS title_sort,
             sm.STATUS AS status,
             COALESCE(sm.SUMMARY, '') AS summary,
             COALESCE(sm.PUBLISHER, '') AS publisher,
             COALESCE(sm.LANGUAGE, '') AS language,
             sm.READING_DIRECTION AS reading_direction,
             sm.AGE_RATING AS age_rating,
             ${hasBma ? 'bma.RELEASE_DATE' : 'NULL'} AS release_date,
             ${hasBma ? "COALESCE(bma.SUMMARY, '')" : "''"} AS agg_summary,
             ${hasRps ? 'COALESCE(rps.READ_COUNT, 0)' : '0'} AS read_count,
             ${hasRps ? 'COALESCE(rps.IN_PROGRESS_COUNT, 0)' : '0'} AS in_progress_count
           FROM SERIES s
           JOIN SERIES_METADATA sm ON sm.SERIES_ID = s.ID
           LEFT JOIN LIBRARY l ON l.ID = s.LIBRARY_ID
           ${hasBma ? 'LEFT JOIN BOOK_METADATA_AGGREGATION bma ON bma.SERIES_ID = s.ID' : ''}
           ${hasRps && primaryUserId ? 'LEFT JOIN READ_PROGRESS_SERIES rps ON rps.SERIES_ID = s.ID AND rps.USER_ID = ?' : hasRps ? 'LEFT JOIN READ_PROGRESS_SERIES rps ON 1 = 0' : ''}
           WHERE s.DELETED_DATE IS NULL
           ORDER BY LOWER(COALESCE(sm.TITLE_SORT, sm.TITLE, s.NAME)) ASC`,
        )
        .all(...(hasRps && primaryUserId ? [primaryUserId] : [])) as Record<string, unknown>[];

      const genresBySeries = new Map<string, string[]>();
      if (tableExists(db, 'SERIES_METADATA_GENRE')) {
        for (const r of db.prepare('SELECT SERIES_ID, GENRE FROM SERIES_METADATA_GENRE ORDER BY LOWER(GENRE) ASC').all() as Record<string, unknown>[]) {
          const sid = asString(r.SERIES_ID);
          const val = asString(r.GENRE);
          if (!sid || !val) continue;
          const list = genresBySeries.get(sid) ?? [];
          list.push(val);
          genresBySeries.set(sid, list);
        }
      }

      const tagsBySeries = new Map<string, Set<string>>();
      if (tableExists(db, 'SERIES_METADATA_TAG')) {
        for (const r of db.prepare('SELECT SERIES_ID, TAG FROM SERIES_METADATA_TAG').all() as Record<string, unknown>[]) {
          const sid = asString(r.SERIES_ID);
          const val = asString(r.TAG);
          if (!sid || !val) continue;
          const set = tagsBySeries.get(sid) ?? new Set<string>();
          set.add(val);
          tagsBySeries.set(sid, set);
        }
      }
      if (tableExists(db, 'BOOK_METADATA_AGGREGATION_TAG')) {
        for (const r of db.prepare('SELECT SERIES_ID, TAG FROM BOOK_METADATA_AGGREGATION_TAG').all() as Record<string, unknown>[]) {
          const sid = asString(r.SERIES_ID);
          const val = asString(r.TAG);
          if (!sid || !val) continue;
          const set = tagsBySeries.get(sid) ?? new Set<string>();
          set.add(val);
          tagsBySeries.set(sid, set);
        }
      }

      const authorsBySeries = new Map<string, KomgaAuthor[]>();
      if (tableExists(db, 'BOOK_METADATA_AGGREGATION_AUTHOR')) {
        for (const r of db.prepare('SELECT SERIES_ID, NAME, ROLE FROM BOOK_METADATA_AGGREGATION_AUTHOR ORDER BY LOWER(NAME) ASC').all() as Record<string, unknown>[]) {
          const sid = asString(r.SERIES_ID);
          const name = asString(r.NAME);
          const role = asString(r.ROLE);
          if (!sid || !name) continue;
          const list = authorsBySeries.get(sid) ?? [];
          if (!list.some((a) => a.name === name && a.role === role)) {
            list.push({ name, role });
          }
          authorsBySeries.set(sid, list);
        }
      }

      const includeBooks = filter.includeBooks !== false;
      const booksBySeries = includeBooks ? this.readBooksGroupedBySeries(db, primaryUserId) : new Map<string, KomgaBookSummary[]>();

      const searchNeedle = filter.search?.trim().toLowerCase() ?? '';
      const limit = clampLimit(filter.limit, 100, 200);
      const results: KomgaSeriesSummary[] = [];

      for (const row of rows) {
        const seriesId = asString(row.series_id);
        const libraryId = asString(row.library_id);
        if (filter.libraryId && libraryId !== filter.libraryId) {
          continue;
        }

        const status = asString(row.status, 'ONGOING').toUpperCase();
        if (filter.status && status !== filter.status) {
          continue;
        }

        const books = booksBySeries.get(seriesId) ?? [];
        const booksCount = Math.max(asNumber(row.book_count), books.length);
        const booksReadCount = asNumber(row.read_count);
        const booksInProgressCount = asNumber(row.in_progress_count);
        const booksUnreadCount = Math.max(0, booksCount - booksReadCount - booksInProgressCount);

        if (filter.readStatus) {
          const derivedReadStatus: KomgaReadStatusFilter =
            booksCount > 0 && booksReadCount >= booksCount
              ? 'READ'
              : booksInProgressCount > 0 || booksReadCount > 0
                ? 'IN_PROGRESS'
                : 'UNREAD';
          if (derivedReadStatus !== filter.readStatus) {
            continue;
          }
        }

        const genres = genresBySeries.get(seriesId) ?? [];
        const tags = Array.from(tagsBySeries.get(seriesId) ?? []).sort((a, b) => a.localeCompare(b));
        const authors = authorsBySeries.get(seriesId) ?? [];
        const title = asString(row.title) || asString(row.series_name);
        const summary = asString(row.summary) || asString(row.agg_summary);
        const publisher = asString(row.publisher);

        if (searchNeedle) {
          const haystack = [
            title,
            asString(row.series_name),
            publisher,
            summary,
            ...genres,
            ...tags,
            ...authors.map((a) => a.name),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(searchNeedle)) {
            continue;
          }
        }

        results.push({
          id: seriesId,
          libraryId,
          libraryName: asString(row.library_name),
          name: asString(row.series_name),
          title,
          titleSort: asString(row.title_sort) || title,
          status,
          summary,
          publisher,
          language: asString(row.language),
          readingDirection: asNullableString(row.reading_direction),
          ageRating: asNullableNumber(row.age_rating),
          oneshot: asBool(row.oneshot),
          booksCount,
          booksReadCount,
          booksInProgressCount,
          booksUnreadCount,
          releaseDate: asNullableString(row.release_date),
          genres,
          tags,
          authors,
          books,
        });

        if (results.length >= limit) {
          break;
        }
      }

      return results;
    });
  }

  getProgress(filter: GetProgressFilter = {}): KomgaProgressEntry[] {
    return safeOpenReadOnly(this.dbPath, [], (db) => {
      if (!tableExists(db, 'READ_PROGRESS') || !tableExists(db, 'BOOK')) {
        return [];
      }

      const primaryUserId = resolvePrimaryUserId(db);
      const hasRps = tableExists(db, 'READ_PROGRESS_SERIES');
      const clauses: string[] = ['b.DELETED_DATE IS NULL', 's.DELETED_DATE IS NULL'];
      const params: Array<string | number> = [];

      if (primaryUserId) {
        clauses.push('rp.USER_ID = ?');
        params.push(primaryUserId);
      }
      if (filter.seriesId) {
        clauses.push('b.SERIES_ID = ?');
        params.push(filter.seriesId);
      }
      if (filter.bookId) {
        clauses.push('b.ID = ?');
        params.push(filter.bookId);
      }
      if (filter.includeCompleted === false) {
        clauses.push('rp.COMPLETED = 0');
      }

      const limit = clampLimit(filter.limit, 100, 200);
      params.push(limit);

      const rows = db
        .prepare(
          `SELECT
             rp.BOOK_ID AS book_id,
             rp.PAGE AS page,
             rp.COMPLETED AS completed,
             rp.READ_DATE AS read_date,
             rp.LAST_MODIFIED_DATE AS last_modified_date,
             b.NAME AS book_name,
             b.SERIES_ID AS series_id,
             b.LIBRARY_ID AS library_id,
             COALESCE(bm.TITLE, b.NAME) AS book_title,
             COALESCE(bm.NUMBER, CAST(b.NUMBER AS TEXT)) AS book_number,
             COALESCE(bm.NUMBER_SORT, b.NUMBER) AS book_number_sort,
             COALESCE(m.PAGE_COUNT, 0) AS page_count,
             COALESCE(sm.TITLE, s.NAME) AS series_title,
             COALESCE(s.BOOK_COUNT, 0) AS series_book_count,
             COALESCE(l.NAME, '') AS library_name,
             ${hasRps ? 'COALESCE(rps.READ_COUNT, 0)' : '0'} AS series_read_count,
             ${hasRps ? 'COALESCE(rps.IN_PROGRESS_COUNT, 0)' : '0'} AS series_in_progress_count
           FROM READ_PROGRESS rp
           JOIN BOOK b ON b.ID = rp.BOOK_ID
           JOIN SERIES s ON s.ID = b.SERIES_ID
           LEFT JOIN SERIES_METADATA sm ON sm.SERIES_ID = s.ID
           LEFT JOIN BOOK_METADATA bm ON bm.BOOK_ID = b.ID
           LEFT JOIN MEDIA m ON m.BOOK_ID = b.ID
           LEFT JOIN LIBRARY l ON l.ID = b.LIBRARY_ID
           ${hasRps ? 'LEFT JOIN READ_PROGRESS_SERIES rps ON rps.SERIES_ID = s.ID AND rps.USER_ID = rp.USER_ID' : ''}
           WHERE ${clauses.join(' AND ')}
           ORDER BY COALESCE(rp.READ_DATE, rp.LAST_MODIFIED_DATE) DESC, bm.NUMBER_SORT ASC
           LIMIT ?`,
        )
        .all(...params) as Record<string, unknown>[];

      return rows.map((row) => {
        const page = Math.max(0, asNumber(row.page));
        const pagesCount = Math.max(0, asNumber(row.page_count));
        const completed = asBool(row.completed);
        const progressRatio = completed
          ? 1
          : pagesCount > 0
            ? Math.max(0, Math.min(1, Number((page / pagesCount).toFixed(4))))
            : 0;
        return {
          bookId: asString(row.book_id),
          bookTitle: asString(row.book_title) || asString(row.book_name),
          bookNumber: asString(row.book_number),
          bookNumberSort: asNumber(row.book_number_sort),
          seriesId: asString(row.series_id),
          seriesTitle: asString(row.series_title),
          libraryId: asString(row.library_id),
          libraryName: asString(row.library_name),
          page,
          pagesCount,
          completed,
          progressRatio,
          readDate: asNullableString(row.read_date),
          lastModifiedDate: asNullableString(row.last_modified_date),
          seriesBooksCount: asNumber(row.series_book_count),
          seriesBooksReadCount: asNumber(row.series_read_count),
          seriesBooksInProgressCount: asNumber(row.series_in_progress_count),
        };
      });
    });
  }

  listCollections(): KomgaCollectionSummary[] {
    return safeOpenReadOnly(this.dbPath, [], (db) => {
      if (!tableExists(db, 'COLLECTION')) return [];
      const collections = db
        .prepare('SELECT ID, NAME, ORDERED FROM COLLECTION ORDER BY LOWER(NAME) ASC')
        .all() as Record<string, unknown>[];
      const seriesMap = new Map<string, string[]>();
      if (tableExists(db, 'COLLECTION_SERIES')) {
        for (const r of db.prepare('SELECT COLLECTION_ID, SERIES_ID FROM COLLECTION_SERIES ORDER BY NUMBER ASC').all() as Record<string, unknown>[]) {
          const cid = asString(r.COLLECTION_ID);
          const sid = asString(r.SERIES_ID);
          if (!cid || !sid) continue;
          const list = seriesMap.get(cid) ?? [];
          list.push(sid);
          seriesMap.set(cid, list);
        }
      }
      return collections.map((c) => {
        const id = asString(c.ID);
        return {
          id,
          name: asString(c.NAME),
          ordered: asBool(c.ORDERED),
          seriesIds: seriesMap.get(id) ?? [],
        };
      });
    });
  }

  listReadLists(): KomgaReadListSummary[] {
    return safeOpenReadOnly(this.dbPath, [], (db) => {
      if (!tableExists(db, 'READLIST')) return [];
      const readLists = db
        .prepare('SELECT ID, NAME, SUMMARY, ORDERED FROM READLIST ORDER BY LOWER(NAME) ASC')
        .all() as Record<string, unknown>[];
      const bookMap = new Map<string, string[]>();
      if (tableExists(db, 'READLIST_BOOK')) {
        for (const r of db.prepare('SELECT READLIST_ID, BOOK_ID FROM READLIST_BOOK ORDER BY NUMBER ASC').all() as Record<string, unknown>[]) {
          const rlid = asString(r.READLIST_ID);
          const bid = asString(r.BOOK_ID);
          if (!rlid || !bid) continue;
          const list = bookMap.get(rlid) ?? [];
          list.push(bid);
          bookMap.set(rlid, list);
        }
      }
      return readLists.map((rl) => {
        const id = asString(rl.ID);
        return {
          id,
          name: asString(rl.NAME),
          summary: asString(rl.SUMMARY),
          ordered: asBool(rl.ORDERED),
          bookIds: bookMap.get(id) ?? [],
        };
      });
    });
  }

  private readBooksGroupedBySeries(
    db: DatabaseSync,
    primaryUserId: string | null,
  ): Map<string, KomgaBookSummary[]> {
    const grouped = new Map<string, KomgaBookSummary[]>();
    if (!tableExists(db, 'BOOK')) {
      return grouped;
    }

    const hasReadProgress = tableExists(db, 'READ_PROGRESS');
    const rows = db
      .prepare(
        `SELECT
           b.ID AS book_id,
           b.SERIES_ID AS series_id,
           b.LIBRARY_ID AS library_id,
           b.NAME AS book_name,
           b.NUMBER AS book_order,
           COALESCE(b.ONESHOT, 0) AS oneshot,
           COALESCE(bm.TITLE, b.NAME) AS title,
           COALESCE(bm.NUMBER, CAST(b.NUMBER AS TEXT)) AS number,
           COALESCE(bm.NUMBER_SORT, b.NUMBER) AS number_sort,
           COALESCE(bm.SUMMARY, '') AS summary,
           bm.RELEASE_DATE AS release_date,
           COALESCE(m.PAGE_COUNT, 0) AS page_count,
           m.MEDIA_TYPE AS media_type,
           COALESCE(m.STATUS, 'UNKNOWN') AS media_status,
           ${hasReadProgress ? 'rp.PAGE' : 'NULL'} AS rp_page,
           ${hasReadProgress ? 'rp.COMPLETED' : 'NULL'} AS rp_completed,
           ${hasReadProgress ? 'rp.READ_DATE' : 'NULL'} AS rp_read_date,
           ${hasReadProgress ? 'rp.LAST_MODIFIED_DATE' : 'NULL'} AS rp_last_modified
         FROM BOOK b
         LEFT JOIN BOOK_METADATA bm ON bm.BOOK_ID = b.ID
         LEFT JOIN MEDIA m ON m.BOOK_ID = b.ID
         ${hasReadProgress && primaryUserId ? 'LEFT JOIN READ_PROGRESS rp ON rp.BOOK_ID = b.ID AND rp.USER_ID = ?' : hasReadProgress ? 'LEFT JOIN READ_PROGRESS rp ON 1 = 0' : ''}
         WHERE b.DELETED_DATE IS NULL
         ORDER BY COALESCE(bm.NUMBER_SORT, b.NUMBER) ASC, b.NUMBER ASC, LOWER(b.NAME) ASC`,
      )
      .all(...(hasReadProgress && primaryUserId ? [primaryUserId] : [])) as Record<string, unknown>[];

    const authorsByBook = new Map<string, KomgaAuthor[]>();
    if (tableExists(db, 'BOOK_METADATA_AUTHOR')) {
      for (const r of db.prepare('SELECT BOOK_ID, NAME, ROLE FROM BOOK_METADATA_AUTHOR').all() as Record<string, unknown>[]) {
        const bid = asString(r.BOOK_ID);
        const name = asString(r.NAME);
        const role = asString(r.ROLE);
        if (!bid || !name) continue;
        const list = authorsByBook.get(bid) ?? [];
        list.push({ name, role });
        authorsByBook.set(bid, list);
      }
    }

    const tagsByBook = new Map<string, string[]>();
    if (tableExists(db, 'BOOK_METADATA_TAG')) {
      for (const r of db.prepare('SELECT BOOK_ID, TAG FROM BOOK_METADATA_TAG').all() as Record<string, unknown>[]) {
        const bid = asString(r.BOOK_ID);
        const tag = asString(r.TAG);
        if (!bid || !tag) continue;
        const list = tagsByBook.get(bid) ?? [];
        list.push(tag);
        tagsByBook.set(bid, list);
      }
    }

    for (const row of rows) {
      const bookId = asString(row.book_id);
      const seriesId = asString(row.series_id);
      const hasRp = row.rp_page !== null && row.rp_page !== undefined;
      const readProgress: KomgaBookReadProgress | null = hasRp
        ? {
          page: Math.max(0, asNumber(row.rp_page)),
          completed: asBool(row.rp_completed),
          readDate: asNullableString(row.rp_read_date),
          lastModifiedDate: asNullableString(row.rp_last_modified),
        }
        : null;

      const list = grouped.get(seriesId) ?? [];
      list.push({
        id: bookId,
        seriesId,
        libraryId: asString(row.library_id),
        name: asString(row.book_name),
        title: asString(row.title) || asString(row.book_name),
        number: asString(row.number),
        numberSort: asNumber(row.number_sort),
        summary: asString(row.summary),
        releaseDate: asNullableString(row.release_date),
        pagesCount: Math.max(0, asNumber(row.page_count)),
        mediaType: asNullableString(row.media_type),
        mediaStatus: asString(row.media_status, 'UNKNOWN'),
        oneshot: asBool(row.oneshot),
        authors: authorsByBook.get(bookId) ?? [],
        tags: tagsByBook.get(bookId) ?? [],
        readProgress,
      });
      grouped.set(seriesId, list);
    }

    return grouped;
  }
}
