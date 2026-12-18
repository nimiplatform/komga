import { unzipSync } from 'fflate';
import { naturalCompare } from '@/komga/engine';
import type { ComicBook, ComicPage, ComicSeries, KomgaLibraryState, ReadingDirection } from '@/komga/types';

export interface ParsedComicInfo {
  readonly series?: string;
  readonly title?: string;
  readonly number?: number;
  readonly publisher?: string;
  readonly writer?: string;
  readonly artist?: string;
  readonly genres?: readonly string[];
  readonly summary?: string;
  readonly year?: number;
  readonly readingDirection?: ReadingDirection;
}

export interface ParsedComicArchive {
  readonly filename: string;
  readonly inferredSeriesTitle: string;
  readonly inferredBookTitle: string;
  readonly inferredNumber: number;
  readonly inferredNumberLabel: string;
  readonly comicInfo: ParsedComicInfo;
  readonly pages: readonly ComicPage[];
  readonly fileSizeBytes: number;
  readonly sourceFormat: 'CBZ' | 'IMAGES';
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
};

export function isImageFilename(path: string): boolean {
  const normalized = path.replace(/\\/g, '/').trim();
  if (!normalized || normalized.endsWith('/')) return false;
  const segments = normalized.split('/');
  if (segments.some((seg) => seg === '__MACOSX' || seg.startsWith('.'))) {
    return false;
  }
  const base = segments[segments.length - 1];
  const extMatch = /\.([a-z0-9]+)$/i.exec(base);
  if (!extMatch) return false;
  return Boolean(IMAGE_MIME_BY_EXT[extMatch[1].toLowerCase()]);
}

function getMimeType(filename: string): string {
  const extMatch = /\.([a-z0-9]+)$/i.exec(filename);
  const ext = extMatch?.[1]?.toLowerCase() ?? 'png';
  return IMAGE_MIME_BY_EXT[ext] ?? 'image/png';
}

export function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function readXmlTag(xml: string, tagName: string): string | undefined {
  const regex = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = regex.exec(xml);
  if (!match?.[1]) return undefined;
  const decoded = decodeXmlEntities(match[1]);
  return decoded || undefined;
}

/**
 * Parses standard ComicRack / Komga `ComicInfo.xml` metadata embedded in CBZ archives.
 */
export function parseComicInfoXml(xmlText: string): ParsedComicInfo {
  const series = readXmlTag(xmlText, 'Series');
  const title = readXmlTag(xmlText, 'Title');
  const rawNum = readXmlTag(xmlText, 'Number');
  const number = rawNum && Number.isFinite(Number(rawNum)) ? Number(rawNum) : undefined;
  const publisher = readXmlTag(xmlText, 'Publisher');
  const writer = readXmlTag(xmlText, 'Writer');
  const artist =
    readXmlTag(xmlText, 'Penciller') ??
    readXmlTag(xmlText, 'Artist') ??
    readXmlTag(xmlText, 'Inker');
  const rawGenre = readXmlTag(xmlText, 'Genre');
  const genres = rawGenre
    ? rawGenre
        .split(/[,;|]/)
        .map((g) => g.trim())
        .filter(Boolean)
    : undefined;
  const summary = readXmlTag(xmlText, 'Summary');
  const rawYear = readXmlTag(xmlText, 'Year');
  const year =
    rawYear && /^\d{4}$/.test(rawYear) ? Number.parseInt(rawYear, 10) : undefined;
  const rawManga = readXmlTag(xmlText, 'Manga')?.toLowerCase();
  const readingDirection: ReadingDirection | undefined =
    rawManga === 'yes' || rawManga === 'yesandrighttoleft'
      ? 'RTL'
      : rawManga === 'no'
        ? 'LTR'
        : undefined;

  return {
    series,
    title,
    number,
    publisher,
    writer,
    artist,
    genres,
    summary,
    year,
    readingDirection,
  };
}

export function inferBookMetadataFromFilename(filename: string): {
  readonly seriesTitle: string;
  readonly bookTitle: string;
  readonly number: number;
  readonly numberLabel: string;
} {
  const base = filename
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    ?.replace(/\.(cbz|zip)$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || 'Imported Comic';

  const volMatch = /^(.*?)\s*(?:vol(?:ume)?\.?|v|ch(?:apter)?\.?|issue|#)\s*0*(\d+(?:\.\d+)?)\b(.*)$/i.exec(
    base,
  );
  if (volMatch) {
    const seriesTitle = volMatch[1].replace(/[-–:\s]+$/, '').trim() || base;
    const number = Number(volMatch[2]) || 1;
    const isVol = /vol|v\d/i.test(volMatch[0]);
    const numberLabel = isVol
      ? `Vol. ${number}`
      : `Issue #${String(Math.floor(number)).padStart(2, '0')}`;
    const trailing = volMatch[3].replace(/^[-–:\s]+/, '').trim();
    const bookTitle = trailing || `${seriesTitle} ${numberLabel}`;
    return { seriesTitle, bookTitle, number, numberLabel };
  }

  return {
    seriesTitle: base,
    bookTitle: base,
    number: 1,
    numberLabel: 'Issue #01',
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Unpacks a `.cbz` or `.zip` byte buffer client-side using `fflate`, extracts
 * optional `ComicInfo.xml`, and sorts image pages in natural numeric order.
 */
export function parseCbzBytes(
  bytes: Uint8Array,
  filename: string,
): ParsedComicArchive {
  const entries = unzipSync(bytes);
  const entryNames = Object.keys(entries);

  let comicInfo: ParsedComicInfo = {};
  const comicInfoKey = entryNames.find((name) =>
    /(^|\/)comicinfo\.xml$/i.test(name.replace(/\\/g, '/')),
  );
  if (comicInfoKey) {
    const xmlBytes = entries[comicInfoKey];
    const xmlText = new TextDecoder('utf-8').decode(xmlBytes);
    comicInfo = parseComicInfoXml(xmlText);
  }

  const imageNames = entryNames.filter(isImageFilename).sort(naturalCompare);
  if (imageNames.length === 0) {
    throw new Error(
      `No supported image pages (.jpg, .png, .webp, .gif, .avif, .svg) found inside "${filename}".`,
    );
  }

  const inferred = inferBookMetadataFromFilename(filename);
  const issueIdPrefix = `cbz-${Date.now().toString(36)}`;
  const pages: ComicPage[] = imageNames.map((name, idx) => {
    const fileBytes = entries[name];
    const mime = getMimeType(name);
    const shortName = name.replace(/\\/g, '/').split('/').pop() ?? name;
    return {
      id: `${issueIdPrefix}-p${idx + 1}`,
      number: idx + 1,
      filename: shortName,
      title: shortName,
      width: 800,
      height: 1200,
      imageDataUrl: bytesToDataUrl(fileBytes, mime),
    };
  });

  const number = comicInfo.number ?? inferred.number;
  const inferredSeriesTitle = comicInfo.series ?? inferred.seriesTitle;
  const numberLabel =
    comicInfo.readingDirection === 'RTL'
      ? `Vol. ${number}`
      : inferred.numberLabel;
  const inferredBookTitle = comicInfo.title ?? inferred.bookTitle;

  return {
    filename,
    inferredSeriesTitle,
    inferredBookTitle,
    inferredNumber: number,
    inferredNumberLabel: numberLabel,
    comicInfo,
    pages,
    fileSizeBytes: bytes.byteLength,
    sourceFormat: 'CBZ',
  };
}

export async function parseCbzFile(file: File): Promise<ParsedComicArchive> {
  const buffer = await file.arrayBuffer();
  return parseCbzBytes(new Uint8Array(buffer), file.name);
}

export async function parseImageFiles(
  files: readonly File[],
  fallbackSeriesTitle: string = 'Imported Gallery',
): Promise<ParsedComicArchive> {
  const validFiles = files
    .filter((f) => isImageFilename(f.name))
    .sort((a, b) => naturalCompare(a.name, b.name));

  if (validFiles.length === 0) {
    throw new Error('Select at least one image file (.jpg, .png, .webp, .gif, .svg).');
  }

  let totalBytes = 0;
  const issueIdPrefix = `img-${Date.now().toString(36)}`;
  const pages: ComicPage[] = [];

  for (let i = 0; i < validFiles.length; i += 1) {
    const file = validFiles[i];
    const buf = await file.arrayBuffer();
    totalBytes += buf.byteLength;
    const mime = file.type || getMimeType(file.name);
    pages.push({
      id: `${issueIdPrefix}-p${i + 1}`,
      number: i + 1,
      filename: file.name,
      title: file.name,
      width: 800,
      height: 1200,
      imageDataUrl: bytesToDataUrl(new Uint8Array(buf), mime),
    });
  }

  const cleanTitle = fallbackSeriesTitle.trim() || 'Imported Gallery';
  return {
    filename: `${cleanTitle} (${pages.length} images)`,
    inferredSeriesTitle: cleanTitle,
    inferredBookTitle: `${cleanTitle} — Issue #01`,
    inferredNumber: 1,
    inferredNumberLabel: 'Issue #01',
    comicInfo: {},
    pages,
    fileSizeBytes: totalBytes,
    sourceFormat: 'IMAGES',
  };
}

export interface AddImportedArchiveOptions {
  readonly targetSeriesId: string | 'NEW';
  readonly seriesTitle: string;
  readonly bookTitle: string;
  readonly numberLabel: string;
  readonly readingDirection: ReadingDirection;
  readonly publisher?: string;
}

export function addImportedArchiveToLibrary(
  state: KomgaLibraryState,
  archive: ParsedComicArchive,
  options: AddImportedArchiveOptions,
  nowIso: string = new Date().toISOString(),
): { readonly state: KomgaLibraryState; readonly seriesId: string; readonly bookId: string } {
  const coverDataUrl = archive.pages[0]?.imageDataUrl;
  const bookId = `book-import-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  if (options.targetSeriesId !== 'NEW') {
    const target = state.series.find((s) => s.id === options.targetSeriesId);
    if (target) {
      const nextNum =
        target.books.reduce((max, b) => Math.max(max, b.number), 0) + 1;
      const newBook: ComicBook = {
        id: bookId,
        seriesId: target.id,
        number: archive.inferredNumber > nextNum ? archive.inferredNumber : nextNum,
        numberLabel: options.numberLabel.trim() || `Issue #${String(nextNum).padStart(2, '0')}`,
        title: options.bookTitle.trim() || archive.inferredBookTitle,
        releaseDate: nowIso.slice(0, 10),
        summary:
          archive.comicInfo.summary ||
          `Imported locally from ${archive.filename} (${archive.pages.length} pages).`,
        pageCount: archive.pages.length,
        pages: archive.pages,
        coverDataUrl,
        sourceFormat: archive.sourceFormat,
        fileSizeLabel: formatFileSize(archive.fileSizeBytes),
      };

      const nextState: KomgaLibraryState = {
        ...state,
        series: state.series.map((s) =>
          s.id === target.id
            ? {
                ...s,
                coverDataUrl: s.coverDataUrl ?? coverDataUrl,
                books: [...s.books, newBook],
              }
            : s,
        ),
      };
      return { state: nextState, seriesId: target.id, bookId };
    }
  }

  const title = options.seriesTitle.trim() || archive.inferredSeriesTitle;
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28) || 'imported';
  const seriesId = `series-${slug}-${Date.now().toString(36)}`;

  const newBook: ComicBook = {
    id: bookId,
    seriesId,
    number: archive.inferredNumber || 1,
    numberLabel: options.numberLabel.trim() || archive.inferredNumberLabel,
    title: options.bookTitle.trim() || archive.inferredBookTitle,
    releaseDate: nowIso.slice(0, 10),
    summary:
      archive.comicInfo.summary ||
      `Imported locally from ${archive.filename} (${archive.pages.length} pages).`,
    pageCount: archive.pages.length,
    pages: archive.pages,
    coverDataUrl,
    sourceFormat: archive.sourceFormat,
    fileSizeLabel: formatFileSize(archive.fileSizeBytes),
  };

  const newSeries: ComicSeries = {
    id: seriesId,
    title,
    sortTitle: title.replace(/^(the|a|an)\s+/i, '').trim() || title,
    publisher: options.publisher?.trim() || archive.comicInfo.publisher || 'Local Import',
    writer: archive.comicInfo.writer || 'Local Archive',
    artist: archive.comicInfo.artist || archive.comicInfo.writer || 'Local Archive',
    status: 'ONGOING',
    readingDirection: archive.comicInfo.readingDirection ?? options.readingDirection,
    language: 'en',
    year: archive.comicInfo.year ?? new Date().getFullYear(),
    genres: archive.comicInfo.genres?.length ? archive.comicInfo.genres : ['Imported'],
    tags: [archive.sourceFormat.toLowerCase(), 'local-import'],
    summary:
      archive.comicInfo.summary ||
      `Local comic archive imported directly in your browser from ${archive.filename}.`,
    coverDataUrl,
    coverArtKey: coverDataUrl ? undefined : `dynamic-cover:${seriesId}`,
    books: [newBook],
    createdAt: nowIso,
  };

  return {
    state: {
      ...state,
      series: [newSeries, ...state.series],
    },
    seriesId,
    bookId,
  };
}
