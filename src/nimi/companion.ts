import {
  isNimiConnectionRequiredResult,
  requireNimiRuntime,
  type NimiRequireRuntimeBlockedResult,
} from '@nimiplatform/app-shell';
import type { NimiLocalAppTextMessage } from '@nimiplatform/sdk';
import type {
  KomgaBookView,
  KomgaCollectionView,
  KomgaReadListView,
  KomgaSeriesView,
} from './komga-api.js';

export const COMPANION_SLOT_ID = 'companion';

export type CompanionTaskMode = 'recap' | 'reading-order' | 'metadata-helper';

export interface SpoilerSafeSeriesContext {
  readonly isStarted: boolean;
  readonly isAllCompleted: boolean;
  readonly currentBook: KomgaBookView | null;
  readonly currentPage: number;
  readonly currentBookPagesCount: number;
  readonly allowedBooks: readonly KomgaBookView[];
  readonly excludedBookCount: number;
  readonly cutoffSummaryLabel: string;
}

export type CompanionRunResult =
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'canceled'; readonly text: string }
  | { readonly status: 'connection-required'; readonly blocked: NimiRequireRuntimeBlockedResult }
  | { readonly status: 'failed'; readonly message: string; readonly text: string };

/**
 * Strictly slices a Komga series' books/volumes so spoiler-free recaps NEVER expose
 * unread future volumes or summaries beyond the user's current read-progress page.
 */
export function buildSpoilerSafeSeriesContext(series: KomgaSeriesView): SpoilerSafeSeriesContext {
  const orderedBooks = [...series.books].sort(
    (a, b) => a.numberSort - b.numberSort || a.name.localeCompare(b.name),
  );

  if (orderedBooks.length === 0) {
    return {
      isStarted: false,
      isAllCompleted: false,
      currentBook: null,
      currentPage: 0,
      currentBookPagesCount: 0,
      allowedBooks: [],
      excludedBookCount: 0,
      cutoffSummaryLabel: 'No books indexed yet',
    };
  }

  let furthestIdx = -1;
  for (let i = 0; i < orderedBooks.length; i += 1) {
    const rp = orderedBooks[i]!.readProgress;
    if (rp && (rp.completed || rp.page > 0)) {
      furthestIdx = i;
    }
  }

  if (furthestIdx === -1) {
    return {
      isStarted: false,
      isAllCompleted: false,
      currentBook: null,
      currentPage: 0,
      currentBookPagesCount: orderedBooks[0]?.pagesCount ?? 0,
      allowedBooks: [],
      excludedBookCount: orderedBooks.length,
      cutoffSummaryLabel: `Not started yet (0/${orderedBooks.length} volumes read)`,
    };
  }

  const allowedBooks = orderedBooks.slice(0, furthestIdx + 1);
  const excludedBookCount = Math.max(0, orderedBooks.length - allowedBooks.length);
  const currentBook = orderedBooks[furthestIdx]!;
  const currentRp = currentBook.readProgress;
  const currentPage = currentRp?.completed
    ? Math.max(currentBook.pagesCount, currentRp.page)
    : Math.max(0, currentRp?.page ?? 0);
  const isAllCompleted = orderedBooks.every((b) => b.readProgress?.completed === true);

  const pageLabel = currentBook.pagesCount > 0
    ? `p.${currentPage}/${currentBook.pagesCount}`
    : `p.${currentPage}`;
  const cutoffSummaryLabel = isAllCompleted
    ? `Completed all ${orderedBooks.length} volume${orderedBooks.length === 1 ? '' : 's'}`
    : `Up to #${currentBook.number || String(furthestIdx + 1)} "${currentBook.title}" (${currentRp?.completed ? 'Completed' : pageLabel}) · ${excludedBookCount} unread volume${excludedBookCount === 1 ? '' : 's'} withheld`;

  return {
    isStarted: true,
    isAllCompleted,
    currentBook,
    currentPage,
    currentBookPagesCount: currentBook.pagesCount,
    allowedBooks,
    excludedBookCount,
    cutoffSummaryLabel,
  };
}

export function buildCompanionMessages(options: {
  readonly mode: CompanionTaskMode;
  readonly series: KomgaSeriesView;
  readonly allSeries?: readonly KomgaSeriesView[];
  readonly collections?: readonly KomgaCollectionView[];
  readonly readLists?: readonly KomgaReadListView[];
  readonly userPrompt?: string;
}): NimiLocalAppTextMessage[] {
  const { mode, series } = options;
  const spoilerCtx = buildSpoilerSafeSeriesContext(series);

  const authorList = series.authors.length > 0
    ? series.authors.map((a) => (a.role ? `${a.name} (${a.role})` : a.name)).join(', ')
    : '';

  const baseMetadataLines = [
    `Series Title: ${series.title}${series.oneshot ? ' [Oneshot]' : ''}`,
    `Library: ${series.libraryName || series.libraryId}`,
    `Publication Status: ${series.status}`,
    series.publisher ? `Publisher: ${series.publisher}` : null,
    series.language ? `Language: ${series.language}` : null,
    series.readingDirection ? `Reading Direction: ${series.readingDirection}` : null,
    authorList ? `Creators: ${authorList}` : null,
    series.genres.length > 0 ? `Genres: ${series.genres.join(', ')}` : null,
    series.tags.length > 0 ? `Tags: ${series.tags.join(', ')}` : null,
    `Books Indexed: ${series.booksCount} (${series.booksReadCount} read, ${series.booksInProgressCount} in progress, ${series.booksUnreadCount} unread)`,
  ].filter((line): line is string => Boolean(line));

  const systemLines: string[] = [
    'You are the Komga Reading Companion.',
    'Ground every response strictly in the live local Komga SQLite library metadata and read progress provided below.',
    '',
  ];

  if (mode === 'recap') {
    const allowedLines = spoilerCtx.allowedBooks.length > 0
      ? spoilerCtx.allowedBooks.map((book) => {
        const rp = book.readProgress;
        const progressTag = rp?.completed
          ? 'Completed'
          : rp
            ? `In progress: page ${rp.page}/${book.pagesCount || '?'}`
            : 'Unread';
        const briefSummary = book.summary.trim() ? ` — ${book.summary.trim().slice(0, 400)}` : '';
        return `- #${book.number || '?'} ${book.title} [${progressTag}]${briefSummary}`;
      })
      : ['(Reader has not opened any volume yet; provide only a high-level spoiler-free premise from series metadata.)'];

    systemLines.push(
      'CRITICAL SPOILER-FREE GUARDRAIL:',
      `- Read progress boundary: ${spoilerCtx.cutoffSummaryLabel}`,
      `- ${spoilerCtx.excludedBookCount} unread later volume(s) have been intentionally withheld.`,
      '- NEVER reveal, hint at, or summarize plot twists, character fates, or events beyond the reader\'s current volume and page.',
      '- If volume summaries are sparse, stay faithful to the metadata available and note what is recorded.',
      '',
      'Live Series Context:',
      ...baseMetadataLines,
      ...(series.summary.trim() ? ['', 'Series Synopsis:', series.summary.trim().slice(0, 1200)] : []),
      '',
      'Volumes Read / In Progress Up To Current Page:',
      ...allowedLines,
    );
  } else if (mode === 'reading-order') {
    const allOrderedBooks = [...series.books]
      .sort((a, b) => a.numberSort - b.numberSort || a.name.localeCompare(b.name))
      .slice(0, 60)
      .map((book) => {
        const rp = book.readProgress;
        const state = rp?.completed
          ? 'READ'
          : rp && rp.page > 0
            ? `IN PROGRESS (p.${rp.page}/${book.pagesCount || '?'})`
            : 'UNREAD';
        return `- #${book.number || '?'} ${book.title} (${book.pagesCount} pages${book.releaseDate ? `, ${book.releaseDate}` : ''}) [${state}]`;
      });

    const relatedCollections = (options.collections ?? [])
      .filter((c) => c.seriesIds.includes(series.id))
      .map((c) => `- Collection "${c.name}" (${c.ordered ? 'ordered' : 'unordered'}, ${c.seriesIds.length} series)`);

    const seriesBookIds = new Set(series.books.map((b) => b.id));
    const relatedReadLists = (options.readLists ?? [])
      .filter((rl) => rl.bookIds.some((bid) => seriesBookIds.has(bid)))
      .map((rl) => `- Read List "${rl.name}" (${rl.ordered ? 'ordered' : 'unordered'}, ${rl.bookIds.length} books)${rl.summary ? `: ${rl.summary.slice(0, 180)}` : ''}`);

    const otherSeriesSummary = (options.allSeries ?? [])
      .filter((s) => s.id !== series.id)
      .slice(0, 12)
      .map((s) => `- ${s.title} (${s.booksReadCount}/${s.booksCount} read, status: ${s.status})`);

    systemLines.push(
      'TASK: Build a clear, practical, spoiler-free reading-order guide using the live library volumes, collections, and read lists below.',
      'Highlight what the reader has finished, the exact next issue/volume to pick up, and any collection/read-list ordering.',
      '',
      'Selected Series Context:',
      ...baseMetadataLines,
      '',
      'Volumes in Selected Series:',
      ...(allOrderedBooks.length > 0 ? allOrderedBooks : ['(No books indexed yet)']),
      ...(relatedCollections.length > 0 ? ['', 'Collections Including This Series:', ...relatedCollections] : []),
      ...(relatedReadLists.length > 0 ? ['', 'Read Lists Including Volumes From This Series:', ...relatedReadLists] : []),
      ...(otherSeriesSummary.length > 0 ? ['', 'Other Series in Local Komga Library:', ...otherSeriesSummary] : []),
    );
  } else {
    const sampleBooks = [...series.books]
      .sort((a, b) => a.numberSort - b.numberSort)
      .slice(0, 12)
      .map((book) => `- #${book.number || '?'} ${book.title} (${book.pagesCount} pages, ${book.mediaType || 'archive'})${book.summary.trim() ? `: ${book.summary.trim().slice(0, 240)}` : ''}`);

    systemLines.push(
      'TASK: Act as a Komga metadata & tagging helper.',
      'Suggest clean, consistent Komga metadata fields (Genres, Tags, Reading Direction: LEFT_TO_RIGHT / RIGHT_TO_LEFT / VERTICAL / WEBTOON, Publication Status, and a concise spoiler-free Synopsis) grounded in the existing metadata below.',
      'Flag any missing fields clearly so the user can review and copy them into Komga\'s Series Metadata Editor.',
      '',
      'Current Komga Metadata:',
      ...baseMetadataLines,
      ...(series.summary.trim() ? ['', 'Current Synopsis:', series.summary.trim().slice(0, 1200)] : ['', 'Current Synopsis: (empty)']),
      '',
      'Sample Indexed Volumes:',
      ...(sampleBooks.length > 0 ? sampleBooks : ['(No books indexed yet)']),
    );
  }

  const defaultPromptByMode: Record<CompanionTaskMode, string> = {
    recap: 'Give me a concise, spoiler-free recap strictly up to my current volume and page so I can pick up right where I left off.',
    'reading-order': 'Give me a clear reading-order guide for this series based on my current progress, collections, and read lists, highlighting what to read next.',
    'metadata-helper': 'Suggest clean Komga genres, tags, reading direction, and a spoiler-free synopsis to improve this series\' catalog metadata.',
  };

  return [
    { role: 'system', text: systemLines.join('\n') },
    { role: 'user', text: options.userPrompt?.trim() || defaultPromptByMode[mode] },
  ];
}

export async function runCompanionStream(options: {
  readonly mode: CompanionTaskMode;
  readonly series: KomgaSeriesView;
  readonly allSeries?: readonly KomgaSeriesView[];
  readonly collections?: readonly KomgaCollectionView[];
  readonly readLists?: readonly KomgaReadListView[];
  readonly userPrompt?: string;
  readonly signal?: AbortSignal;
  readonly onDelta?: (accumulatedText: string) => void;
  readonly requireRuntime?: typeof requireNimiRuntime;
}): Promise<CompanionRunResult> {
  const requireRuntime = options.requireRuntime ?? requireNimiRuntime;
  const featureName = options.mode === 'recap'
    ? 'Spoiler-Free Reading Recap'
    : options.mode === 'reading-order'
      ? 'Reading-Order Guide'
      : 'Metadata & Tag Helper';

  const runtimeResult = await requireRuntime({
    feature: featureName,
    action: 'ai',
    slotId: COMPANION_SLOT_ID,
  });

  if (isNimiConnectionRequiredResult(runtimeResult)) {
    return { status: 'connection-required', blocked: runtimeResult };
  }
  if (!runtimeResult.ok) {
    return { status: 'failed', message: 'Nimi Runtime is currently unavailable.', text: '' };
  }

  const { scope } = runtimeResult;
  if (options.signal?.aborted || scope.signal.aborted) {
    return { status: 'canceled', text: '' };
  }

  const messages = buildCompanionMessages({
    mode: options.mode,
    series: options.series,
    allSeries: options.allSeries,
    collections: options.collections,
    readLists: options.readLists,
    userPrompt: options.userPrompt,
  });

  const stream = await scope.client.ai.text.streamTurn({
    selection: { slotId: COMPANION_SLOT_ID },
    messages,
    temperature: 0.3,
    maxTokens: 1400,
  });

  let accumulated = '';
  let canceled = false;

  const cancelStream = (): void => {
    if (canceled) return;
    canceled = true;
    void Promise.resolve(stream.cancel()).catch(() => undefined);
  };

  options.signal?.addEventListener('abort', cancelStream, { once: true });
  scope.signal.addEventListener('abort', cancelStream, { once: true });

  try {
    for await (const event of stream) {
      if (canceled || options.signal?.aborted || scope.signal.aborted) {
        cancelStream();
        return { status: 'canceled', text: accumulated };
      }
      if (event.type === 'delta') {
        accumulated += event.text;
        options.onDelta?.(accumulated);
      } else if (event.type === 'failed') {
        return {
          status: 'failed',
          message: event.actionHint || event.reasonCode || 'AI generation failed.',
          text: accumulated,
        };
      } else if (event.type === 'completed') {
        break;
      }
    }
    if (canceled || options.signal?.aborted || scope.signal.aborted) {
      return { status: 'canceled', text: accumulated };
    }
    return { status: 'completed', text: accumulated };
  } catch (error) {
    if (canceled || options.signal?.aborted || scope.signal.aborted) {
      return { status: 'canceled', text: accumulated };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : 'AI generation failed.',
      text: accumulated,
    };
  } finally {
    options.signal?.removeEventListener('abort', cancelStream);
    scope.signal?.removeEventListener('abort', cancelStream);
  }
}
