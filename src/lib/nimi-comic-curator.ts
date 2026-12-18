import type { NimiLocalAppTextMessage } from '@nimiplatform/sdk/app';
import { getBookProgress, getSeriesProgress } from '@/komga/engine';
import type {
  CatalogIssueDraft,
  CatalogSeriesDraft,
  ComicSeries,
  CuratedReadListDraft,
  KomgaLibraryState,
  ReadingDirection,
  SeriesStatus,
} from '@/komga/types';

export const SAMPLE_CATALOG_BLURB =
  'Tidebound Clockwork (2025, ongoing manga, right-to-left) by Aoi Nakamura, published by Kuroshio Comics. Two volumes so far: Vol. 1 "The Brass Lighthouse" and Vol. 2 "Currents of Glass". Follows apprentice horologist Kai who repairs wind-up diving bells along a submerged coastal archipelago—keep synopsis completely spoiler-free, tag with steampunk, ocean-adventure, and manga.';

export interface ValidatedCatalogProposal {
  readonly valid: boolean;
  readonly draft: CatalogSeriesDraft | null;
  readonly errorSummary: string | null;
}

export function extractJsonBlock(rawText: string): string | null {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]?.trim()) {
    return fenced[1].trim();
  }
  const firstBrace = rawText.indexOf('{');
  const firstBracket = rawText.indexOf('[');
  const start =
    firstBracket >= 0 && (firstBrace < 0 || firstBracket < firstBrace)
      ? firstBracket
      : firstBrace;
  if (start < 0) return null;
  const closeChar = rawText[start] === '[' ? ']' : '}';
  const end = rawText.lastIndexOf(closeChar);
  if (end <= start) return null;
  return rawText.slice(start, end + 1).trim();
}

export function buildSeriesCatalogMessages(
  blurbText: string,
  existingSeries: readonly ComicSeries[],
): readonly NimiLocalAppTextMessage[] {
  const existingTitles = existingSeries.map((s) => s.title).join(', ');
  return [
    {
      role: 'system',
      text: [
        'You are Komga AI Comic & Manga Curator.',
        'Convert rough collector notes or a volume blurb into strict structured catalog metadata with a spoiler-free synopsis.',
        existingTitles ? `Existing library titles (for tone/genre alignment): ${existingTitles}` : '',
        '',
        'Respond with ONLY a single fenced ```json object using this exact schema:',
        '{',
        '  "title": "Series Title",',
        '  "publisher": "Publisher Name",',
        '  "writer": "Writer Name",',
        '  "artist": "Artist Name",',
        '  "status": "ONGOING | COMPLETED | HIATUS",',
        '  "readingDirection": "RTL | LTR | VERTICAL",',
        '  "year": 2025,',
        '  "language": "en",',
        '  "genres": ["Steampunk", "Adventure"],',
        '  "tags": ["manga", "spoiler-free", "clockwork"],',
        '  "spoilerFreeSynopsis": "2-3 crisp spoiler-free sentences describing premise and atmosphere without revealing twists or endings.",',
        '  "recapHighlights": ["Setting hook without spoilers", "Protagonist goal"],',
        '  "issues": [',
        '    {',
        '      "number": 1,',
        '      "numberLabel": "Vol. 1",',
        '      "title": "Opening Volume Title",',
        '      "summary": "Brief spoiler-free volume hook.",',
        '      "pageCount": 4',
        '    }',
        '  ]',
        '}',
        '',
        'Rules:',
        '- NEVER include plot twists or ending spoilers.',
        '- Use RTL for Japanese manga, VERTICAL for webtoons/scroll strips, LTR for Western comics / Bande Dessinée.',
        '- Always include at least 1 issue in "issues".',
        '- Return ONLY valid JSON inside ```json ... ```.',
      ]
        .filter(Boolean)
        .join('\n'),
    },
    {
      role: 'user',
      text: blurbText.trim(),
    },
  ];
}

function normalizeStatus(raw: unknown): SeriesStatus {
  const upper = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (upper === 'COMPLETED' || upper === 'ENDED' || upper === 'FINISHED') return 'COMPLETED';
  if (upper === 'HIATUS' || upper === 'PAUSED') return 'HIATUS';
  return 'ONGOING';
}

function normalizeDirection(raw: unknown): ReadingDirection {
  const upper = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (upper === 'RTL' || upper === 'RIGHT-TO-LEFT' || upper === 'RIGHT_TO_LEFT' || upper === 'MANGA') {
    return 'RTL';
  }
  if (upper === 'VERTICAL' || upper === 'WEBTOON' || upper === 'STRIP') {
    return 'VERTICAL';
  }
  return 'LTR';
}

function normalizeStringList(raw: unknown, lowercase: boolean = false): string[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(/[,;|]/)
      : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().replace(/^#/, '');
    if (!cleaned) continue;
    const normalized = lowercase ? cleaned.toLowerCase() : cleaned;
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(normalized);
    }
  }
  return out;
}

/**
 * Parses and validates a structured AI Series Cataloging JSON response.
 */
export function parseSeriesCatalogProposal(rawText: string): ValidatedCatalogProposal {
  const jsonText = extractJsonBlock(rawText);
  if (!jsonText) {
    return {
      valid: false,
      draft: null,
      errorSummary:
        'Could not find structured JSON in the AI reply. Try describing the series title, creators, and premise.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      valid: false,
      draft: null,
      errorSummary: 'AI response contained malformed JSON. Please retry cataloging.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      draft: null,
      errorSummary: 'Expected a JSON object describing the comic or manga series.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  const root =
    obj.series && typeof obj.series === 'object' && !Array.isArray(obj.series)
      ? (obj.series as Record<string, unknown>)
      : obj;

  const title =
    typeof root.title === 'string' && root.title.trim()
      ? root.title.trim()
      : typeof root.name === 'string' && root.name.trim()
        ? root.name.trim()
        : '';

  if (!title) {
    return {
      valid: false,
      draft: null,
      errorSummary: 'Missing required "title" in the AI catalog metadata.',
    };
  }

  const readingDirection = normalizeDirection(
    root.readingDirection ?? root.reading_direction ?? root.direction,
  );
  const status = normalizeStatus(root.status);
  const publisher =
    typeof root.publisher === 'string' && root.publisher.trim()
      ? root.publisher.trim()
      : 'Independent Press';
  const writer =
    typeof root.writer === 'string' && root.writer.trim()
      ? root.writer.trim()
      : typeof root.author === 'string' && root.author.trim()
        ? root.author.trim()
        : 'Unknown';
  const artist =
    typeof root.artist === 'string' && root.artist.trim()
      ? root.artist.trim()
      : writer;
  const rawYear = typeof root.year === 'number' ? root.year : Number(root.year);
  const year =
    Number.isFinite(rawYear) && rawYear >= 1900 && rawYear <= 2100
      ? Math.round(rawYear)
      : new Date().getFullYear();
  const language =
    typeof root.language === 'string' && root.language.trim()
      ? root.language.trim().toLowerCase()
      : 'en';
  const genres = normalizeStringList(root.genres);
  const tags = normalizeStringList(root.tags, true);
  const spoilerFreeSynopsis =
    typeof root.spoilerFreeSynopsis === 'string' && root.spoilerFreeSynopsis.trim()
      ? root.spoilerFreeSynopsis.trim()
      : typeof root.synopsis === 'string' && root.synopsis.trim()
        ? root.synopsis.trim()
        : typeof root.summary === 'string' && root.summary.trim()
          ? root.summary.trim()
          : `${title} cataloged in Komga.`;
  const recapHighlights = normalizeStringList(
    root.recapHighlights ?? root.highlights ?? root.recap_highlights,
  );

  const rawIssues = Array.isArray(root.issues)
    ? root.issues
    : Array.isArray(root.volumes)
      ? root.volumes
      : Array.isArray(root.books)
        ? root.books
        : [];

  const issues: CatalogIssueDraft[] = [];
  for (let i = 0; i < rawIssues.length; i += 1) {
    const item = rawIssues[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const iObj = item as Record<string, unknown>;
    const num =
      typeof iObj.number === 'number' && Number.isFinite(iObj.number)
        ? iObj.number
        : i + 1;
    const defaultLabel =
      readingDirection === 'RTL'
        ? `Vol. ${num}`
        : `Issue #${String(Math.floor(num)).padStart(2, '0')}`;
    const numberLabel =
      typeof iObj.numberLabel === 'string' && iObj.numberLabel.trim()
        ? iObj.numberLabel.trim()
        : defaultLabel;
    const issueTitle =
      typeof iObj.title === 'string' && iObj.title.trim()
        ? iObj.title.trim()
        : `${title} ${numberLabel}`;
    const issueSummary =
      typeof iObj.summary === 'string' && iObj.summary.trim()
        ? iObj.summary.trim()
        : spoilerFreeSynopsis;
    const rawPages =
      typeof iObj.pageCount === 'number' && Number.isFinite(iObj.pageCount)
        ? Math.max(3, Math.min(6, Math.round(iObj.pageCount)))
        : 4;
    issues.push({
      number: num,
      numberLabel,
      title: issueTitle,
      summary: issueSummary,
      pageCount: rawPages,
    });
  }

  if (issues.length === 0) {
    issues.push({
      number: 1,
      numberLabel: readingDirection === 'RTL' ? 'Vol. 1' : 'Issue #01',
      title: `${title} — Opening Volume`,
      summary: spoilerFreeSynopsis,
      pageCount: 4,
    });
  }

  return {
    valid: true,
    draft: {
      title,
      publisher,
      writer,
      artist,
      status,
      readingDirection,
      year,
      language,
      genres: genres.length > 0 ? genres : ['Comics'],
      tags: tags.length > 0 ? tags : ['cataloged'],
      spoilerFreeSynopsis,
      recapHighlights,
      issues,
    },
    errorSummary: null,
  };
}

export function buildReadListCuratorMessages(
  state: KomgaLibraryState,
  focusPrompt: string = '',
): readonly NimiLocalAppTextMessage[] {
  const snapshot = state.series.map((series) => {
    const sp = getSeriesProgress(series, state.progressByBookId);
    return {
      seriesId: series.id,
      title: series.title,
      status: series.status,
      readingDirection: series.readingDirection,
      genres: series.genres,
      readStatus: sp.status,
      completionPct: sp.percent,
      books: series.books.map((book) => {
        const bp = getBookProgress(book, state.progressByBookId);
        return {
          bookId: book.id,
          numberLabel: book.numberLabel,
          title: book.title,
          readStatus: bp.status,
          currentPage: bp.currentPage,
          pageCount: bp.pageCount,
        };
      }),
    };
  });

  const userGoal = focusPrompt.trim()
    ? `Curator goal: ${focusPrompt.trim()}`
    : 'Recommend 2–3 themed Read Lists and optimal reading orders based on my current library shelves and reading progress.';

  return [
    {
      role: 'system',
      text: [
        'You are Komga AI Reading Order & Next-Read Curator.',
        'Build custom themed Read Lists using ONLY the exact `bookId` values present in the user library snapshot.',
        'Never invent bookIds or spoilers.',
        'Respond with a brief 1–2 sentence curator note followed by a fenced ```json array of 2–3 recommendations:',
        '[{"name":"Read List Name","theme":"Theme Tag","rationale":"Why this reading order works","bookIds":["book-id-1","book-id-2"]}]',
      ].join('\n'),
    },
    {
      role: 'user',
      text: `${userGoal}\n\nKomga Library Snapshot:\n${JSON.stringify(snapshot, null, 2)}`,
    },
  ];
}

export function parseReadListRecommendations(
  rawText: string,
  state: KomgaLibraryState,
): readonly CuratedReadListDraft[] {
  const jsonText = extractJsonBlock(rawText);
  if (!jsonText) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return [];
  }

  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { readLists?: unknown }).readLists)
      ? (parsed as { readLists: unknown[] }).readLists
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { recommendations?: unknown }).recommendations)
        ? (parsed as { recommendations: unknown[] }).recommendations
        : [];

  const bookLabelById = new Map<string, string>();
  const bookIdByTitleLower = new Map<string, string>();
  for (const s of state.series) {
    for (const b of s.books) {
      bookLabelById.set(b.id, `${s.title} · ${b.numberLabel}: ${b.title}`);
      bookIdByTitleLower.set(b.title.toLowerCase(), b.id);
      bookIdByTitleLower.set(`${s.title} ${b.numberLabel}`.toLowerCase(), b.id);
    }
  }

  const out: CuratedReadListDraft[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    const theme =
      typeof obj.theme === 'string' && obj.theme.trim() ? obj.theme.trim() : 'Curated Arc';
    const rationale =
      typeof obj.rationale === 'string' && obj.rationale.trim()
        ? obj.rationale.trim()
        : typeof obj.description === 'string'
          ? obj.description.trim()
          : '';
    const rawIds = Array.isArray(obj.bookIds)
      ? obj.bookIds
      : Array.isArray(obj.books)
        ? obj.books
        : [];

    const matchedIds: string[] = [];
    const seen = new Set<string>();
    for (const entry of rawIds) {
      if (typeof entry !== 'string') continue;
      const trimmed = entry.trim();
      const resolved = bookLabelById.has(trimmed)
        ? trimmed
        : bookIdByTitleLower.get(trimmed.toLowerCase());
      if (resolved && !seen.has(resolved)) {
        seen.add(resolved);
        matchedIds.push(resolved);
      }
    }

    if (name && matchedIds.length > 0) {
      out.push({
        name,
        theme,
        rationale,
        bookIds: matchedIds,
        bookLabels: matchedIds.map((id) => bookLabelById.get(id) ?? id),
      });
    }
  }

  return out;
}
