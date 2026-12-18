import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Maximize2,
  MoveHorizontal,
  MoveVertical,
  ScrollText,
  Square,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { resolveArtDataUrl } from '@/komga/comicArt';
import { computeSpreads, getSpreadIndexForPage } from '@/komga/engine';
import type {
  ComicBook,
  ComicPage,
  ComicSeries,
  ReaderBackground,
  ReaderMode,
  ReaderPreferences,
  ReadingDirection,
  ZoomFit,
} from '@/komga/types';

interface ReaderViewProps {
  readonly series: ComicSeries;
  readonly book: ComicBook;
  readonly initialPage: number;
  readonly preferences: ReaderPreferences;
  readonly nextBookInSeries: ComicBook | null;
  readonly onUpdatePreferences: (patch: Partial<ReaderPreferences>) => void;
  readonly onProgressChange: (bookId: string, page: number, completed: boolean) => void;
  readonly onOpenAnotherBook: (bookId: string) => void;
  readonly onClose: () => void;
}

const BG_STYLES: Record<ReaderBackground, { readonly bg: string; readonly label: string }> = {
  black: { bg: '#090b10', label: 'Ink' },
  slate: { bg: '#1e2430', label: 'Slate' },
  paper: { bg: '#efe8d8', label: 'Paper' },
};

export const ReaderView: React.FC<ReaderViewProps> = ({
  series,
  book,
  initialPage,
  preferences,
  nextBookInSeries,
  onUpdatePreferences,
  onProgressChange,
  onOpenAnotherBook,
  onClose,
}) => {
  const defaultMode: ReaderMode =
    series.readingDirection === 'VERTICAL' ? 'webtoon' : preferences.mode;
  const defaultDir: ReadingDirection =
    series.readingDirection === 'RTL' ? 'RTL' : 'LTR';

  const [mode, setMode] = useState<ReaderMode>(defaultMode);
  const [direction, setDirection] = useState<ReadingDirection>(defaultDir);
  const [fit, setFit] = useState<ZoomFit>(preferences.fit);
  const [background, setBackground] = useState<ReaderBackground>(preferences.background);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [currentPage, setCurrentPage] = useState<number>(() =>
    Math.max(1, Math.min(book.pages.length || 1, initialPage || 1)),
  );

  const webtoonContainerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});

  // Reset when switching to a different book
  useEffect(() => {
    const startPage = Math.max(1, Math.min(book.pages.length || 1, initialPage || 1));
    setCurrentPage(startPage);
    if (series.readingDirection === 'VERTICAL') {
      setMode('webtoon');
    }
    setDirection(series.readingDirection === 'RTL' ? 'RTL' : 'LTR');
  }, [book.id, book.pages.length, initialPage, series.readingDirection]);

  const spreads = useMemo(
    () => computeSpreads(book.pages, mode, direction, preferences.coverSinglePage),
    [book.pages, mode, direction, preferences.coverSinglePage],
  );

  const currentSpreadIndex = useMemo(
    () => getSpreadIndexForPage(spreads, currentPage),
    [spreads, currentPage],
  );

  const activeSpread = spreads[currentSpreadIndex] ?? spreads[0];

  // Record progress whenever active page/spread changes
  useEffect(() => {
    if (!book.pages.length) return;
    const reachedPage =
      mode === 'double' && activeSpread
        ? Math.max(...activeSpread.pages.map((p) => p.number))
        : currentPage;
    const isCompleted = reachedPage >= book.pages.length;
    onProgressChange(book.id, reachedPage, isCompleted);
  }, [book.id, book.pages.length, currentPage, mode, activeSpread, onProgressChange]);

  const goToSpreadIndex = useCallback(
    (nextIndex: number) => {
      if (spreads.length === 0) return;
      const clamped = Math.max(0, Math.min(spreads.length - 1, nextIndex));
      const targetSpread = spreads[clamped];
      if (targetSpread) {
        setCurrentPage(targetSpread.primaryPageNumber);
      }
    },
    [spreads],
  );

  const goForward = useCallback(() => {
    if (mode === 'webtoon') {
      const next = Math.min(book.pages.length, currentPage + 1);
      setCurrentPage(next);
      pageRefs.current[next]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    goToSpreadIndex(currentSpreadIndex + 1);
  }, [mode, book.pages.length, currentPage, goToSpreadIndex, currentSpreadIndex]);

  const goBackward = useCallback(() => {
    if (mode === 'webtoon') {
      const prev = Math.max(1, currentPage - 1);
      setCurrentPage(prev);
      pageRefs.current[prev]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    goToSpreadIndex(currentSpreadIndex - 1);
  }, [mode, currentPage, goToSpreadIndex, currentSpreadIndex]);

  const jumpToPage = useCallback(
    (pageNum: number) => {
      const clamped = Math.max(1, Math.min(book.pages.length || 1, pageNum));
      setCurrentPage(clamped);
      if (mode === 'webtoon') {
        pageRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [book.pages.length, mode],
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        if (e.key === 'Escape') onClose();
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === '1') {
        setMode('single');
        onUpdatePreferences({ mode: 'single' });
        return;
      }
      if (e.key === '2') {
        setMode('double');
        onUpdatePreferences({ mode: 'double' });
        return;
      }
      if (e.key === '3') {
        setMode('webtoon');
        onUpdatePreferences({ mode: 'webtoon' });
        return;
      }
      if (e.key === 'Home') {
        e.preventDefault();
        jumpToPage(1);
        return;
      }
      if (e.key === 'End') {
        e.preventDefault();
        jumpToPage(book.pages.length);
        return;
      }
      if (e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        if (e.shiftKey) goBackward();
        else goForward();
        return;
      }
      if (e.key === 'PageUp') {
        e.preventDefault();
        goBackward();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (direction === 'RTL' && mode !== 'webtoon') {
          goBackward();
        } else {
          goForward();
        }
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (direction === 'RTL' && mode !== 'webtoon') {
          goForward();
        } else {
          goBackward();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    book.pages.length,
    direction,
    goBackward,
    goForward,
    jumpToPage,
    mode,
    onClose,
    onUpdatePreferences,
  ]);

  const handleWebtoonScroll = () => {
    if (mode !== 'webtoon' || !webtoonContainerRef.current) return;
    const containerRect = webtoonContainerRef.current.getBoundingClientRect();
    const midY = containerRect.top + containerRect.height * 0.35;
    let closestPage = currentPage;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const page of book.pages) {
      const el = pageRefs.current[page.number];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const dist = Math.abs(rect.top - midY);
      if (dist < bestDistance) {
        bestDistance = dist;
        closestPage = page.number;
      }
    }
    if (closestPage !== currentPage) {
      setCurrentPage(closestPage);
    }
  };

  const getPageSrc = (page: ComicPage): string =>
    page.imageDataUrl ??
    resolveArtDataUrl(page.artKey, {
      title: series.title,
      subtitle: book.summary,
      issueLabel: book.numberLabel,
      pageNumber: page.number,
      totalPages: book.pages.length,
      direction: series.readingDirection,
    });

  const handleModeChange = (nextMode: ReaderMode) => {
    setMode(nextMode);
    onUpdatePreferences({ mode: nextMode });
  };

  const handleFitChange = (nextFit: ZoomFit) => {
    setFit(nextFit);
    setZoomPct(100);
    onUpdatePreferences({ fit: nextFit });
  };

  const handleBgChange = (nextBg: ReaderBackground) => {
    setBackground(nextBg);
    onUpdatePreferences({ background: nextBg });
  };

  const isAtFirst = currentSpreadIndex <= 0;
  const isAtLast =
    mode === 'webtoon'
      ? currentPage >= book.pages.length
      : currentSpreadIndex >= spreads.length - 1;

  const imgStyle = useMemo<React.CSSProperties>(() => {
    const scaleFactor = zoomPct / 100;
    if (mode === 'webtoon') {
      return {
        width: fit === 'original' ? `${Math.round(760 * scaleFactor)}px` : `${Math.round(100 * scaleFactor)}%`,
        maxWidth: fit === 'fit-width' ? '920px' : '780px',
        height: 'auto',
      };
    }
    if (fit === 'fit-height') {
      return {
        maxHeight: `calc((100vh - 144px) * ${scaleFactor})`,
        maxWidth: mode === 'double' ? '48vw' : '94vw',
        width: 'auto',
        height: 'auto',
      };
    }
    if (fit === 'fit-width') {
      return {
        width: mode === 'double' ? `${Math.round(46 * scaleFactor)}vw` : `${Math.round(88 * scaleFactor)}vw`,
        maxWidth: mode === 'double' ? '720px' : '1120px',
        height: 'auto',
      };
    }
    return {
      width: `${Math.round(760 * scaleFactor)}px`,
      height: 'auto',
    };
  }, [fit, mode, zoomPct]);

  return (
    <div
      data-testid="komga-reader-view"
      className="fixed inset-0 z-50 flex flex-col select-none"
      style={{ backgroundColor: BG_STYLES[background].bg, color: '#f8fafc' }}
      role="region"
      aria-label={`Komga Reader: ${series.title} ${book.numberLabel}`}
    >
      {/* Top Reader Toolbar */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0d1118]/95 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            data-testid="komga-reader-close-btn"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
            Close
          </button>
          <div className="min-w-0">
            <div className="truncate text-sm font-extrabold text-white">
              {series.title} · <span className="text-[#fec000]">{book.numberLabel}</span>
            </div>
            <div className="truncate text-[11px] text-slate-400">
              {book.title} ({book.pages.length} pages)
            </div>
          </div>
        </div>

        {/* Mode, Direction & Zoom Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Reading Mode */}
          <div className="flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              data-testid="komga-reader-mode-single"
              onClick={() => handleModeChange('single')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                mode === 'single' ? 'bg-[#005ed3] text-white' : 'text-slate-300 hover:text-white'
              }`}
              title="Single Page (Shortcut: 1)"
            >
              <Square className="h-3.5 w-3.5" />
              Single
            </button>
            <button
              type="button"
              data-testid="komga-reader-mode-double"
              onClick={() => handleModeChange('double')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                mode === 'double' ? 'bg-[#005ed3] text-white' : 'text-slate-300 hover:text-white'
              }`}
              title="Double-Page Spread (Shortcut: 2)"
            >
              <Columns2 className="h-3.5 w-3.5" />
              Spread
            </button>
            <button
              type="button"
              data-testid="komga-reader-mode-webtoon"
              onClick={() => handleModeChange('webtoon')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 cursor-pointer transition-colors ${
                mode === 'webtoon' ? 'bg-[#005ed3] text-white' : 'text-slate-300 hover:text-white'
              }`}
              title="Vertical Webtoon Strip (Shortcut: 3)"
            >
              <ScrollText className="h-3.5 w-3.5" />
              Webtoon
            </button>
          </div>

          {/* Direction Toggle (RTL Manga vs LTR Western) */}
          {mode !== 'webtoon' && (
            <button
              type="button"
              data-testid="komga-reader-direction-toggle"
              onClick={() => setDirection((prev) => (prev === 'RTL' ? 'LTR' : 'RTL'))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-white/15 cursor-pointer"
              title="Toggle reading direction between Right-to-Left (Manga) and Left-to-Right (Western Comic)"
            >
              {direction === 'RTL' ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5 text-[#fec000]" />
                  RTL (Manga)
                </>
              ) : (
                <>
                  <ArrowRight className="h-3.5 w-3.5 text-[#78baec]" />
                  LTR (Comic)
                </>
              )}
            </button>
          )}

          {/* Fit Mode */}
          <div className="flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => handleFitChange('fit-height')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 cursor-pointer ${
                fit === 'fit-height' ? 'bg-white/20 text-white' : 'text-slate-300 hover:text-white'
              }`}
              title="Fit Height"
            >
              <MoveVertical className="h-3.5 w-3.5" />
              Height
            </button>
            <button
              type="button"
              onClick={() => handleFitChange('fit-width')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 cursor-pointer ${
                fit === 'fit-width' ? 'bg-white/20 text-white' : 'text-slate-300 hover:text-white'
              }`}
              title="Fit Width"
            >
              <MoveHorizontal className="h-3.5 w-3.5" />
              Width
            </button>
            <button
              type="button"
              onClick={() => handleFitChange('original')}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 cursor-pointer ${
                fit === 'original' ? 'bg-white/20 text-white' : 'text-slate-300 hover:text-white'
              }`}
              title="Original Size"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              100%
            </button>
          </div>

          {/* Zoom Step */}
          <div className="hidden md:flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-1.5 py-1 text-[11px] font-bold tabular-nums">
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.max(60, z - 15))}
              className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-9 text-center">{zoomPct}%</span>
            <button
              type="button"
              onClick={() => setZoomPct((z) => Math.min(190, z + 15))}
              className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Background Swatch */}
          <div className="hidden lg:flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 p-0.5 text-[10px] font-bold">
            {(['black', 'slate', 'paper'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleBgChange(key)}
                className={`rounded px-2 py-1 cursor-pointer ${
                  background === key ? 'bg-white/25 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {BG_STYLES[key].label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Page Canvas */}
      {mode === 'webtoon' ? (
        <div
          ref={webtoonContainerRef}
          onScroll={handleWebtoonScroll}
          data-testid="komga-reader-webtoon-strip"
          className="flex-1 overflow-y-auto px-4 py-6"
        >
          <div className="mx-auto flex flex-col items-center gap-1">
            {book.pages.map((page) => (
              <div
                key={page.id}
                ref={(el) => {
                  pageRefs.current[page.number] = el;
                }}
                className="relative flex justify-center w-full"
              >
                <img
                  src={getPageSrc(page)}
                  alt={`${series.title} ${book.numberLabel} — Page ${page.number}`}
                  style={imgStyle}
                  className="block shadow-2xl"
                />
              </div>
            ))}

            {nextBookInSeries && (
              <div className="mt-6 mb-4 flex flex-col items-center gap-2 rounded-2xl border border-white/15 bg-[#141a24] px-6 py-5 text-center">
                <span className="text-xs font-semibold text-slate-400">
                  Finished {book.numberLabel}
                </span>
                <button
                  type="button"
                  onClick={() => onOpenAnotherBook(nextBookInSeries.id)}
                  className="km-btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <BookOpen className="h-4 w-4" />
                  Read Next: {nextBookInSeries.numberLabel} · {nextBookInSeries.title}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="relative flex flex-1 items-center justify-center overflow-auto px-12 py-4">
          {/* Left Edge Navigation Button */}
          <button
            type="button"
            data-testid="komga-reader-left-btn"
            onClick={() => (direction === 'RTL' ? goForward() : goBackward())}
            disabled={direction === 'RTL' ? isAtLast : isAtFirst}
            className="fixed left-3 top-1/2 z-10 -translate-y-1/2 flex h-12 w-10 items-center justify-center rounded-xl bg-black/50 text-white hover:bg-black/80 disabled:opacity-25 cursor-pointer transition-colors"
            aria-label={direction === 'RTL' ? 'Next page' : 'Previous page'}
            title={direction === 'RTL' ? 'Next (ArrowLeft)' : 'Previous (ArrowLeft)'}
          >
            <ChevronLeft className="h-6 w-6" />
          </button>

          {/* Active Page / Double-Page Spread */}
          {activeSpread && (
            <div
              data-testid="komga-reader-spread-stage"
              data-spread-count={activeSpread.pages.length}
              data-direction={direction}
              className="flex items-center justify-center gap-1.5"
            >
              {activeSpread.pages.map((page) => (
                <div
                  key={page.id}
                  className="relative flex items-center justify-center"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const clickedLeft = e.clientX - rect.left < rect.width / 2;
                    if (direction === 'RTL') {
                      if (clickedLeft) goForward();
                      else goBackward();
                    } else if (clickedLeft) {
                      goBackward();
                    } else {
                      goForward();
                    }
                  }}
                >
                  <img
                    src={getPageSrc(page)}
                    alt={`${series.title} ${book.numberLabel} — Page ${page.number}`}
                    style={imgStyle}
                    className="block rounded-sm shadow-2xl cursor-pointer"
                  />
                </div>
              ))}
            </div>
          )}

          {/* Right Edge Navigation Button */}
          <button
            type="button"
            data-testid="komga-reader-right-btn"
            onClick={() => (direction === 'RTL' ? goBackward() : goForward())}
            disabled={direction === 'RTL' ? isAtFirst : isAtLast}
            className="fixed right-3 top-1/2 z-10 -translate-y-1/2 flex h-12 w-10 items-center justify-center rounded-xl bg-black/50 text-white hover:bg-black/80 disabled:opacity-25 cursor-pointer transition-colors"
            aria-label={direction === 'RTL' ? 'Previous page' : 'Next page'}
            title={direction === 'RTL' ? 'Previous (ArrowRight)' : 'Next (ArrowRight)'}
          >
            <ChevronRight className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Bottom Interactive Page Scrubber Bar */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0d1118]/95 px-5 py-2.5 text-xs backdrop-blur-md">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="komga-reader-prev-btn"
            onClick={goBackward}
            disabled={isAtFirst}
            className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold hover:bg-white/15 disabled:opacity-35 cursor-pointer"
          >
            Prev
          </button>
          <button
            type="button"
            data-testid="komga-reader-next-btn"
            onClick={goForward}
            disabled={isAtLast}
            className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold hover:bg-white/15 disabled:opacity-35 cursor-pointer"
          >
            Next
          </button>
        </div>

        {/* Page Scrubber */}
        <div className="flex flex-1 items-center gap-3 max-w-2xl">
          <span
            data-testid="komga-reader-page-indicator"
            className="min-w-28 text-right font-extrabold tabular-nums text-[#fec000]"
          >
            {mode === 'double' && activeSpread
              ? `Pages ${activeSpread.label} / ${book.pages.length}`
              : `Page ${currentPage} / ${book.pages.length}`}
          </span>
          <input
            type="range"
            aria-label="Page scrubber"
            data-testid="komga-reader-scrubber"
            min={1}
            max={Math.max(1, book.pages.length)}
            value={currentPage}
            onChange={(e) => jumpToPage(Number(e.target.value))}
            className="flex-1 accent-[#fec000] cursor-pointer"
            style={{
              direction: direction === 'RTL' && mode !== 'webtoon' ? 'rtl' : 'ltr',
            }}
          />
          <span className="hidden sm:inline text-[11px] text-slate-400">
            {direction === 'RTL' && mode !== 'webtoon'
              ? 'Keys: ← Next · → Prev · Esc Close'
              : 'Keys: ← Prev · → Next · Esc Close'}
          </span>
        </div>

        {isAtLast && nextBookInSeries ? (
          <button
            type="button"
            onClick={() => onOpenAnotherBook(nextBookInSeries.id)}
            className="km-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold cursor-pointer shrink-0"
          >
            Next: {nextBookInSeries.numberLabel}
          </button>
        ) : (
          <span className="text-[11px] font-semibold text-slate-400 tabular-nums shrink-0">
            {Math.round((currentPage / Math.max(1, book.pages.length)) * 100)}% read
          </span>
        )}
      </footer>
    </div>
  );
};
