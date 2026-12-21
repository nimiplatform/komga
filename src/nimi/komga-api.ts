export interface KomgaAuthorView {
  readonly name: string;
  readonly role: string;
}

export interface KomgaBookReadProgressView {
  readonly page: number;
  readonly completed: boolean;
  readonly readDate: string | null;
  readonly lastModifiedDate: string | null;
}

export interface KomgaBookView {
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
  readonly authors: readonly KomgaAuthorView[];
  readonly tags: readonly string[];
  readonly readProgress: KomgaBookReadProgressView | null;
}

export interface KomgaSeriesView {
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
  readonly authors: readonly KomgaAuthorView[];
  readonly books: readonly KomgaBookView[];
}

export interface KomgaLibraryView {
  readonly id: string;
  readonly name: string;
  readonly root: string;
  readonly lastModifiedDate: string | null;
}

export interface KomgaCollectionView {
  readonly id: string;
  readonly name: string;
  readonly ordered: boolean;
  readonly seriesIds: readonly string[];
}

export interface KomgaReadListView {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly ordered: boolean;
  readonly bookIds: readonly string[];
}

export interface KomgaRuntimeInfoResponse {
  readonly ok: boolean;
  readonly appUrl?: string;
  readonly origin?: string;
  readonly port?: number;
  readonly dataDir?: string;
  readonly isClaimed?: boolean;
  readonly error?: string;
  readonly errorCode?: string;
  readonly fatal?: boolean;
}

export interface KomgaLibrarySnapshotResponse {
  readonly ok: boolean;
  readonly claimed?: boolean;
  readonly dataDir?: string;
  readonly libraries?: readonly KomgaLibraryView[];
  readonly series?: readonly KomgaSeriesView[];
  readonly collections?: readonly KomgaCollectionView[];
  readonly readLists?: readonly KomgaReadListView[];
  readonly error?: string;
}

export async function fetchKomgaRuntimeInfo(
  fetchImpl: typeof fetch = fetch,
): Promise<KomgaRuntimeInfoResponse> {
  const response = await fetchImpl('/api/nimi-komga/runtime-info', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return (await response.json()) as KomgaRuntimeInfoResponse;
}

export async function fetchKomgaLibrarySnapshot(
  fetchImpl: typeof fetch = fetch,
): Promise<KomgaLibrarySnapshotResponse> {
  const response = await fetchImpl('/api/nimi-komga/library-snapshot', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return (await response.json()) as KomgaLibrarySnapshotResponse;
}

export async function openKomgaDataDir(
  fetchImpl: typeof fetch = fetch,
): Promise<{ readonly ok: boolean; readonly dataDir?: string; readonly error?: string }> {
  const response = await fetchImpl('/api/nimi-komga/open-data-dir', {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });
  return (await response.json()) as { readonly ok: boolean; readonly dataDir?: string; readonly error?: string };
}
