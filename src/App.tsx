import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  FolderHeart,
  FolderUp,
  Library,
  ListOrdered,
  Menu,
  Moon,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { AiCuratorDrawer } from '@/components/AiCuratorDrawer';
import { ImportModal } from '@/components/ImportModal';
import { KomgaLogo } from '@/components/KomgaLogo';
import { LibraryView } from '@/components/LibraryView';
import { ReaderView } from '@/components/ReaderView';
import { SeriesDetailView } from '@/components/SeriesDetailView';
import {
  addImportedArchiveToLibrary,
  type AddImportedArchiveOptions,
  type ParsedComicArchive,
} from '@/komga/cbzParser';
import {
  addCollection,
  addReadList,
  createSeriesFromCatalogDraft,
  deleteCollection,
  deleteReadList,
  findBookAndSeries,
  getBookProgress,
  getContinueReadingItems,
  markBookProgress,
  moveReadListBook,
  removeBookFromReadList,
  setBookReadStatus,
  toggleSeriesInCollection,
  updateSeriesMetadata,
} from '@/komga/engine';
import { loadLibraryState, saveLibraryState } from '@/komga/seed';
import type {
  CatalogSeriesDraft,
  CuratedReadListDraft,
  KomgaLibraryState,
  LibraryFilterState,
  LibraryShelf,
  ReaderPreferences,
  SeriesMetadataPatch,
} from '@/komga/types';
import {
  attachPassiveNimiLifecycle,
  type StreamComicCuratorOptions,
  type StreamComicCuratorResult,
} from '@/lib/nimi-adapter';
import { attachKomgaIntegrationProvider } from '@/lib/nimi-integrations';

const THEME_STORAGE_KEY = 'komga.nimi.theme';

function detectInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage?.getItem(THEME_STORAGE_KEY);
  if (stored === 'light' || stored === 'dark') return stored;
  if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

const DEFAULT_FILTERS: LibraryFilterState = {
  search: '',
  genre: 'ALL',
  status: 'ALL',
  readStatus: 'ALL',
  sort: 'title',
};

export interface AppProps {
  /** Optional dependency injection for unit/integration tests */
  readonly streamTurnFn?: (
    options: StreamComicCuratorOptions,
  ) => Promise<StreamComicCuratorResult>;
}

export const App: React.FC<AppProps> = ({ streamTurnFn }) => {
  const [state, setState] = useState<KomgaLibraryState>(() => loadLibraryState());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => detectInitialTheme());
  const [activeShelf, setActiveShelf] = useState<LibraryShelf>('library');
  const [selectedSeriesId, setSelectedSeriesId] = useState<string | null>(null);
  const [activeReaderBookId, setActiveReaderBookId] = useState<string | null>(null);
  const [filters, setFilters] = useState<LibraryFilterState>(DEFAULT_FILTERS);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importDefaultSeriesId, setImportDefaultSeriesId] = useState<string | undefined>(
    undefined,
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [abortNonce, setAbortNonce] = useState(0);

  const stateRef = useRef<KomgaLibraryState>(state);
  stateRef.current = state;

  // Persist local library state
  useEffect(() => {
    saveLibraryState(state);
  }, [state]);

  // Apply light/dark surface theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage?.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  // Passive Nimi lifecycle & cross-app integration provider (NEVER clears local library on transient disconnect)
  useEffect(() => {
    const detachLifecycle = attachPassiveNimiLifecycle({
      onAbortInFlightWork: () => {
        setAbortNonce((n) => n + 1);
      },
    });
    const detachIntegration = attachKomgaIntegrationProvider({
      readState: () => stateRef.current,
    });
    return () => {
      detachLifecycle();
      detachIntegration();
    };
  }, []);

  const continueCount = useMemo(() => getContinueReadingItems(state).length, [state]);
  const totalBookCount = useMemo(
    () => state.series.reduce((sum, s) => sum + s.books.length, 0),
    [state.series],
  );

  const selectedSeries = useMemo(
    () =>
      selectedSeriesId ? state.series.find((s) => s.id === selectedSeriesId) ?? null : null,
    [state.series, selectedSeriesId],
  );

  const activeReaderEntry = useMemo(
    () => (activeReaderBookId ? findBookAndSeries(state, activeReaderBookId) : null),
    [state, activeReaderBookId],
  );

  const nextBookInReaderSeries = useMemo(() => {
    if (!activeReaderEntry) return null;
    const sorted = [...activeReaderEntry.series.books].sort((a, b) => a.number - b.number);
    const idx = sorted.findIndex((b) => b.id === activeReaderEntry.book.id);
    if (idx < 0 || idx + 1 >= sorted.length) return null;
    return sorted[idx + 1];
  }, [activeReaderEntry]);

  const handleOpenBook = useCallback((_seriesId: string, bookId: string) => {
    setActiveReaderBookId(bookId);
  }, []);

  const handleProgressChange = useCallback(
    (bookId: string, page: number, completed: boolean) => {
      setState((prev) => {
        const existing = prev.progressByBookId[bookId];
        if (existing && existing.page === page && existing.completed === completed) {
          return prev;
        }
        return markBookProgress(prev, bookId, page, completed);
      });
    },
    [],
  );

  const handleUpdateReaderPrefs = useCallback((patch: Partial<ReaderPreferences>) => {
    setState((prev) => ({
      ...prev,
      readerPrefs: {
        ...prev.readerPrefs,
        ...patch,
      },
    }));
  }, []);

  const handleToggleBookRead = useCallback((bookId: string, completed: boolean) => {
    setState((prev) => setBookReadStatus(prev, bookId, completed));
  }, []);

  const handleUpdateSeriesMetadata = useCallback(
    (seriesId: string, patch: SeriesMetadataPatch) => {
      setState((prev) => updateSeriesMetadata(prev, seriesId, patch));
    },
    [],
  );

  const handleAddCatalogedSeries = useCallback((draft: CatalogSeriesDraft) => {
    const created = createSeriesFromCatalogDraft(draft);
    setState((prev) => ({
      ...prev,
      series: [created, ...prev.series],
    }));
  }, []);

  const handleSaveCuratedReadList = useCallback((draft: CuratedReadListDraft) => {
    setState((prev) => addReadList(prev, draft.name, draft.rationale, draft.bookIds));
  }, []);

  const handleConfirmImport = useCallback(
    (archive: ParsedComicArchive, options: AddImportedArchiveOptions) => {
      let openedSeriesId = '';
      let openedBookId = '';
      setState((prev) => {
        const result = addImportedArchiveToLibrary(prev, archive, options);
        openedSeriesId = result.seriesId;
        openedBookId = result.bookId;
        return result.state;
      });
      if (openedSeriesId && openedBookId) {
        setSelectedSeriesId(openedSeriesId);
        setActiveReaderBookId(openedBookId);
      }
    },
    [],
  );

  const navigateShelf = (shelf: LibraryShelf) => {
    setActiveShelf(shelf);
    setSelectedSeriesId(null);
    setMobileNavOpen(false);
  };

  const navItems: readonly {
    readonly id: LibraryShelf;
    readonly testId: string;
    readonly label: string;
    readonly count: number;
    readonly icon: React.ReactNode;
  }[] = [
    {
      id: 'library',
      testId: 'komga-nav-library',
      label: 'All Series',
      count: state.series.length,
      icon: <Library className="h-4 w-4" />,
    },
    {
      id: 'continue',
      testId: 'komga-nav-continue',
      label: 'Continue Reading',
      count: continueCount,
      icon: <Clock className="h-4 w-4" />,
    },
    {
      id: 'collections',
      testId: 'komga-nav-collections',
      label: 'Collections',
      count: state.collections.length,
      icon: <FolderHeart className="h-4 w-4" />,
    },
    {
      id: 'readlists',
      testId: 'komga-nav-readlists',
      label: 'Read Lists',
      count: state.readLists.length,
      icon: <ListOrdered className="h-4 w-4" />,
    },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col">
      {/* Komga Brand Header */}
      <div
        className="flex items-center justify-between gap-2.5 border-b px-4 py-4"
        style={{ borderColor: 'var(--border-sidebar)' }}
      >
        <button
          type="button"
          onClick={() => navigateShelf('library')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <KomgaLogo className="h-8 w-8 shrink-0" />
          <div>
            <div className="text-base font-black tracking-tight leading-none text-white">
              Komga
            </div>
            <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Comic &amp; Manga Library
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden rounded-lg p-1 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Bookshelf Navigation */}
      <nav className="flex-1 space-y-1 p-3" aria-label="Komga Bookshelves">
        <div className="px-2.5 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
          Bookshelves
        </div>
        {navItems.map((item) => {
          const active = !selectedSeries && activeShelf === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={item.testId}
              onClick={() => navigateShelf(item.id)}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--bg-sidebar-active)' : 'transparent',
                color: active ? '#ffffff' : 'var(--text-sidebar)',
              }}
            >
              <span className="flex items-center gap-2.5">
                {item.icon}
                {item.label}
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-[10px] font-extrabold tabular-nums"
                style={{
                  backgroundColor: active ? '#fec000' : 'rgba(255, 255, 255, 0.1)',
                  color: active ? '#0f172a' : 'var(--text-sidebar-muted)',
                }}
              >
                {item.count}
              </span>
            </button>
          );
        })}

        <div className="pt-4 px-2.5 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
          Local Archive
        </div>
        <button
          type="button"
          data-testid="komga-sidebar-import-btn"
          onClick={() => {
            setImportDefaultSeriesId(undefined);
            setImportModalOpen(true);
            setMobileNavOpen(false);
          }}
          className="flex w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs font-bold text-slate-100 hover:bg-white/10 transition-colors cursor-pointer"
        >
          <FolderUp className="h-4 w-4 text-[#fec000]" />
          Import .CBZ / Images
        </button>
      </nav>

      {/* Compact Local Library Footer */}
      <div
        className="border-t px-4 py-3.5 text-[11px] tabular-nums"
        style={{ borderColor: 'var(--border-sidebar)', color: 'var(--text-sidebar-muted)' }}
      >
        <div className="flex items-center justify-between">
          <span>Cataloged Library</span>
          <span className="font-bold text-slate-200">{totalBookCount} issues</span>
        </div>
        <div className="mt-1 text-[10px] text-slate-500">
          Local-first offline shelf · MIT License
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: 'var(--bg-page)' }}>
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:block w-64 shrink-0 border-r sticky top-0 h-screen"
        style={{
          backgroundColor: 'var(--bg-sidebar)',
          borderColor: 'var(--border-sidebar)',
        }}
      >
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/55"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside
            className="relative z-10 w-64 max-w-[80vw] h-full"
            style={{ backgroundColor: 'var(--bg-sidebar)' }}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Clean Komga Top Bar (ZERO permanent Nimi status bars or badges) */}
        <header
          className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b px-4 sm:px-6 py-3 backdrop-blur-md"
          style={{
            backgroundColor: 'var(--bg-header)',
            borderColor: 'var(--border-card)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Open shelves menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <span className="truncate text-sm font-black">
                {selectedSeries
                  ? selectedSeries.title
                  : activeShelf === 'library'
                    ? 'All Series'
                    : activeShelf === 'continue'
                      ? 'Continue Reading'
                      : activeShelf === 'collections'
                        ? 'Collections'
                        : 'Read Lists'}
              </span>
              <span
                data-testid="komga-series-count"
                className="rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums shrink-0"
                style={{
                  backgroundColor: 'var(--km-primary-soft)',
                  color: 'var(--km-primary)',
                }}
              >
                {state.series.length} {state.series.length === 1 ? 'Series' : 'Series'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              className="km-btn-secondary rounded-xl p-2 cursor-pointer"
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-[#fec000]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              data-testid="komga-open-ai-btn"
              onClick={() => setAiDrawerOpen(true)}
              className="km-btn-accent inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer shadow-sm"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Curator
            </button>
          </div>
        </header>

        {/* Active View Body */}
        <main className="flex-1 px-4 sm:px-6 py-6 max-w-[1440px] w-full mx-auto">
          {selectedSeries ? (
            <SeriesDetailView
              series={selectedSeries}
              collections={state.collections}
              progressByBookId={state.progressByBookId}
              onBack={() => setSelectedSeriesId(null)}
              onOpenBook={handleOpenBook}
              onToggleBookRead={handleToggleBookRead}
              onUpdateMetadata={handleUpdateSeriesMetadata}
              onToggleCollection={(colId, sId) =>
                setState((prev) => toggleSeriesInCollection(prev, colId, sId))
              }
              onOpenImportForSeries={(sId) => {
                setImportDefaultSeriesId(sId);
                setImportModalOpen(true);
              }}
            />
          ) : (
            <LibraryView
              shelf={activeShelf}
              state={state}
              filters={filters}
              onChangeFilters={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
              onResetFilters={() => setFilters(DEFAULT_FILTERS)}
              onOpenSeries={(seriesId) => setSelectedSeriesId(seriesId)}
              onOpenBook={handleOpenBook}
              onOpenImport={() => {
                setImportDefaultSeriesId(undefined);
                setImportModalOpen(true);
              }}
              onCreateCollection={(name, desc, sIds) =>
                setState((prev) => addCollection(prev, name, desc, sIds))
              }
              onDeleteCollection={(colId) =>
                setState((prev) => deleteCollection(prev, colId))
              }
              onCreateReadList={(name, desc, bIds) =>
                setState((prev) => addReadList(prev, name, desc, bIds))
              }
              onMoveReadListBook={(rlId, bId, delta) =>
                setState((prev) => moveReadListBook(prev, rlId, bId, delta))
              }
              onRemoveReadListBook={(rlId, bId) =>
                setState((prev) => removeBookFromReadList(prev, rlId, bId))
              }
              onDeleteReadList={(rlId) => setState((prev) => deleteReadList(prev, rlId))}
            />
          )}
        </main>
      </div>

      {/* Full-Screen Interactive Comic & Manga Reader */}
      {activeReaderEntry && (
        <ReaderView
          series={activeReaderEntry.series}
          book={activeReaderEntry.book}
          initialPage={
            getBookProgress(activeReaderEntry.book, state.progressByBookId).completed
              ? 1
              : Math.max(
                  1,
                  getBookProgress(activeReaderEntry.book, state.progressByBookId).currentPage,
                )
          }
          preferences={state.readerPrefs}
          nextBookInSeries={nextBookInReaderSeries}
          onUpdatePreferences={handleUpdateReaderPrefs}
          onProgressChange={handleProgressChange}
          onOpenAnotherBook={(bookId) => setActiveReaderBookId(bookId)}
          onClose={() => setActiveReaderBookId(null)}
        />
      )}

      {/* Client-Side .CBZ / .ZIP / Multi-Image Import Modal */}
      <ImportModal
        open={importModalOpen}
        seriesList={state.series}
        defaultTargetSeriesId={importDefaultSeriesId}
        onClose={() => setImportModalOpen(false)}
        onConfirmImport={handleConfirmImport}
      />

      {/* On-Demand AI Comic & Manga Curator Drawer (<nimi-model-pill> mounted ONLY here) */}
      <AiCuratorDrawer
        open={aiDrawerOpen}
        state={state}
        abortNonce={abortNonce}
        onClose={() => setAiDrawerOpen(false)}
        onAddCatalogedSeries={handleAddCatalogedSeries}
        onSaveCuratedReadList={handleSaveCuratedReadList}
        streamTurnFn={streamTurnFn}
      />
    </div>
  );
};
