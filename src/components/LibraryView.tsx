import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Clock,
  FolderHeart,
  FolderUp,
  ListOrdered,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { SeriesCard } from '@/components/SeriesCard';
import { resolveArtDataUrl } from '@/komga/comicArt';
import {
  collectAllGenres,
  filterAndSortSeries,
  findBookAndSeries,
  getBookProgress,
  getContinueReadingItems,
  getSeriesProgress,
} from '@/komga/engine';
import type {
  KomgaLibraryState,
  LibraryFilterState,
  LibraryShelf,
  LibrarySort,
  ReadStatus,
  SeriesStatus,
} from '@/komga/types';

interface LibraryViewProps {
  readonly shelf: LibraryShelf;
  readonly state: KomgaLibraryState;
  readonly filters: LibraryFilterState;
  readonly onChangeFilters: (next: Partial<LibraryFilterState>) => void;
  readonly onResetFilters: () => void;
  readonly onOpenSeries: (seriesId: string) => void;
  readonly onOpenBook: (seriesId: string, bookId: string) => void;
  readonly onOpenImport: () => void;
  readonly onCreateCollection: (name: string, description: string, seriesIds: string[]) => void;
  readonly onDeleteCollection: (collectionId: string) => void;
  readonly onCreateReadList: (name: string, description: string, bookIds: string[]) => void;
  readonly onMoveReadListBook: (readListId: string, bookId: string, delta: -1 | 1) => void;
  readonly onRemoveReadListBook: (readListId: string, bookId: string) => void;
  readonly onDeleteReadList: (readListId: string) => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  shelf,
  state,
  filters,
  onChangeFilters,
  onResetFilters,
  onOpenSeries,
  onOpenBook,
  onOpenImport,
  onCreateCollection,
  onDeleteCollection,
  onCreateReadList,
  onMoveReadListBook,
  onRemoveReadListBook,
  onDeleteReadList,
}) => {
  const [newColOpen, setNewColOpen] = useState(false);
  const [colName, setColName] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colSeriesIds, setColSeriesIds] = useState<string[]>([]);

  const [newRlOpen, setNewRlOpen] = useState(false);
  const [rlName, setRlName] = useState('');
  const [rlDesc, setRlDesc] = useState('');
  const [rlBookIds, setRlBookIds] = useState<string[]>([]);

  const allGenres = useMemo(() => collectAllGenres(state.series), [state.series]);
  const filteredSeries = useMemo(
    () => filterAndSortSeries(state.series, state.progressByBookId, filters),
    [state.series, state.progressByBookId, filters],
  );
  const continueItems = useMemo(() => getContinueReadingItems(state), [state]);

  const featuredResume = useMemo(() => {
    if (continueItems.length > 0) return continueItems[0];
    const firstSeries = state.series[0];
    const firstBook = firstSeries?.books[0];
    if (!firstSeries || !firstBook) return null;
    return {
      series: firstSeries,
      book: firstBook,
      progress: getBookProgress(firstBook, state.progressByBookId),
      sortTimestamp: firstSeries.createdAt,
      reason: 'up-next' as const,
    };
  }, [continueItems, state.series, state.progressByBookId]);

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.genre !== 'ALL' ||
    filters.status !== 'ALL' ||
    filters.readStatus !== 'ALL';

  const allBooksFlat = useMemo(
    () =>
      state.series.flatMap((s) =>
        s.books.map((b) => ({
          id: b.id,
          label: `${s.title} · ${b.numberLabel}: ${b.title}`,
        })),
      ),
    [state.series],
  );

  // === SHELF 1: ALL SERIES ===
  if (shelf === 'library') {
    return (
      <div className="space-y-6" data-testid="komga-shelf-library">
        {/* Compact Continue Reading Quick-Resume Banner */}
        {featuredResume && (
          <section className="km-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <img
                src={
                  featuredResume.book.coverDataUrl ??
                  resolveArtDataUrl(
                    featuredResume.book.coverArtKey ?? featuredResume.series.coverArtKey,
                    {
                      title: featuredResume.series.title,
                      subtitle: featuredResume.book.title,
                      direction: featuredResume.series.readingDirection,
                    },
                  )
                }
                alt={`${featuredResume.series.title} cover`}
                className="h-20 w-14 shrink-0 rounded-lg border object-cover shadow-sm"
                style={{ borderColor: 'var(--border-card)' }}
              />
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className="rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--km-gold-soft)',
                      color: 'var(--km-secondary)',
                    }}
                  >
                    {featuredResume.progress.status === 'IN_PROGRESS'
                      ? 'Continue Reading'
                      : 'Ready to Read'}
                  </span>
                  <span
                    className="text-[11px] font-bold uppercase"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {featuredResume.series.readingDirection}
                  </span>
                </div>
                <h2 className="truncate text-base font-black">
                  {featuredResume.series.title}{' '}
                  <span style={{ color: 'var(--km-primary)' }}>
                    · {featuredResume.book.numberLabel}
                  </span>
                </h2>
                <div className="flex items-center gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span className="truncate">{featuredResume.book.title}</span>
                  <span className="shrink-0 font-bold tabular-nums">
                    {featuredResume.progress.status === 'IN_PROGRESS'
                      ? `Page ${featuredResume.progress.currentPage} / ${featuredResume.progress.pageCount}`
                      : `${featuredResume.book.pageCount} pages`}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                data-testid="komga-open-reader-btn"
                onClick={() => onOpenBook(featuredResume.series.id, featuredResume.book.id)}
                className="km-btn-primary inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold cursor-pointer shadow-sm"
              >
                <BookOpen className="h-4 w-4" />
                {featuredResume.progress.status === 'IN_PROGRESS'
                  ? `Resume Page ${featuredResume.progress.currentPage}`
                  : 'Open Reader'}
              </button>
              <button
                type="button"
                onClick={onOpenImport}
                className="km-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold cursor-pointer"
              >
                <FolderUp className="h-4 w-4" />
                Import .CBZ
              </button>
            </div>
          </section>
        )}

        {/* Search & Filter Toolbar */}
        <section className="km-card rounded-2xl p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-col lg:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="search"
                data-testid="komga-search-input"
                value={filters.search}
                onChange={(e) => onChangeFilters({ search: e.target.value })}
                placeholder="Search series, writer, artist, publisher, genre, or tag..."
                className="km-input w-full rounded-xl py-2 pl-9 pr-3 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by genre"
                value={filters.genre}
                onChange={(e) => onChangeFilters({ genre: e.target.value })}
                className="km-input rounded-xl px-3 py-2 text-xs font-semibold"
              >
                <option value="ALL">All Genres</option>
                {allGenres.map((genre) => (
                  <option key={genre} value={genre}>
                    {genre}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by publication status"
                value={filters.status}
                onChange={(e) =>
                  onChangeFilters({ status: e.target.value as 'ALL' | SeriesStatus })
                }
                className="km-input rounded-xl px-3 py-2 text-xs font-semibold"
              >
                <option value="ALL">All Status</option>
                <option value="ONGOING">Ongoing</option>
                <option value="COMPLETED">Completed</option>
                <option value="HIATUS">Hiatus</option>
              </select>

              <select
                aria-label="Filter by read status"
                value={filters.readStatus}
                onChange={(e) =>
                  onChangeFilters({ readStatus: e.target.value as 'ALL' | ReadStatus })
                }
                className="km-input rounded-xl px-3 py-2 text-xs font-semibold"
              >
                <option value="ALL">Any Progress</option>
                <option value="UNREAD">Unread</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="READ">Read</option>
              </select>

              <select
                aria-label="Sort series"
                value={filters.sort}
                onChange={(e) => onChangeFilters({ sort: e.target.value as LibrarySort })}
                className="km-input rounded-xl px-3 py-2 text-xs font-semibold"
              >
                <option value="title">Sort: Title A–Z</option>
                <option value="recent">Sort: Recently Read</option>
                <option value="progress">Sort: Progress</option>
                <option value="year">Sort: Release Year</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="km-btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Series Cover Grid */}
        {filteredSeries.length === 0 ? (
          <div className="km-card rounded-2xl p-10 text-center space-y-3">
            <p className="text-sm font-bold">No matching comic or manga series found.</p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Adjust your search filters or import a local `.cbz` archive to expand your shelf.
            </p>
            <div className="flex justify-center gap-2 pt-1">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="km-btn-secondary rounded-lg px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
              <button
                type="button"
                onClick={onOpenImport}
                className="km-btn-primary rounded-lg px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Import .CBZ / Images
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {filteredSeries.map((series, idx) => (
              <SeriesCard
                key={series.id}
                series={series}
                progress={getSeriesProgress(series, state.progressByBookId)}
                isPrimaryQuickRead={idx === 0}
                onOpenSeries={onOpenSeries}
                onQuickRead={onOpenBook}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // === SHELF 2: CONTINUE READING ===
  if (shelf === 'continue') {
    return (
      <div className="space-y-5" data-testid="komga-shelf-continue">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-black tracking-tight flex items-center gap-2">
              <Clock className="h-5 w-5" style={{ color: 'var(--km-primary)' }} />
              Continue Reading
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Resume in-progress volumes and pick up the next issue in active series.
            </p>
          </div>
        </div>

        {continueItems.length === 0 ? (
          <div className="km-card rounded-2xl p-10 text-center space-y-2">
            <p className="text-sm font-bold">You are all caught up!</p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Open any issue from All Series and your page progress will automatically appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {continueItems.map((entry, idx) => {
              const cover =
                entry.book.coverDataUrl ??
                resolveArtDataUrl(entry.book.coverArtKey ?? entry.series.coverArtKey, {
                  title: entry.series.title,
                  subtitle: entry.book.title,
                  direction: entry.series.readingDirection,
                });

              return (
                <div key={entry.book.id} className="km-card rounded-2xl p-4 flex gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenBook(entry.series.id, entry.book.id)}
                    className="relative h-36 w-24 shrink-0 overflow-hidden rounded-xl border cursor-pointer"
                    style={{ borderColor: 'var(--border-card)' }}
                  >
                    <img
                      src={cover}
                      alt={`${entry.series.title} ${entry.book.numberLabel}`}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/55">
                      <div
                        className="h-full"
                        style={{ width: `${entry.progress.percent}%`, backgroundColor: '#fec000' }}
                      />
                    </div>
                  </button>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="rounded px-2 py-0.5 text-[10px] font-extrabold uppercase"
                          style={{
                            backgroundColor:
                              entry.reason === 'in-progress'
                                ? 'var(--km-gold-soft)'
                                : 'var(--km-primary-soft)',
                            color:
                              entry.reason === 'in-progress'
                                ? 'var(--km-secondary)'
                                : 'var(--km-primary)',
                          }}
                        >
                          {entry.reason === 'in-progress' ? 'In Progress' : 'Up Next'}
                        </span>
                        <span
                          className="text-[11px] font-bold"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {entry.series.readingDirection}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenSeries(entry.series.id)}
                        className="mt-1 block truncate text-left text-base font-black hover:underline cursor-pointer"
                      >
                        {entry.series.title}
                      </button>
                      <p className="text-xs font-semibold" style={{ color: 'var(--km-primary)' }}>
                        {entry.book.numberLabel} · {entry.book.title}
                      </p>
                      <p
                        className="mt-1 text-xs tabular-nums"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {entry.progress.status === 'IN_PROGRESS'
                          ? `Page ${entry.progress.currentPage} of ${entry.progress.pageCount} (${entry.progress.percent}%)`
                          : `${entry.book.pageCount} pages · Unread`}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid={idx === 0 ? 'komga-open-reader-btn' : undefined}
                        onClick={() => onOpenBook(entry.series.id, entry.book.id)}
                        className="km-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        {entry.progress.status === 'IN_PROGRESS' ? 'Resume Reading' : 'Start Issue'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSeries(entry.series.id)}
                        className="km-btn-secondary rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
                      >
                        Series Detail
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // === SHELF 3: COLLECTIONS ===
  if (shelf === 'collections') {
    const handleCreateCol = (e: React.FormEvent) => {
      e.preventDefault();
      if (!colName.trim()) return;
      onCreateCollection(colName, colDesc, colSeriesIds);
      setColName('');
      setColDesc('');
      setColSeriesIds([]);
      setNewColOpen(false);
    };

    return (
      <div className="space-y-5" data-testid="komga-shelf-collections">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black tracking-tight flex items-center gap-2">
              <FolderHeart className="h-5 w-5" style={{ color: 'var(--km-primary)' }} />
              Collections ({state.collections.length})
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Group favorite comic and manga series into curated thematic shelves.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNewColOpen((prev) => !prev)}
            className="km-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Collection
          </button>
        </div>

        {newColOpen && (
          <form onSubmit={handleCreateCol} className="km-card rounded-2xl p-5 space-y-3.5 text-xs">
            <h2 className="text-sm font-extrabold">Create Collection</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold">Collection Name</span>
                <input
                  type="text"
                  required
                  value={colName}
                  onChange={(e) => setColName(e.target.value)}
                  placeholder="e.g. Cyberpunk Classics"
                  className="km-input w-full rounded-lg px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold">Description</span>
                <input
                  type="text"
                  value={colDesc}
                  onChange={(e) => setColDesc(e.target.value)}
                  placeholder="Optional shelf description"
                  className="km-input w-full rounded-lg px-3 py-2"
                />
              </label>
            </div>
            <div className="space-y-1.5">
              <span className="font-bold">Select Series</span>
              <div className="flex flex-wrap gap-2">
                {state.series.map((s) => {
                  const selected = colSeriesIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        setColSeriesIds((prev) =>
                          prev.includes(s.id)
                            ? prev.filter((id) => id !== s.id)
                            : [...prev, s.id],
                        )
                      }
                      className="rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer"
                      style={
                        selected
                          ? {
                              backgroundColor: 'var(--km-primary-soft)',
                              borderColor: 'var(--km-primary)',
                              color: 'var(--km-primary)',
                            }
                          : {
                              borderColor: 'var(--border-input)',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      {s.title}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewColOpen(false)}
                className="km-btn-secondary rounded-lg px-3.5 py-1.5 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="km-btn-primary rounded-lg px-4 py-1.5 font-bold cursor-pointer"
              >
                Create Collection
              </button>
            </div>
          </form>
        )}

        <div className="space-y-5">
          {state.collections.map((col) => {
            const members = state.series.filter((s) => col.seriesIds.includes(s.id));
            return (
              <section key={col.id} className="km-card rounded-2xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-black">{col.name}</h2>
                    {col.description && (
                      <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                        {col.description}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                      style={{
                        backgroundColor: 'var(--km-primary-soft)',
                        color: 'var(--km-primary)',
                      }}
                    >
                      {members.length} {members.length === 1 ? 'series' : 'series'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteCollection(col.id)}
                      className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                      aria-label={`Delete collection ${col.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {members.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    No series assigned yet. Open any Series Detail page to assign it here.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {members.map((s) => (
                      <SeriesCard
                        key={s.id}
                        series={s}
                        progress={getSeriesProgress(s, state.progressByBookId)}
                        onOpenSeries={onOpenSeries}
                        onQuickRead={onOpenBook}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    );
  }

  // === SHELF 4: READ LISTS ===
  const handleCreateRl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rlName.trim()) return;
    onCreateReadList(rlName, rlDesc, rlBookIds);
    setRlName('');
    setRlDesc('');
    setRlBookIds([]);
    setNewRlOpen(false);
  };

  let assignedPrimaryReadBtn = false;

  return (
    <div className="space-y-5" data-testid="komga-shelf-readlists">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black tracking-tight flex items-center gap-2">
            <ListOrdered className="h-5 w-5" style={{ color: 'var(--km-primary)' }} />
            Read Lists ({state.readLists.length})
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Ordered cross-series reading queues, event arcs, and AI-curated binge playlists.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setNewRlOpen((prev) => !prev)}
          className="km-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          New Read List
        </button>
      </div>

      {newRlOpen && (
        <form onSubmit={handleCreateRl} className="km-card rounded-2xl p-5 space-y-3.5 text-xs">
          <h2 className="text-sm font-extrabold">Create Ordered Read List</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-bold">Read List Name</span>
              <input
                type="text"
                required
                value={rlName}
                onChange={(e) => setRlName(e.target.value)}
                placeholder="e.g. Rainy Sunday Marathon"
                className="km-input w-full rounded-lg px-3 py-2"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">Description</span>
              <input
                type="text"
                value={rlDesc}
                onChange={(e) => setRlDesc(e.target.value)}
                placeholder="Optional arc notes"
                className="km-input w-full rounded-lg px-3 py-2"
              />
            </label>
          </div>
          <div className="space-y-1.5">
            <span className="font-bold">Pick Issues in Order</span>
            <div className="flex flex-wrap gap-1.5">
              {allBooksFlat.map((item) => {
                const idx = rlBookIds.indexOf(item.id);
                const selected = idx >= 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setRlBookIds((prev) =>
                        prev.includes(item.id)
                          ? prev.filter((id) => id !== item.id)
                          : [...prev, item.id],
                      )
                    }
                    className="rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer"
                    style={
                      selected
                        ? {
                            backgroundColor: 'var(--km-primary-soft)',
                            borderColor: 'var(--km-primary)',
                            color: 'var(--km-primary)',
                          }
                        : {
                            borderColor: 'var(--border-input)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    {selected ? `#${idx + 1} ` : ''}
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewRlOpen(false)}
              className="km-btn-secondary rounded-lg px-3.5 py-1.5 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="km-btn-primary rounded-lg px-4 py-1.5 font-bold cursor-pointer"
            >
              Save Read List
            </button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {state.readLists.map((rl) => {
          const resolved = rl.bookIds
            .map((id) => findBookAndSeries(state, id))
            .filter((x): x is NonNullable<typeof x> => Boolean(x));
          const completedCount = resolved.filter(
            ({ book }) => getBookProgress(book, state.progressByBookId).completed,
          ).length;

          return (
            <section key={rl.id} className="km-card rounded-2xl p-5 space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-black">{rl.name}</h2>
                  {rl.description && (
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {rl.description}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: 'var(--km-gold-soft)',
                      color: 'var(--km-secondary)',
                    }}
                  >
                    {completedCount} / {resolved.length} read
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteReadList(rl.id)}
                    className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label={`Delete read list ${rl.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="divide-y" style={{ borderColor: 'var(--border-card)' }}>
                {resolved.map(({ series, book }, idx) => {
                  const bp = getBookProgress(book, state.progressByBookId);
                  const isFirstGlobal = !assignedPrimaryReadBtn;
                  if (isFirstGlobal) assignedPrimaryReadBtn = true;

                  return (
                    <div
                      key={book.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-black tabular-nums"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-extrabold">
                            {series.title}{' '}
                            <span style={{ color: 'var(--km-primary)' }}>· {book.numberLabel}</span>
                          </div>
                          <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {book.title} ·{' '}
                            {bp.completed
                              ? 'Completed'
                              : bp.status === 'IN_PROGRESS'
                                ? `Page ${bp.currentPage}/${bp.pageCount}`
                                : `${bp.pageCount} pages`}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => onMoveReadListBook(rl.id, book.id, -1)}
                          className="km-btn-secondary rounded-md p-1 disabled:opacity-35 cursor-pointer"
                          aria-label="Move up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === resolved.length - 1}
                          onClick={() => onMoveReadListBook(rl.id, book.id, 1)}
                          className="km-btn-secondary rounded-md p-1 disabled:opacity-35 cursor-pointer"
                          aria-label="Move down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveReadListBook(rl.id, book.id)}
                          className="km-btn-secondary rounded-md p-1 cursor-pointer"
                          aria-label={`Remove ${book.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          data-testid={isFirstGlobal ? 'komga-open-reader-btn' : undefined}
                          onClick={() => onOpenBook(series.id, book.id)}
                          className="km-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          Read
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
