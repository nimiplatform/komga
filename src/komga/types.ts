export type ReadingDirection = 'LTR' | 'RTL' | 'VERTICAL';
export type SeriesStatus = 'ONGOING' | 'COMPLETED' | 'HIATUS';
export type ReadStatus = 'UNREAD' | 'IN_PROGRESS' | 'READ';
export type ReaderMode = 'single' | 'double' | 'webtoon';
export type ZoomFit = 'fit-height' | 'fit-width' | 'original';
export type ReaderBackground = 'black' | 'slate' | 'paper';
export type LibraryShelf = 'library' | 'continue' | 'collections' | 'readlists';
export type LibrarySort = 'title' | 'recent' | 'progress' | 'year';

export interface ComicPage {
  readonly id: string;
  readonly number: number; // 1-based
  readonly filename: string;
  readonly title?: string;
  readonly width: number;
  readonly height: number;
  /** Deterministic starter / catalog art key rendered by comicArt.ts */
  readonly artKey?: string;
  /** Imported local image data URL (from CBZ or file picker) */
  readonly imageDataUrl?: string;
}

export interface ComicBook {
  readonly id: string;
  readonly seriesId: string;
  readonly number: number;
  readonly numberLabel: string;
  readonly title: string;
  readonly releaseDate: string;
  readonly summary: string;
  readonly pageCount: number;
  readonly pages: readonly ComicPage[];
  readonly coverArtKey?: string;
  readonly coverDataUrl?: string;
  readonly sourceFormat: 'STARTER' | 'CBZ' | 'IMAGES' | 'CATALOG';
  readonly fileSizeLabel?: string;
}

export interface ComicSeries {
  readonly id: string;
  readonly title: string;
  readonly sortTitle: string;
  readonly publisher: string;
  readonly writer: string;
  readonly artist: string;
  readonly status: SeriesStatus;
  readonly readingDirection: ReadingDirection;
  readonly language: string;
  readonly year: number;
  readonly genres: readonly string[];
  readonly tags: readonly string[];
  readonly summary: string;
  readonly coverArtKey?: string;
  readonly coverDataUrl?: string;
  readonly books: readonly ComicBook[];
  readonly createdAt: string;
}

export interface ComicCollection {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly seriesIds: readonly string[];
}

export interface ReadList {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly bookIds: readonly string[];
  readonly ordered: boolean;
}

export interface ReadProgress {
  readonly bookId: string;
  readonly page: number; // 1-based current page
  readonly completed: boolean;
  readonly lastReadAt: string;
}

export interface ReaderPreferences {
  readonly mode: ReaderMode;
  readonly fit: ZoomFit;
  readonly background: ReaderBackground;
  readonly coverSinglePage: boolean;
  readonly showPageNumbers: boolean;
}

export interface KomgaLibraryState {
  readonly version: number;
  readonly series: readonly ComicSeries[];
  readonly collections: readonly ComicCollection[];
  readonly readLists: readonly ReadList[];
  readonly progressByBookId: Readonly<Record<string, ReadProgress>>;
  readonly readerPrefs: ReaderPreferences;
}

export interface BookProgressSummary {
  readonly bookId: string;
  readonly currentPage: number;
  readonly pageCount: number;
  readonly percent: number;
  readonly status: ReadStatus;
  readonly completed: boolean;
  readonly lastReadAt: string | null;
}

export interface SeriesProgressSummary {
  readonly seriesId: string;
  readonly totalBooks: number;
  readonly completedBooks: number;
  readonly inProgressBooks: number;
  readonly unreadBooks: number;
  readonly totalPages: number;
  readonly pagesRead: number;
  readonly percent: number;
  readonly status: ReadStatus;
  readonly lastReadAt: string | null;
  readonly nextBookId: string | null;
}

export interface SpreadSlot {
  readonly index: number;
  /** Left-to-right display order on screen. For RTL double spreads, [0] is the higher page number and [1] is the lower page number. */
  readonly pages: readonly ComicPage[];
  /** Primary (earliest logical) 1-based page number of this spread */
  readonly primaryPageNumber: number;
  /** Logical range label e.g. "2–3" or "1" */
  readonly label: string;
}

export interface LibraryFilterState {
  readonly search: string;
  readonly genre: string;
  readonly status: 'ALL' | SeriesStatus;
  readonly readStatus: 'ALL' | ReadStatus;
  readonly sort: LibrarySort;
}

export interface SeriesMetadataPatch {
  readonly title?: string;
  readonly publisher?: string;
  readonly writer?: string;
  readonly artist?: string;
  readonly status?: SeriesStatus;
  readonly readingDirection?: ReadingDirection;
  readonly language?: string;
  readonly year?: number;
  readonly genres?: readonly string[];
  readonly tags?: readonly string[];
  readonly summary?: string;
}

export interface CatalogIssueDraft {
  readonly number: number;
  readonly numberLabel: string;
  readonly title: string;
  readonly summary: string;
  readonly pageCount: number;
}

export interface CatalogSeriesDraft {
  readonly title: string;
  readonly publisher: string;
  readonly writer: string;
  readonly artist: string;
  readonly status: SeriesStatus;
  readonly readingDirection: ReadingDirection;
  readonly year: number;
  readonly language: string;
  readonly genres: readonly string[];
  readonly tags: readonly string[];
  readonly spoilerFreeSynopsis: string;
  readonly recapHighlights: readonly string[];
  readonly issues: readonly CatalogIssueDraft[];
}

export interface CuratedReadListDraft {
  readonly name: string;
  readonly theme: string;
  readonly rationale: string;
  readonly bookIds: readonly string[];
  readonly bookLabels: readonly string[];
}
