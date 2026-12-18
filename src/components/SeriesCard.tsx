import React, { useMemo } from 'react';
import { BookOpen, Check } from 'lucide-react';
import { resolveArtDataUrl } from '@/komga/comicArt';
import type { ComicSeries, SeriesProgressSummary } from '@/komga/types';

interface SeriesCardProps {
  readonly series: ComicSeries;
  readonly progress: SeriesProgressSummary;
  readonly isPrimaryQuickRead?: boolean;
  readonly onOpenSeries: (seriesId: string) => void;
  readonly onQuickRead: (seriesId: string, bookId: string) => void;
}

const STATUS_STYLE: Record<ComicSeries['status'], { readonly label: string; readonly dot: string }> = {
  ONGOING: { label: 'Ongoing', dot: '#22c55e' },
  COMPLETED: { label: 'Completed', dot: '#3b82f6' },
  HIATUS: { label: 'Hiatus', dot: '#f59e0b' },
};

export const SeriesCard: React.FC<SeriesCardProps> = ({
  series,
  progress,
  isPrimaryQuickRead = false,
  onOpenSeries,
  onQuickRead,
}) => {
  const coverSrc = useMemo(
    () =>
      series.coverDataUrl ??
      resolveArtDataUrl(series.coverArtKey, {
        title: series.title,
        subtitle: `${series.writer} · ${series.publisher}`,
        direction: series.readingDirection,
      }),
    [series.coverDataUrl, series.coverArtKey, series.title, series.writer, series.publisher, series.readingDirection],
  );

  const statusMeta = STATUS_STYLE[series.status];
  const dirLabel =
    series.readingDirection === 'RTL'
      ? 'RTL'
      : series.readingDirection === 'VERTICAL'
        ? 'Webtoon'
        : 'LTR';

  const readLabel =
    progress.status === 'IN_PROGRESS'
      ? 'Continue'
      : progress.status === 'READ'
        ? 'Read Again'
        : 'Read';

  return (
    <article
      className="km-cover-card group flex flex-col"
      data-testid={`komga-series-card-${series.id}`}
    >
      <div
        className="km-cover-frame relative overflow-hidden rounded-xl border cursor-pointer"
        style={{
          borderColor: 'var(--border-card)',
          backgroundColor: 'var(--bg-subtle)',
        }}
        onClick={() => onOpenSeries(series.id)}
      >
        <img
          src={coverSrc}
          alt={`${series.title} cover`}
          className="h-full w-full object-cover select-none"
          loading="lazy"
        />

        {/* Top-left Reading Direction pill */}
        <span
          className="absolute top-2.5 left-2.5 rounded-md px-2 py-0.5 text-[10px] font-extrabold tracking-wide uppercase shadow-sm"
          style={{
            backgroundColor: 'rgba(15, 23, 42, 0.84)',
            color: '#f8fafc',
            backdropFilter: 'blur(4px)',
          }}
        >
          {dirLabel}
        </span>

        {/* Top-right iconic Komga Unread Counter / Completed Check */}
        {progress.status === 'READ' ? (
          <span
            className="absolute top-0 right-0 flex h-8 w-8 items-center justify-center rounded-bl-xl shadow-md"
            style={{ backgroundColor: '#0f8a5f', color: '#ffffff' }}
            title="All issues read"
          >
            <Check className="h-4 w-4 stroke-[3]" />
          </span>
        ) : (
          <span
            className="absolute top-0 right-0 flex min-w-8 h-8 px-2 items-center justify-center rounded-bl-xl text-xs font-black tabular-nums shadow-md"
            style={{ backgroundColor: '#fec000', color: '#0f172a' }}
            title={`${progress.unreadBooks + progress.inProgressBooks} unread or in-progress`}
          >
            {progress.unreadBooks + progress.inProgressBooks}
          </span>
        )}

        {/* Hover Quick-Read Overlay */}
        {progress.nextBookId && (
          <div className="pointer-events-none absolute inset-x-0 bottom-2.5 flex justify-center px-3 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
            <button
              type="button"
              data-testid={
                isPrimaryQuickRead
                  ? 'komga-card-primary-read-btn'
                  : `komga-card-read-btn-${series.id}`
              }
              onClick={(e) => {
                e.stopPropagation();
                if (progress.nextBookId) {
                  onQuickRead(series.id, progress.nextBookId);
                }
              }}
              className="pointer-events-auto km-btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold shadow-lg cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5" />
              {readLabel}
            </button>
          </div>
        )}

        {/* Classic Komga bottom progress bar */}
        {progress.percent > 0 && (
          <div
            className="absolute inset-x-0 bottom-0 h-1.5"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.55)' }}
          >
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${progress.percent}%`,
                backgroundColor: progress.status === 'READ' ? '#10b981' : '#fec000',
              }}
            />
          </div>
        )}
      </div>

      {/* Metadata Caption Below Poster */}
      <div className="mt-2.5 space-y-1 px-0.5">
        <button
          type="button"
          onClick={() => onOpenSeries(series.id)}
          className="block w-full truncate text-left text-sm font-extrabold hover:underline cursor-pointer"
          style={{ color: 'var(--text-primary)' }}
          title={series.title}
        >
          {series.title}
        </button>
        <div
          className="flex items-center justify-between gap-2 text-[11px] font-medium"
          style={{ color: 'var(--text-muted)' }}
        >
          <span className="truncate">{series.publisher}</span>
          <span className="shrink-0 tabular-nums">
            {progress.totalBooks} {progress.totalBooks === 1 ? 'book' : 'books'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: statusMeta.dot }}
            />
            {statusMeta.label}
          </span>
          <span
            className="text-[11px] font-semibold tabular-nums"
            style={{
              color:
                progress.status === 'READ'
                  ? 'var(--km-emerald)'
                  : progress.status === 'IN_PROGRESS'
                    ? 'var(--km-primary)'
                    : 'var(--text-muted)',
            }}
          >
            {progress.status === 'READ'
              ? '100% Read'
              : progress.status === 'IN_PROGRESS'
                ? `${progress.percent}%`
                : 'Unread'}
          </span>
        </div>
      </div>
    </article>
  );
};
