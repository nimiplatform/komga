import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Edit3,
  FolderPlus,
  FolderUp,
  Layers,
  X,
} from 'lucide-react';
import { resolveArtDataUrl } from '@/komga/comicArt';
import { getBookProgress, getSeriesProgress } from '@/komga/engine';
import type {
  ComicCollection,
  ComicSeries,
  ReadingDirection,
  ReadProgress,
  SeriesMetadataPatch,
  SeriesStatus,
} from '@/komga/types';

interface SeriesDetailViewProps {
  readonly series: ComicSeries;
  readonly collections: readonly ComicCollection[];
  readonly progressByBookId: Readonly<Record<string, ReadProgress>>;
  readonly onBack: () => void;
  readonly onOpenBook: (seriesId: string, bookId: string) => void;
  readonly onToggleBookRead: (bookId: string, completed: boolean) => void;
  readonly onUpdateMetadata: (seriesId: string, patch: SeriesMetadataPatch) => void;
  readonly onToggleCollection: (collectionId: string, seriesId: string) => void;
  readonly onOpenImportForSeries: (seriesId: string) => void;
}

export const SeriesDetailView: React.FC<SeriesDetailViewProps> = ({
  series,
  collections,
  progressByBookId,
  onBack,
  onOpenBook,
  onToggleBookRead,
  onUpdateMetadata,
  onToggleCollection,
  onOpenImportForSeries,
}) => {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(series.title);
  const [publisher, setPublisher] = useState(series.publisher);
  const [writer, setWriter] = useState(series.writer);
  const [artist, setArtist] = useState(series.artist);
  const [status, setStatus] = useState<SeriesStatus>(series.status);
  const [readingDirection, setReadingDirection] = useState<ReadingDirection>(
    series.readingDirection,
  );
  const [year, setYear] = useState(String(series.year));
  const [genresText, setGenresText] = useState(series.genres.join(', '));
  const [tagsText, setTagsText] = useState(series.tags.join(', '));
  const [summary, setSummary] = useState(series.summary);

  const seriesProgress = useMemo(
    () => getSeriesProgress(series, progressByBookId),
    [series, progressByBookId],
  );

  const sortedBooks = useMemo(
    () => [...series.books].sort((a, b) => a.number - b.number),
    [series.books],
  );

  const coverSrc = useMemo(
    () =>
      series.coverDataUrl ??
      resolveArtDataUrl(series.coverArtKey, {
        title: series.title,
        subtitle: `${series.writer} · ${series.publisher}`,
        direction: series.readingDirection,
      }),
    [series],
  );

  const openEditor = () => {
    setTitle(series.title);
    setPublisher(series.publisher);
    setWriter(series.writer);
    setArtist(series.artist);
    setStatus(series.status);
    setReadingDirection(series.readingDirection);
    setYear(String(series.year));
    setGenresText(series.genres.join(', '));
    setTagsText(series.tags.join(', '));
    setSummary(series.summary);
    setEditing(true);
  };

  const handleSaveMetadata = (e: React.FormEvent) => {
    e.preventDefault();
    const genres = genresText
      .split(/[,;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const tags = tagsText
      .split(/[,;|]/)
      .map((s) => s.trim().replace(/^#/, '').toLowerCase())
      .filter(Boolean);
    onUpdateMetadata(series.id, {
      title,
      publisher,
      writer,
      artist,
      status,
      readingDirection,
      year: Number(year) || series.year,
      genres,
      tags,
      summary,
    });
    setEditing(false);
  };

  return (
    <div className="space-y-6" data-testid="komga-series-detail">
      {/* Breadcrumb & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="km-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Library
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenImportForSeries(series.id)}
            className="km-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <FolderUp className="h-3.5 w-3.5" />
            Add Issue (.cbz / Images)
          </button>
          <button
            type="button"
            data-testid="komga-edit-metadata-btn"
            onClick={openEditor}
            className="km-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            Edit Metadata
          </button>
        </div>
      </div>

      {/* Hero Series Metadata Card */}
      <section className="km-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row gap-6">
          <div className="w-44 sm:w-52 shrink-0 mx-auto sm:mx-0">
            <div
              className="km-cover-frame relative overflow-hidden rounded-xl border"
              style={{ borderColor: 'var(--border-card)' }}
            >
              <img
                src={coverSrc}
                alt={`${series.title} cover`}
                className="h-full w-full object-cover"
              />
            </div>
          </div>

          <div className="flex-1 min-w-0 space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-md px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide"
                  style={{
                    backgroundColor: 'var(--km-primary-soft)',
                    color: 'var(--km-primary)',
                  }}
                >
                  {series.readingDirection === 'RTL'
                    ? 'RTL · Manga'
                    : series.readingDirection === 'VERTICAL'
                      ? 'Vertical Webtoon'
                      : 'LTR · Comic'}
                </span>
                <span
                  className="rounded-md px-2.5 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: 'var(--km-gold-soft)',
                    color: 'var(--km-secondary)',
                  }}
                >
                  {series.status}
                </span>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {series.year} · {series.language.toUpperCase()}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">{series.title}</h1>
              <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                {series.publisher} · Written by{' '}
                <span style={{ color: 'var(--text-primary)' }}>{series.writer}</span>
                {series.artist && series.artist !== series.writer ? (
                  <>
                    {' '}
                    · Art by <span style={{ color: 'var(--text-primary)' }}>{series.artist}</span>
                  </>
                ) : null}
              </p>
            </div>

            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {series.summary}
            </p>

            {/* Genre & Tag Pills */}
            <div className="flex flex-wrap gap-1.5">
              {series.genres.map((genre) => (
                <span
                  key={genre}
                  className="rounded-full px-3 py-1 text-[11px] font-bold"
                  style={{
                    backgroundColor: 'var(--km-primary-soft)',
                    color: 'var(--km-primary)',
                  }}
                >
                  {genre}
                </span>
              ))}
              {series.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  #{tag}
                </span>
              ))}
            </div>

            {/* Series Progress & Primary Read CTA */}
            <div className="pt-2 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold tabular-nums">
                  {seriesProgress.completedBooks} / {seriesProgress.totalBooks} books completed (
                  {seriesProgress.percent}%)
                </span>
                <span style={{ color: 'var(--text-muted)' }} className="tabular-nums">
                  {seriesProgress.pagesRead} / {seriesProgress.totalPages} pages read
                </span>
              </div>
              <div
                className="h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${seriesProgress.percent}%`,
                    backgroundColor:
                      seriesProgress.status === 'READ' ? '#0f8a5f' : '#fec000',
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {seriesProgress.nextBookId && (
                  <button
                    type="button"
                    data-testid="komga-open-reader-btn"
                    onClick={() => onOpenBook(series.id, seriesProgress.nextBookId!)}
                    className="km-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold cursor-pointer shadow-sm"
                  >
                    <BookOpen className="h-4 w-4" />
                    {seriesProgress.status === 'IN_PROGRESS'
                      ? 'Continue Reading'
                      : seriesProgress.status === 'READ'
                        ? 'Read From Beginning'
                        : 'Start Reading'}
                  </button>
                )}

                {collections.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-bold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                      Collections:
                    </span>
                    {collections.map((col) => {
                      const inCol = col.seriesIds.includes(series.id);
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => onToggleCollection(col.id, series.id)}
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors"
                          style={
                            inCol
                              ? {
                                  backgroundColor: 'var(--km-primary-soft)',
                                  borderColor: 'var(--km-primary)',
                                  color: 'var(--km-primary)',
                                }
                              : {
                                  backgroundColor: 'var(--bg-card)',
                                  borderColor: 'var(--border-input)',
                                  color: 'var(--text-muted)',
                                }
                          }
                        >
                          {inCol && <Check className="h-3 w-3" />}
                          {col.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Issues / Volumes List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-extrabold">
            <Layers className="h-4.5 w-4.5" style={{ color: 'var(--km-primary)' }} />
            Issues &amp; Volumes ({sortedBooks.length})
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sortedBooks.map((book) => {
            const bp = getBookProgress(book, progressByBookId);
            const bookCover =
              book.coverDataUrl ??
              resolveArtDataUrl(book.coverArtKey ?? series.coverArtKey, {
                title: series.title,
                subtitle: `${book.numberLabel} · ${book.title}`,
                direction: series.readingDirection,
              });

            return (
              <div
                key={book.id}
                className="km-card flex gap-4 rounded-2xl p-4 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onOpenBook(series.id, book.id)}
                  className="relative h-32 w-22 shrink-0 overflow-hidden rounded-lg border cursor-pointer"
                  style={{ borderColor: 'var(--border-card)' }}
                >
                  <img
                    src={bookCover}
                    alt={`${book.numberLabel} cover`}
                    className="h-full w-full object-cover"
                  />
                  {bp.percent > 0 && (
                    <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/50">
                      <div
                        className="h-full"
                        style={{
                          width: `${bp.percent}%`,
                          backgroundColor: bp.completed ? '#10b981' : '#fec000',
                        }}
                      />
                    </div>
                  )}
                </button>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-extrabold uppercase tracking-wide"
                        style={{ color: 'var(--km-primary)' }}
                      >
                        {book.numberLabel}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        {book.sourceFormat} · {book.pageCount}p
                      </span>
                    </div>
                    <h3 className="mt-0.5 truncate text-sm font-extrabold">{book.title}</h3>
                    <p
                      className="mt-1 line-clamp-2 text-xs leading-relaxed"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {book.summary}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span
                      className="text-[11px] font-bold tabular-nums"
                      style={{
                        color: bp.completed
                          ? 'var(--km-emerald)'
                          : bp.status === 'IN_PROGRESS'
                            ? 'var(--km-primary)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {bp.completed
                        ? 'Completed'
                        : bp.status === 'IN_PROGRESS'
                          ? `Page ${bp.currentPage} / ${bp.pageCount} (${bp.percent}%)`
                          : 'Unread'}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleBookRead(book.id, !bp.completed)}
                        className="km-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                        title={bp.completed ? 'Mark Unread' : 'Mark Read'}
                      >
                        {bp.completed ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                            Read
                          </>
                        ) : (
                          <>
                            <Circle className="h-3.5 w-3.5" />
                            Mark Read
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenBook(series.id, book.id)}
                        className="km-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1 text-[11px] font-bold cursor-pointer"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        {bp.status === 'IN_PROGRESS' ? 'Resume' : 'Read'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Inline Metadata Editor Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="komga-edit-meta-title"
        >
          <form
            onSubmit={handleSaveMetadata}
            className="w-full max-w-xl rounded-2xl border overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-card)',
              boxShadow: 'var(--shadow-pop)',
            }}
          >
            <div
              className="flex items-center justify-between border-b px-5 py-4"
              style={{ borderColor: 'var(--border-card)' }}
            >
              <h2 id="komga-edit-meta-title" className="text-sm font-extrabold">
                Edit Series Metadata
              </h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg p-1 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Close metadata editor"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-5 text-xs max-h-[70vh] overflow-y-auto">
              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold">Series Title</span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="km-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold">Publisher</span>
                <input
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  className="km-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold">Release Year</span>
                <input
                  type="number"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="km-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold">Writer</span>
                <input
                  type="text"
                  value={writer}
                  onChange={(e) => setWriter(e.target.value)}
                  className="km-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold">Artist</span>
                <input
                  type="text"
                  value={artist}
                  onChange={(e) => setArtist(e.target.value)}
                  className="km-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold">Status</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as SeriesStatus)}
                  className="km-input w-full rounded-lg px-3 py-2 text-xs"
                >
                  <option value="ONGOING">Ongoing</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="HIATUS">Hiatus</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold">Reading Direction</span>
                <select
                  value={readingDirection}
                  onChange={(e) => setReadingDirection(e.target.value as ReadingDirection)}
                  className="km-input w-full rounded-lg px-3 py-2 text-xs"
                >
                  <option value="LTR">Left-to-Right (Western Comic)</option>
                  <option value="RTL">Right-to-Left (Manga)</option>
                  <option value="VERTICAL">Vertical Webtoon Strip</option>
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold">Genres (comma-separated)</span>
                <input
                  type="text"
                  value={genresText}
                  onChange={(e) => setGenresText(e.target.value)}
                  className="km-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold">Tags (comma-separated)</span>
                <input
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  className="km-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-bold">Summary</span>
                <textarea
                  rows={4}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  className="km-input w-full rounded-lg p-3 text-xs leading-relaxed"
                />
              </label>
            </div>

            <div
              className="flex justify-end gap-2 border-t px-5 py-3.5"
              style={{ borderColor: 'var(--border-card)' }}
            >
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="km-btn-secondary rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="km-btn-primary rounded-lg px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Save Metadata
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
