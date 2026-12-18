import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileArchive,
  FolderUp,
  Image as ImageIcon,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatFileSize,
  parseCbzFile,
  parseImageFiles,
  type AddImportedArchiveOptions,
  type ParsedComicArchive,
} from '@/komga/cbzParser';
import type { ComicSeries, ReadingDirection } from '@/komga/types';

interface ImportModalProps {
  readonly open: boolean;
  readonly seriesList: readonly ComicSeries[];
  readonly defaultTargetSeriesId?: string;
  readonly onClose: () => void;
  readonly onConfirmImport: (
    archive: ParsedComicArchive,
    options: AddImportedArchiveOptions,
  ) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  open,
  seriesList,
  defaultTargetSeriesId,
  onClose,
  onConfirmImport,
}) => {
  const [dragging, setDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [archive, setArchive] = useState<ParsedComicArchive | null>(null);

  const [targetSeriesId, setTargetSeriesId] = useState<string>(defaultTargetSeriesId ?? 'NEW');
  const [seriesTitle, setSeriesTitle] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [numberLabel, setNumberLabel] = useState('Issue #01');
  const [readingDirection, setReadingDirection] = useState<ReadingDirection>('LTR');
  const [publisher, setPublisher] = useState('');

  const cbzInputRef = useRef<HTMLInputElement | null>(null);
  const imagesInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const hydrateFromArchive = (parsed: ParsedComicArchive) => {
    setArchive(parsed);
    setSeriesTitle(parsed.inferredSeriesTitle);
    setBookTitle(parsed.inferredBookTitle);
    setNumberLabel(parsed.inferredNumberLabel);
    setReadingDirection(parsed.comicInfo.readingDirection ?? 'LTR');
    setPublisher(parsed.comicInfo.publisher ?? '');
    if (defaultTargetSeriesId) {
      setTargetSeriesId(defaultTargetSeriesId);
    } else {
      const existingMatch = seriesList.find(
        (s) => s.title.toLowerCase() === parsed.inferredSeriesTitle.toLowerCase(),
      );
      setTargetSeriesId(existingMatch ? existingMatch.id : 'NEW');
    }
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setError(null);
    setParsing(true);
    try {
      const cbzFile = files.find((f) => /\.(cbz|zip)$/i.test(f.name));
      if (cbzFile) {
        const parsed = await parseCbzFile(cbzFile);
        hydrateFromArchive(parsed);
      } else {
        const fallbackName =
          files[0]?.name.replace(/\.[^.]+$/, '').replace(/[_-]?\d+$/, '').trim() ||
          'Imported Comic';
        const parsed = await parseImageFiles(files, fallbackName);
        hydrateFromArchive(parsed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read comic archive.');
      setArchive(null);
    } finally {
      setParsing(false);
    }
  };

  const handleConfirm = () => {
    if (!archive) return;
    onConfirmImport(archive, {
      targetSeriesId,
      seriesTitle,
      bookTitle,
      numberLabel,
      readingDirection,
      publisher,
    });
    setArchive(null);
    setError(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="komga-import-title"
    >
      <div
        data-testid="komga-import-modal"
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
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--km-primary-soft)', color: 'var(--km-primary)' }}
            >
              <FolderUp className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 id="komga-import-title" className="text-sm font-extrabold">
                Import Local Comic (.cbz / .zip / Images)
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Unpacked 100% client-side with natural page sorting &amp; ComicInfo.xml detection
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close import modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div
              className="flex items-start gap-2 rounded-xl border px-3.5 py-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--km-accent-soft)',
                borderColor: 'var(--km-accent)',
                color: 'var(--km-accent)',
              }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleFiles(e.dataTransfer.files);
            }}
            className="rounded-2xl border-2 border-dashed p-6 text-center transition-colors"
            style={{
              borderColor: dragging ? 'var(--km-primary)' : 'var(--border-input)',
              backgroundColor: dragging ? 'var(--km-primary-soft)' : 'var(--bg-subtle)',
            }}
          >
            {parsing ? (
              <div className="flex flex-col items-center gap-2 py-2">
                <Loader2 className="h-6 w-6 animate-spin" style={{ color: 'var(--km-primary)' }} />
                <span className="text-xs font-bold">Extracting comic pages locally...</span>
              </div>
            ) : (
              <div className="space-y-3">
                <Upload className="mx-auto h-7 w-7" style={{ color: 'var(--km-primary)' }} />
                <div className="space-y-1">
                  <p className="text-xs font-bold">
                    Drop a <code className="font-mono">.cbz</code> / <code className="font-mono">.zip</code> comic archive or multiple page images here
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Supports JPG, PNG, WebP, GIF, AVIF, SVG and embedded ComicInfo.xml metadata
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => cbzInputRef.current?.click()}
                    className="km-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <FileArchive className="h-3.5 w-3.5" />
                    Choose .CBZ / .ZIP
                  </button>
                  <button
                    type="button"
                    onClick={() => imagesInputRef.current?.click()}
                    className="km-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Select Multiple Images
                  </button>
                </div>
              </div>
            )}

            <input
              ref={cbzInputRef}
              type="file"
              accept=".cbz,.zip,application/zip,application/x-cbz"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={imagesInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {archive && (
            <div
              className="rounded-xl border p-4 space-y-3.5"
              style={{ borderColor: 'var(--km-primary)', backgroundColor: 'var(--bg-subtle)' }}
            >
              <div className="flex items-start gap-3">
                {archive.pages[0]?.imageDataUrl && (
                  <img
                    src={archive.pages[0].imageDataUrl}
                    alt="First extracted page preview"
                    className="h-24 w-16 shrink-0 rounded-lg border object-cover"
                    style={{ borderColor: 'var(--border-card)' }}
                  />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: 'var(--km-emerald)' }}>
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Ready: {archive.pages.length} {archive.pages.length === 1 ? 'page' : 'pages'} ({formatFileSize(archive.fileSizeBytes)})
                    </span>
                  </div>
                  <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Source: {archive.filename}
                  </p>
                  {archive.comicInfo.series && (
                    <span
                      className="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: 'var(--km-primary-soft)', color: 'var(--km-primary)' }}
                    >
                      ComicInfo.xml detected
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-bold">Add to Series</span>
                  <select
                    value={targetSeriesId}
                    onChange={(e) => setTargetSeriesId(e.target.value)}
                    className="km-input w-full rounded-lg px-3 py-2 text-xs"
                  >
                    <option value="NEW">+ Create New Series</option>
                    {seriesList.map((s) => (
                      <option key={s.id} value={s.id}>
                        Existing: {s.title}
                      </option>
                    ))}
                  </select>
                </label>

                {targetSeriesId === 'NEW' && (
                  <>
                    <label className="space-y-1">
                      <span className="font-bold">Series Title</span>
                      <input
                        type="text"
                        value={seriesTitle}
                        onChange={(e) => setSeriesTitle(e.target.value)}
                        className="km-input w-full rounded-lg px-3 py-2 text-xs"
                      />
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
                  </>
                )}

                <label className="space-y-1">
                  <span className="font-bold">Issue / Volume Title</span>
                  <input
                    type="text"
                    value={bookTitle}
                    onChange={(e) => setBookTitle(e.target.value)}
                    className="km-input w-full rounded-lg px-3 py-2 text-xs"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold">Number Label</span>
                  <input
                    type="text"
                    value={numberLabel}
                    onChange={(e) => setNumberLabel(e.target.value)}
                    placeholder="Vol. 1 or Issue #01"
                    className="km-input w-full rounded-lg px-3 py-2 text-xs"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div
          className="flex items-center justify-end gap-2 border-t px-5 py-3.5"
          style={{ borderColor: 'var(--border-card)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="km-btn-secondary rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!archive}
            onClick={handleConfirm}
            className="km-btn-primary rounded-lg px-4 py-2 text-xs font-bold cursor-pointer"
          >
            Import &amp; Open
          </button>
        </div>
      </div>
    </div>
  );
};
