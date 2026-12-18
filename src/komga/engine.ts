import type {
  BookProgressSummary,
  CatalogSeriesDraft,
  ComicBook,
  ComicCollection,
  ComicPage,
  ComicSeries,
  KomgaLibraryState,
  LibraryFilterState,
  ReaderMode,
  ReadingDirection,
  ReadList,
  ReadProgress,
  ReadStatus,
  SeriesMetadataPatch,
  SeriesProgressSummary,
  SpreadSlot,
} from '@/komga/types';

/**
 * Natural alphanumeric filename comparator (`page2.jpg` < `page10.jpg`,
 * `ch01_p002.png` < `ch01_p010.png`, case-insensitive).
 */
export function naturalCompare(a: string, b: string): number {
  const tokenRegex = /(\d+|\D+)/g;
  const tokensA = a.toLowerCase().match(tokenRegex) ?? [];
  const tokensB = b.toLowerCase().match(tokenRegex) ?? [];
  const len = Math.min(tokensA.length, tokensB.length);

  for (let i = 0; i < len; i += 1) {
    const partA = tokensA[i];
    const partB = tokensB[i];
    if (partA === partB) continue;

    const isNumA = /^\d+$/.test(partA);
    const isNumB = /^\d+$/.test(partB);
    if (isNumA && isNumB) {
      const diff = Number(partA) - Number(partB);
      if (diff !== 0) return diff;
      // Tie-break on leading zero count so `01` vs `001` is deterministic
      if (partA.length !== partB.length) return partA.length - partB.length;
      continue;
    }

    const cmp = partA.localeCompare(partB);
    if (cmp !== 0) return cmp;
  }

  return tokensA.length - tokensB.length;
}

/**
 * Computes reader spread slots for Single Page, Double-Page Spread (LTR or RTL),
 * and Vertical Webtoon modes.
 *
 * In `double` mode:
 * - When `coverSinglePage` is true (default), page 1 is shown solo as a cover,
 *   then remaining pages pair up: [2,3], [4,5], ...
 * - In `LTR`, visual left-to-right display order is `[lowerPage, higherPage]`.
 * - In `RTL` (Manga), visual left-to-right display order is `[higherPage, lowerPage]`
 *   so the reader scans right-to-left naturally across the two-page spread.
 */
export function computeSpreads(
  pages: readonly ComicPage[],
  mode: ReaderMode,
  direction: ReadingDirection,
  coverSinglePage: boolean = true,
): readonly SpreadSlot[] {
  if (pages.length === 0) return [];

  if (mode === 'single' || mode === 'webtoon') {
    return pages.map((page, index) => ({
      index,
      pages: [page],
      primaryPageNumber: page.number,
      label: String(page.number),
    }));
  }

  const spreads: SpreadSlot[] = [];
  let cursor = 0;

  if (coverSinglePage && pages.length > 0) {
    const cover = pages[0];
    spreads.push({
      index: 0,
      pages: [cover],
      primaryPageNumber: cover.number,
      label: String(cover.number),
    });
    cursor = 1;
  }

  while (cursor < pages.length) {
    const first = pages[cursor];
    const second = pages[cursor + 1];
    if (!second) {
      spreads.push({
        index: spreads.length,
        pages: [first],
        primaryPageNumber: first.number,
        label: String(first.number),
      });
      cursor += 1;
    } else {
      const displayOrder = direction === 'RTL' ? [second, first] : [first, second];
      spreads.push({
        index: spreads.length,
        pages: displayOrder,
        primaryPageNumber: first.number,
        label: `${first.number}–${second.number}`,
      });
      cursor += 2;
    }
  }

  return spreads;
}

export function getSpreadIndexForPage(
  spreads: readonly SpreadSlot[],
  pageNumber: number,
): number {
  if (spreads.length === 0) return 0;
  const idx = spreads.findIndex((spread) =>
    spread.pages.some((p) => p.number === pageNumber),
  );
  if (idx >= 0) return idx;
  return Math.max(0, Math.min(spreads.length - 1, pageNumber - 1));
}

export function getBookProgress(
  book: ComicBook,
  progressByBookId: Readonly<Record<string, ReadProgress>>,
): BookProgressSummary {
  const totalPages = Math.max(1, book.pageCount || book.pages.length || 1);
  const rec = progressByBookId[book.id];
  if (!rec) {
    return {
      bookId: book.id,
      currentPage: 0,
      pageCount: totalPages,
      percent: 0,
      status: 'UNREAD',
      completed: false,
      lastReadAt: null,
    };
  }

  const clampedPage = Math.max(1, Math.min(totalPages, Math.floor(rec.page)));
  const completed = Boolean(rec.completed) || clampedPage >= totalPages;
  const percent = completed ? 100 : Math.min(99, Math.round((clampedPage / totalPages) * 100));
  const status: ReadStatus = completed ? 'READ' : clampedPage > 0 ? 'IN_PROGRESS' : 'UNREAD';

  return {
    bookId: book.id,
    currentPage: completed ? totalPages : clampedPage,
    pageCount: totalPages,
    percent,
    status,
    completed,
    lastReadAt: rec.lastReadAt,
  };
}

export function getSeriesProgress(
  series: ComicSeries,
  progressByBookId: Readonly<Record<string, ReadProgress>>,
): SeriesProgressSummary {
  const sortedBooks = [...series.books].sort((a, b) => a.number - b.number);
  let completedBooks = 0;
  let inProgressBooks = 0;
  let unreadBooks = 0;
  let totalPages = 0;
  let pagesRead = 0;
  let lastReadAt: string | null = null;
  let firstInProgressId: string | null = null;
  let firstUnreadId: string | null = null;

  for (const book of sortedBooks) {
    const bp = getBookProgress(book, progressByBookId);
    totalPages += bp.pageCount;
    pagesRead += bp.completed ? bp.pageCount : bp.currentPage;

    if (bp.status === 'READ') {
      completedBooks += 1;
    } else if (bp.status === 'IN_PROGRESS') {
      inProgressBooks += 1;
      if (!firstInProgressId) firstInProgressId = book.id;
    } else {
      unreadBooks += 1;
      if (!firstUnreadId) firstUnreadId = book.id;
    }

    if (bp.lastReadAt && (!lastReadAt || bp.lastReadAt > lastReadAt)) {
      lastReadAt = bp.lastReadAt;
    }
  }

  const totalBooks = sortedBooks.length;
  const percent =
    totalPages > 0
      ? completedBooks === totalBooks && totalBooks > 0
        ? 100
        : Math.round((pagesRead / totalPages) * 100)
      : 0;

  let status: ReadStatus = 'UNREAD';
  if (totalBooks > 0 && completedBooks === totalBooks) {
    status = 'READ';
  } else if (inProgressBooks > 0 || completedBooks > 0) {
    status = 'IN_PROGRESS';
  }

  const nextBookId =
    firstInProgressId ?? firstUnreadId ?? (sortedBooks.length > 0 ? sortedBooks[0].id : null);

  return {
    seriesId: series.id,
    totalBooks,
    completedBooks,
    inProgressBooks,
    unreadBooks,
    totalPages,
    pagesRead,
    percent,
    status,
    lastReadAt,
    nextBookId,
  };
}

export interface ContinueReadingEntry {
  readonly series: ComicSeries;
  readonly book: ComicBook;
  readonly progress: BookProgressSummary;
  readonly sortTimestamp: string;
  readonly reason: 'in-progress' | 'up-next';
}

/**
 * Returns books currently in progress (ordered by most recently read) followed
 * by the next unread issue of any series that has prior completed issues.
 */
export function getContinueReadingItems(
  state: KomgaLibraryState,
): readonly ContinueReadingEntry[] {
  const entries: ContinueReadingEntry[] = [];
  const includedBookIds = new Set<string>();

  for (const series of state.series) {
    const sortedBooks = [...series.books].sort((a, b) => a.number - b.number);
    let hasInProgress = false;
    let latestCompletedAt: string | null = null;
    let firstUnread: ComicBook | null = null;

    for (const book of sortedBooks) {
      const bp = getBookProgress(book, state.progressByBookId);
      if (bp.status === 'IN_PROGRESS') {
        hasInProgress = true;
        includedBookIds.add(book.id);
        entries.push({
          series,
          book,
          progress: bp,
          sortTimestamp: bp.lastReadAt ?? series.createdAt,
          reason: 'in-progress',
        });
      } else if (bp.status === 'READ') {
        if (bp.lastReadAt && (!latestCompletedAt || bp.lastReadAt > latestCompletedAt)) {
          latestCompletedAt = bp.lastReadAt;
        }
      } else if (!firstUnread) {
        firstUnread = book;
      }
    }

    if (!hasInProgress && latestCompletedAt && firstUnread && !includedBookIds.has(firstUnread.id)) {
      entries.push({
        series,
        book: firstUnread,
        progress: getBookProgress(firstUnread, state.progressByBookId),
        sortTimestamp: latestCompletedAt,
        reason: 'up-next',
      });
    }
  }

  return entries.sort((a, b) => b.sortTimestamp.localeCompare(a.sortTimestamp));
}

export function collectAllGenres(seriesList: readonly ComicSeries[]): readonly string[] {
  const set = new Set<string>();
  for (const s of seriesList) {
    for (const g of s.genres) {
      if (g.trim()) set.add(g.trim());
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function filterAndSortSeries(
  seriesList: readonly ComicSeries[],
  progressByBookId: Readonly<Record<string, ReadProgress>>,
  filters: LibraryFilterState,
): readonly ComicSeries[] {
  const query = filters.search.trim().toLowerCase();
  const genreNeedle = filters.genre.trim().toLowerCase();

  const filtered = seriesList.filter((series) => {
    if (filters.status !== 'ALL' && series.status !== filters.status) {
      return false;
    }

    if (genreNeedle && genreNeedle !== 'all') {
      const hasGenre = series.genres.some((g) => g.toLowerCase() === genreNeedle);
      if (!hasGenre) return false;
    }

    if (filters.readStatus !== 'ALL') {
      const sp = getSeriesProgress(series, progressByBookId);
      if (sp.status !== filters.readStatus) return false;
    }

    if (query) {
      const haystack = [
        series.title,
        series.publisher,
        series.writer,
        series.artist,
        series.summary,
        ...series.genres,
        ...series.tags,
        ...series.books.map((b) => `${b.numberLabel} ${b.title}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  const progressMap = new Map<string, SeriesProgressSummary>();
  for (const s of filtered) {
    progressMap.set(s.id, getSeriesProgress(s, progressByBookId));
  }

  return [...filtered].sort((a, b) => {
    if (filters.sort === 'recent') {
      const aTime = progressMap.get(a.id)?.lastReadAt ?? '';
      const bTime = progressMap.get(b.id)?.lastReadAt ?? '';
      if (aTime !== bTime) return bTime.localeCompare(aTime);
      return a.sortTitle.localeCompare(b.sortTitle);
    }
    if (filters.sort === 'progress') {
      const aPct = progressMap.get(a.id)?.percent ?? 0;
      const bPct = progressMap.get(b.id)?.percent ?? 0;
      if (aPct !== bPct) return bPct - aPct;
      return a.sortTitle.localeCompare(b.sortTitle);
    }
    if (filters.sort === 'year') {
      if (a.year !== b.year) return b.year - a.year;
      return a.sortTitle.localeCompare(b.sortTitle);
    }
    return a.sortTitle.localeCompare(b.sortTitle);
  });
}

export function findBookAndSeries(
  state: KomgaLibraryState,
  bookId: string,
): { readonly series: ComicSeries; readonly book: ComicBook } | null {
  for (const series of state.series) {
    const book = series.books.find((b) => b.id === bookId);
    if (book) return { series, book };
  }
  return null;
}

export function markBookProgress(
  state: KomgaLibraryState,
  bookId: string,
  page: number,
  explicitCompleted?: boolean,
  nowIso: string = new Date().toISOString(),
): KomgaLibraryState {
  const located = findBookAndSeries(state, bookId);
  if (!located) return state;
  const totalPages = Math.max(1, located.book.pageCount || located.book.pages.length || 1);
  const clamped = Math.max(1, Math.min(totalPages, Math.floor(page)));
  const completed =
    typeof explicitCompleted === 'boolean' ? explicitCompleted : clamped >= totalPages;

  return {
    ...state,
    progressByBookId: {
      ...state.progressByBookId,
      [bookId]: {
        bookId,
        page: completed ? totalPages : clamped,
        completed,
        lastReadAt: nowIso,
      },
    },
  };
}

export function setBookReadStatus(
  state: KomgaLibraryState,
  bookId: string,
  completed: boolean,
  nowIso: string = new Date().toISOString(),
): KomgaLibraryState {
  const located = findBookAndSeries(state, bookId);
  if (!located) return state;

  if (!completed) {
    const nextProgress = { ...state.progressByBookId };
    delete nextProgress[bookId];
    return { ...state, progressByBookId: nextProgress };
  }

  const totalPages = Math.max(1, located.book.pageCount || located.book.pages.length || 1);
  return {
    ...state,
    progressByBookId: {
      ...state.progressByBookId,
      [bookId]: {
        bookId,
        page: totalPages,
        completed: true,
        lastReadAt: nowIso,
      },
    },
  };
}

export function updateSeriesMetadata(
  state: KomgaLibraryState,
  seriesId: string,
  patch: SeriesMetadataPatch,
): KomgaLibraryState {
  return {
    ...state,
    series: state.series.map((series) => {
      if (series.id !== seriesId) return series;
      const nextTitle = patch.title?.trim() || series.title;
      return {
        ...series,
        title: nextTitle,
        sortTitle: nextTitle.replace(/^(the|a|an)\s+/i, '').trim() || nextTitle,
        publisher: patch.publisher !== undefined ? patch.publisher.trim() : series.publisher,
        writer: patch.writer !== undefined ? patch.writer.trim() : series.writer,
        artist: patch.artist !== undefined ? patch.artist.trim() : series.artist,
        status: patch.status ?? series.status,
        readingDirection: patch.readingDirection ?? series.readingDirection,
        language: patch.language !== undefined ? patch.language.trim() : series.language,
        year:
          typeof patch.year === 'number' && Number.isFinite(patch.year)
            ? Math.round(patch.year)
            : series.year,
        genres: patch.genres ? [...patch.genres] : series.genres,
        tags: patch.tags ? [...patch.tags] : series.tags,
        summary: patch.summary !== undefined ? patch.summary.trim() : series.summary,
      };
    }),
  };
}

export function createSeriesFromCatalogDraft(
  draft: CatalogSeriesDraft,
  nowIso: string = new Date().toISOString(),
): ComicSeries {
  const slug =
    draft.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32) || 'series';
  const id = `series-${slug}-${Date.now().toString(36)}`;
  const rawIssues =
    draft.issues.length > 0
      ? draft.issues
      : [
          {
            number: 1,
            numberLabel: draft.readingDirection === 'RTL' ? 'Vol. 1' : 'Issue #01',
            title: `${draft.title} — Opening Volume`,
            summary: draft.spoilerFreeSynopsis,
            pageCount: 4,
          },
        ];

  const books: ComicBook[] = rawIssues.map((issue, idx) => {
    const bookId = `${id}-book-${idx + 1}`;
    const count = Math.max(3, Math.min(6, issue.pageCount || 4));
    const pages: ComicPage[] = Array.from({ length: count }, (_, pIdx) => ({
      id: `${bookId}-p${pIdx + 1}`,
      number: pIdx + 1,
      filename: `page_${String(pIdx + 1).padStart(3, '0')}.svg`,
      title: `Page ${pIdx + 1}`,
      width: 760,
      height: 1100,
      artKey: `dynamic-page:${bookId}:${pIdx + 1}`,
    }));
    return {
      id: bookId,
      seriesId: id,
      number: issue.number || idx + 1,
      numberLabel:
        issue.numberLabel?.trim() ||
        (draft.readingDirection === 'RTL'
          ? `Vol. ${idx + 1}`
          : `Issue #${String(idx + 1).padStart(2, '0')}`),
      title: issue.title?.trim() || `${draft.title} #${idx + 1}`,
      releaseDate: `${draft.year || new Date().getFullYear()}-01-01`,
      summary: issue.summary?.trim() || draft.spoilerFreeSynopsis,
      pageCount: pages.length,
      pages,
      coverArtKey: `dynamic-cover:${id}`,
      sourceFormat: 'CATALOG',
      fileSizeLabel: `${pages.length} preview plates`,
    };
  });

  const cleanTitle = draft.title.trim() || 'Untitled Series';
  return {
    id,
    title: cleanTitle,
    sortTitle: cleanTitle.replace(/^(the|a|an)\s+/i, '').trim() || cleanTitle,
    publisher: draft.publisher.trim() || 'Independent Press',
    writer: draft.writer.trim() || 'Unknown',
    artist: draft.artist.trim() || draft.writer.trim() || 'Unknown',
    status: draft.status,
    readingDirection: draft.readingDirection,
    language: draft.language.trim() || 'en',
    year: draft.year || new Date().getFullYear(),
    genres: draft.genres.length > 0 ? [...draft.genres] : ['Comics'],
    tags: draft.tags.length > 0 ? [...draft.tags] : ['cataloged'],
    summary: draft.spoilerFreeSynopsis.trim(),
    coverArtKey: `dynamic-cover:${id}`,
    books,
    createdAt: nowIso,
  };
}

export function addCollection(
  state: KomgaLibraryState,
  name: string,
  description: string,
  seriesIds: readonly string[],
): KomgaLibraryState {
  const cleanName = name.trim();
  if (!cleanName) return state;
  const col: ComicCollection = {
    id: `col-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    description: description.trim(),
    seriesIds: [...new Set(seriesIds)],
  };
  return {
    ...state,
    collections: [...state.collections, col],
  };
}

export function toggleSeriesInCollection(
  state: KomgaLibraryState,
  collectionId: string,
  seriesId: string,
): KomgaLibraryState {
  return {
    ...state,
    collections: state.collections.map((col) => {
      if (col.id !== collectionId) return col;
      const exists = col.seriesIds.includes(seriesId);
      return {
        ...col,
        seriesIds: exists
          ? col.seriesIds.filter((id) => id !== seriesId)
          : [...col.seriesIds, seriesId],
      };
    }),
  };
}

export function deleteCollection(
  state: KomgaLibraryState,
  collectionId: string,
): KomgaLibraryState {
  return {
    ...state,
    collections: state.collections.filter((c) => c.id !== collectionId),
  };
}

export function addReadList(
  state: KomgaLibraryState,
  name: string,
  description: string,
  bookIds: readonly string[],
): KomgaLibraryState {
  const cleanName = name.trim();
  if (!cleanName) return state;
  const rl: ReadList = {
    id: `rl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    description: description.trim(),
    bookIds: [...new Set(bookIds)],
    ordered: true,
  };
  return {
    ...state,
    readLists: [rl, ...state.readLists],
  };
}

export function moveReadListBook(
  state: KomgaLibraryState,
  readListId: string,
  bookId: string,
  delta: -1 | 1,
): KomgaLibraryState {
  return {
    ...state,
    readLists: state.readLists.map((rl) => {
      if (rl.id !== readListId) return rl;
      const idx = rl.bookIds.indexOf(bookId);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= rl.bookIds.length) return rl;
      const copy = [...rl.bookIds];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      return { ...rl, bookIds: copy };
    }),
  };
}

export function removeBookFromReadList(
  state: KomgaLibraryState,
  readListId: string,
  bookId: string,
): KomgaLibraryState {
  return {
    ...state,
    readLists: state.readLists.map((rl) =>
      rl.id === readListId
        ? { ...rl, bookIds: rl.bookIds.filter((id) => id !== bookId) }
        : rl,
    ),
  };
}

export function deleteReadList(
  state: KomgaLibraryState,
  readListId: string,
): KomgaLibraryState {
  return {
    ...state,
    readLists: state.readLists.filter((rl) => rl.id !== readListId),
  };
}
