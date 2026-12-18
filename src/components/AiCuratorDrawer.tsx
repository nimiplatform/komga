import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookPlus,
  CheckCircle2,
  ListPlus,
  Loader2,
  Sparkles,
  Square,
  Wand2,
  X,
} from 'lucide-react';
import {
  SLOT_COMIC_CURATOR,
  streamComicCuratorTurn,
  type StreamComicCuratorOptions,
  type StreamComicCuratorResult,
} from '@/lib/nimi-adapter';
import {
  buildReadListCuratorMessages,
  buildSeriesCatalogMessages,
  parseReadListRecommendations,
  parseSeriesCatalogProposal,
  SAMPLE_CATALOG_BLURB,
  type ValidatedCatalogProposal,
} from '@/lib/nimi-comic-curator';
import type {
  CatalogSeriesDraft,
  CuratedReadListDraft,
  KomgaLibraryState,
} from '@/komga/types';

interface AiCuratorDrawerProps {
  readonly open: boolean;
  readonly state: KomgaLibraryState;
  readonly abortNonce: number;
  readonly onClose: () => void;
  readonly onAddCatalogedSeries: (draft: CatalogSeriesDraft) => void;
  readonly onSaveCuratedReadList: (draft: CuratedReadListDraft) => void;
  readonly streamTurnFn?: (
    options: StreamComicCuratorOptions,
  ) => Promise<StreamComicCuratorResult>;
}

type CuratorTab = 'catalog' | 'readlists';

const CURATOR_PRESETS = [
  'Build a weekend sci-fi & cyberpunk binge order',
  'Suggest what to finish next from my Continue Reading shelf',
  'Curate a cozy late-night mystery & slice-of-life pairing',
];

export const AiCuratorDrawer: React.FC<AiCuratorDrawerProps> = ({
  open,
  state,
  abortNonce,
  onClose,
  onAddCatalogedSeries,
  onSaveCuratedReadList,
  streamTurnFn = streamComicCuratorTurn,
}) => {
  const [tab, setTab] = useState<CuratorTab>('catalog');
  const [blurbInput, setBlurbInput] = useState('');
  const [curatorFocus, setCuratorFocus] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [proposal, setProposal] = useState<ValidatedCatalogProposal | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const [readListDrafts, setReadListDrafts] = useState<readonly CuratedReadListDraft[]>([]);
  const [curatorProse, setCuratorProse] = useState('');

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (abortNonce > 0 && abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setStreaming(false);
    }
  }, [abortNonce]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const stopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setStreaming(false);
  };

  const handleGenerateCatalog = async () => {
    if (streaming || !blurbInput.trim()) return;
    setErrorMessage(null);
    setAppliedNotice(null);
    setProposal(null);
    setStreamedText('');

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setStreaming(true);

    const messages = buildSeriesCatalogMessages(blurbInput, state.series);
    const result = await streamTurnFn({
      feature: 'AI Comic & Manga Curator',
      messages,
      signal: controller.signal,
      onDelta: (_chunk, fullText) => {
        setStreamedText(fullText);
      },
    });

    if (abortControllerRef.current === controller) {
      abortControllerRef.current = null;
      setStreaming(false);
    }

    if (result.status === 'connection-required') {
      setErrorMessage(
        'Connect to Nimi PC and select a text model in the pill above to run the AI Comic & Manga Curator.',
      );
      return;
    }
    if (result.status === 'failed') {
      setErrorMessage(result.message || 'AI cataloging failed. Please try again.');
      return;
    }
    if (result.status === 'canceled') {
      return;
    }

    const validated = parseSeriesCatalogProposal(result.text);
    if (!validated.valid || !validated.draft) {
      setErrorMessage(
        validated.errorSummary ?? 'Could not extract structured series metadata from the AI reply.',
      );
      return;
    }
    setProposal(validated);
  };

  const handleAddSeries = () => {
    if (!proposal?.valid || !proposal.draft) return;
    const title = proposal.draft.title;
    onAddCatalogedSeries(proposal.draft);
    setAppliedNotice(`Added "${title}" to your Komga library.`);
    setProposal(null);
    setBlurbInput('');
    setStreamedText('');
  };

  const handleCurateReadLists = async () => {
    if (streaming) return;
    setErrorMessage(null);
    setAppliedNotice(null);
    setReadListDrafts([]);
    setCuratorProse('');
    setStreamedText('');

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setStreaming(true);

    const messages = buildReadListCuratorMessages(state, curatorFocus);
    const result = await streamTurnFn({
      feature: 'AI Reading Order & Next-Read Curator',
      messages,
      signal: controller.signal,
      onDelta: (_chunk, fullText) => {
        setStreamedText(fullText);
      },
    });

    if (abortControllerRef.current === controller) {
      abortControllerRef.current = null;
      setStreaming(false);
    }

    if (result.status === 'connection-required') {
      setErrorMessage(
        'Connect to Nimi PC and select a text model in the pill above to curate custom Read Lists.',
      );
      return;
    }
    if (result.status === 'failed') {
      setErrorMessage(result.message || 'Read list curation failed. Please try again.');
      return;
    }
    if (result.status === 'canceled') {
      return;
    }

    const drafts = parseReadListRecommendations(result.text, state);
    const prose = result.text.replace(/```(?:json)?[\s\S]*?```/gi, '').trim();
    setCuratorProse(prose);
    setReadListDrafts(drafts);
    if (drafts.length === 0 && !prose) {
      setErrorMessage('The AI response was empty. Try running the curator again.');
    }
  };

  const totalBooks = state.series.reduce((sum, s) => sum + s.books.length, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="komga-ai-drawer-title"
    >
      <div
        data-testid="komga-ai-drawer"
        className="flex h-full w-full max-w-xl flex-col border-l"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-card)',
          boxShadow: 'var(--shadow-pop)',
        }}
      >
        {/* Header with ONLY mounted <nimi-model-pill> in the entire App */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: 'var(--border-card)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--km-accent-soft)', color: 'var(--km-accent)' }}
            >
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h2 id="komga-ai-drawer-title" className="truncate text-sm font-extrabold">
                AI Comic &amp; Manga Curator
              </h2>
              <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                AI-generated catalog &amp; read-order drafts — review before adding
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <nimi-model-pill slot-id={SLOT_COMIC_CURATOR} />
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Close AI Comic & Manga Curator drawer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="border-b px-5 py-3" style={{ borderColor: 'var(--border-card)' }}>
          <div
            className="grid grid-cols-2 gap-1 rounded-xl border p-1"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-card)' }}
          >
            <button
              type="button"
              onClick={() => {
                setTab('catalog');
                setErrorMessage(null);
              }}
              className="rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer"
              style={
                tab === 'catalog'
                  ? { backgroundColor: 'var(--bg-card)', color: 'var(--km-primary)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              Spoiler-Free Cataloging
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('readlists');
                setErrorMessage(null);
              }}
              className="rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer"
              style={
                tab === 'readlists'
                  ? { backgroundColor: 'var(--bg-card)', color: 'var(--km-primary)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              Reading Order Curator
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {errorMessage && (
            <div
              data-testid="komga-ai-error"
              className="flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-medium"
              style={{
                backgroundColor: 'var(--km-accent-soft)',
                borderColor: 'var(--km-accent)',
                color: 'var(--km-accent)',
              }}
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {appliedNotice && (
            <div
              className="flex items-center gap-2 rounded-xl border px-3.5 py-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--km-emerald-soft)',
                borderColor: 'var(--km-emerald)',
                color: 'var(--km-emerald)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{appliedNotice}</span>
            </div>
          )}

          {tab === 'catalog' ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="komga-ai-input" className="text-xs font-bold">
                    Paste Rough Collector Notes or Volume Blurb
                  </label>
                  <button
                    type="button"
                    data-testid="komga-ai-sample-btn"
                    onClick={() => {
                      setBlurbInput(SAMPLE_CATALOG_BLURB);
                      setErrorMessage(null);
                      setAppliedNotice(null);
                    }}
                    className="km-btn-secondary rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  >
                    Use Sample Blurb
                  </button>
                </div>

                <textarea
                  id="komga-ai-input"
                  data-testid="komga-ai-input"
                  rows={5}
                  value={blurbInput}
                  onChange={(e) => setBlurbInput(e.target.value)}
                  placeholder='e.g. "Tidebound Clockwork (2025, ongoing RTL manga) by Aoi Nakamura — apprentice horologist repairing diving bells..."'
                  className="km-input w-full rounded-xl p-3 text-xs leading-relaxed"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Extracts title, creators, genres, RTL/LTR, spoiler-free synopsis &amp; issues
                  </span>

                  {streaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      className="km-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Square className="h-3.5 w-3.5" />
                      Stop
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="komga-ai-generate-btn"
                      disabled={!blurbInput.trim()}
                      onClick={() => void handleGenerateCatalog()}
                      className="km-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Catalog Series
                    </button>
                  )}
                </div>
              </div>

              {streaming && (
                <div
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div
                    className="flex items-center gap-2 text-xs font-semibold"
                    style={{ color: 'var(--km-primary)' }}
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Structuring spoiler-free series catalog metadata...
                  </div>
                  {streamedText && (
                    <pre
                      className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {streamedText}
                    </pre>
                  )}
                </div>
              )}

              {proposal?.valid && proposal.draft && (
                <div
                  className="rounded-xl border p-4 space-y-3.5"
                  style={{ borderColor: 'var(--km-primary)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className="text-[10px] font-extrabold uppercase tracking-wider"
                        style={{ color: 'var(--km-primary)' }}
                      >
                        Spoiler-Free Catalog Ready
                      </span>
                      <h3 className="mt-0.5 text-base font-black">{proposal.draft.title}</h3>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {proposal.draft.writer}
                        {proposal.draft.artist !== proposal.draft.writer
                          ? ` / ${proposal.draft.artist}`
                          : ''}{' '}
                        · {proposal.draft.publisher} · {proposal.draft.year}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className="rounded-md px-2 py-0.5 text-[10px] font-extrabold"
                        style={{ backgroundColor: 'var(--km-primary-soft)', color: 'var(--km-primary)' }}
                      >
                        {proposal.draft.readingDirection}
                      </span>
                      <span
                        className="rounded-md px-2 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: 'var(--km-gold-soft)', color: 'var(--km-secondary)' }}
                      >
                        {proposal.draft.status}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {proposal.draft.spoilerFreeSynopsis}
                  </p>

                  {proposal.draft.recapHighlights.length > 0 && (
                    <ul className="list-disc pl-4 space-y-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {proposal.draft.recapHighlights.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {proposal.draft.genres.map((g) => (
                      <span
                        key={g}
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: 'var(--km-primary-soft)', color: 'var(--km-primary)' }}
                      >
                        {g}
                      </span>
                    ))}
                    {proposal.draft.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                        style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-muted)' }}
                      >
                        #{t}
                      </span>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <div
                      className="text-[11px] font-bold uppercase tracking-wide"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Cataloged Issues ({proposal.draft.issues.length})
                    </div>
                    {proposal.draft.issues.map((issue) => (
                      <div
                        key={`${issue.numberLabel}-${issue.title}`}
                        className="rounded-lg border px-3 py-2 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-card)',
                        }}
                      >
                        <div className="font-bold">
                          {issue.numberLabel} · {issue.title}
                        </div>
                        <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {issue.summary}
                        </p>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    data-testid="komga-ai-add-btn"
                    onClick={handleAddSeries}
                    className="km-btn-accent inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold cursor-pointer"
                  >
                    <BookPlus className="h-4 w-4" />
                    Add Series to Library
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div
                className="rounded-xl border p-3.5 text-xs space-y-1"
                style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-subtle)' }}
              >
                <div className="font-bold">Grounded Bookshelf Context Sent on Demand</div>
                <div className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {state.series.length} Series · {totalBooks} Issues/Volumes ·{' '}
                  {state.readLists.length} Existing Read Lists
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CURATOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCuratorFocus(preset)}
                    className="km-btn-secondary rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <textarea
                rows={2}
                value={curatorFocus}
                onChange={(e) => setCuratorFocus(e.target.value)}
                placeholder="Optional mood or reading goal (e.g. fast-paced cyberpunk arc before Noir)"
                className="km-input w-full rounded-xl p-3 text-xs"
              />

              <div className="flex justify-end gap-2">
                {streaming ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    className="km-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleCurateReadLists()}
                    className="km-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Curate Reading Order
                  </button>
                )}
              </div>

              {streaming && (
                <div
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div
                    className="flex items-center gap-2 text-xs font-semibold"
                    style={{ color: 'var(--km-primary)' }}
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Curating themed Read Lists from your shelves...
                  </div>
                  {streamedText && (
                    <pre
                      className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {streamedText}
                    </pre>
                  )}
                </div>
              )}

              {curatorProse && (
                <div
                  className="rounded-xl border p-3.5 text-xs leading-relaxed"
                  style={{ borderColor: 'var(--border-card)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  {curatorProse}
                </div>
              )}

              {readListDrafts.length > 0 && (
                <div className="space-y-3">
                  {readListDrafts.map((rl, idx) => (
                    <div
                      key={`${rl.name}-${idx}`}
                      className="rounded-xl border p-4 space-y-2.5"
                      style={{
                        borderColor: 'var(--border-card)',
                        backgroundColor: 'var(--bg-card)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold">{rl.name}</span>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--km-primary-soft)',
                            color: 'var(--km-primary)',
                          }}
                        >
                          {rl.theme}
                        </span>
                      </div>
                      {rl.rationale && (
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {rl.rationale}
                        </p>
                      )}
                      <ol className="list-decimal pl-5 space-y-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                        {rl.bookLabels.map((lbl, li) => (
                          <li key={li}>{lbl}</li>
                        ))}
                      </ol>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveCuratedReadList(rl);
                          setAppliedNotice(`Saved Read List "${rl.name}" to your Read Lists shelf.`);
                        }}
                        className="km-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
                      >
                        <ListPlus className="h-3.5 w-3.5" />
                        Save as Read List
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
