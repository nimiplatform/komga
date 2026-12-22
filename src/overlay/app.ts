import {
  fetchKomgaLibrarySnapshot,
  fetchKomgaRuntimeInfo,
  openKomgaDataDir,
  type KomgaCollectionView,
  type KomgaReadListView,
  type KomgaSeriesView,
} from '../nimi/komga-api.js';
import {
  buildSpoilerSafeSeriesContext,
  runCompanionStream,
  type CompanionTaskMode,
} from '../nimi/companion.js';
import {
  attachKomgaScopeLifecycle,
  type KomgaShellLifecycleTarget,
} from '../nimi/shell-bootstrap.js';

const SPARK_ICON_SVG = `<svg class="komga-ai-trigger-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/>
  <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z"/>
</svg>`;

const COMPANION_MODES: readonly {
  readonly mode: CompanionTaskMode;
  readonly label: string;
  readonly ctaLabel: string;
  readonly prompt: string;
}[] = [
  {
    mode: 'recap',
    label: 'Spoiler-Free Recap',
    ctaLabel: 'Generate Recap',
    prompt: 'Give me a concise, spoiler-free recap strictly up to my current volume and page so I can pick up right where I left off.',
  },
  {
    mode: 'reading-order',
    label: 'Reading-Order Guide',
    ctaLabel: 'Build Reading Order',
    prompt: 'Give me a practical reading-order guide for this series based on my indexed volumes, progress, collections, and read lists, highlighting what to read next.',
  },
  {
    mode: 'metadata-helper',
    label: 'Metadata & Tag Helper',
    ctaLabel: 'Suggest Metadata',
    prompt: 'Suggest clean Komga genres, tags, reading direction, and a spoiler-free synopsis to enrich this series\' metadata.',
  },
];

export interface KomgaOverlayController {
  readonly openDrawer: () => void;
  readonly closeDrawer: () => void;
  readonly getMode: () => CompanionTaskMode;
  readonly getOutputText: () => string;
  readonly destroy: () => void;
}

function renderSafeMarkdownInto(container: HTMLElement, text: string, emptyHint: string): void {
  container.replaceChildren();
  const trimmed = text.trim();
  if (!trimmed) {
    const p = document.createElement('p');
    p.className = 'komga-ai-output-empty';
    p.textContent = emptyHint;
    container.appendChild(p);
    return;
  }

  const lines = trimmed.split(/\r?\n/u);
  let activeList: HTMLUListElement | null = null;
  let inCodeBlock = false;
  let codeLines: string[] = [];

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith('```')) {
      activeList = null;
      if (inCodeBlock) {
        const pre = document.createElement('pre');
        pre.textContent = codeLines.join('\n');
        container.appendChild(pre);
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    const line = rawLine.trim();
    if (!line) {
      activeList = null;
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/u);
    if (headingMatch?.[1]) {
      activeList = null;
      const h = document.createElement('h4');
      h.textContent = headingMatch[1].replace(/\*\*/gu, '');
      container.appendChild(h);
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/u);
    if (bulletMatch?.[1]) {
      if (!activeList) {
        activeList = document.createElement('ul');
        container.appendChild(activeList);
      }
      const li = document.createElement('li');
      li.textContent = bulletMatch[1].replace(/\*\*/gu, '');
      activeList.appendChild(li);
      continue;
    }

    activeList = null;
    const p = document.createElement('p');
    p.textContent = line.replace(/\*\*/gu, '');
    container.appendChild(p);
  }

  if (inCodeBlock && codeLines.length > 0) {
    const pre = document.createElement('pre');
    pre.textContent = codeLines.join('\n');
    container.appendChild(pre);
  }
}

export function mountKomgaOverlayApp(
  mountPoint: HTMLElement,
  options: {
    readonly skipIframeBoot?: boolean;
    readonly requireRuntime?: Parameters<typeof runCompanionStream>[0]['requireRuntime'];
    readonly fetchImpl?: typeof fetch;
  } = {},
): KomgaOverlayController {
  mountPoint.replaceChildren();
  const fetchImpl = options.fetchImpl ?? fetch;

  const root = document.createElement('div');
  root.className = 'komga-shell-root';

  const iframe = document.createElement('iframe');
  iframe.className = 'komga-viewport';
  iframe.dataset.testid = 'komga-viewport';
  iframe.title = 'Komga';
  iframe.allow = 'clipboard-read; clipboard-write; fullscreen';

  const bootOverlay = document.createElement('div');
  bootOverlay.className = 'komga-boot-overlay';
  if (options.skipIframeBoot) {
    bootOverlay.classList.add('is-hidden');
  }
  const spinner = document.createElement('div');
  spinner.className = 'komga-boot-spinner';
  const bootText = document.createElement('span');
  bootText.textContent = 'Starting Komga server…';
  bootOverlay.append(spinner, bootText);

  // Single unobtrusive floating trigger — zero permanent Nimi status bar or fake model pills.
  const triggerBtn = document.createElement('button');
  triggerBtn.type = 'button';
  triggerBtn.className = 'komga-ai-trigger';
  triggerBtn.dataset.testid = 'nimi-komga-companion-btn';
  triggerBtn.setAttribute('aria-label', 'Open Reading Companion');
  triggerBtn.setAttribute('aria-expanded', 'false');
  triggerBtn.title = 'Reading Companion (Alt+K)';
  triggerBtn.innerHTML = `${SPARK_ICON_SVG}<span>Reading Companion</span>`;

  const backdrop = document.createElement('div');
  backdrop.className = 'komga-ai-backdrop';

  const drawer = document.createElement('aside');
  drawer.className = 'komga-ai-drawer';
  drawer.dataset.testid = 'nimi-komga-companion-drawer';
  drawer.setAttribute('aria-label', 'Reading Companion');
  drawer.setAttribute('aria-hidden', 'true');

  // Header
  const header = document.createElement('div');
  header.className = 'komga-ai-header';
  const headerLeft = document.createElement('div');
  headerLeft.className = 'komga-ai-header-left';
  const titleEl = document.createElement('h2');
  titleEl.className = 'komga-ai-title';
  titleEl.textContent = 'Reading Companion';
  const subtitleEl = document.createElement('p');
  subtitleEl.className = 'komga-ai-subtitle';
  subtitleEl.textContent = 'Grounded in your live Komga SQLite library and reading progress.';
  headerLeft.append(titleEl, subtitleEl);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'komga-ai-close';
  closeBtn.dataset.testid = 'nimi-komga-companion-close';
  closeBtn.setAttribute('aria-label', 'Close Reading Companion');
  closeBtn.textContent = '×';
  header.append(headerLeft, closeBtn);

  // Body
  const body = document.createElement('div');
  body.className = 'komga-ai-body';

  const libraryBar = document.createElement('div');
  libraryBar.className = 'komga-library-bar';
  const seriesLabel = document.createElement('label');
  seriesLabel.className = 'komga-field-label';
  seriesLabel.htmlFor = 'nimi-komga-series-select';
  seriesLabel.textContent = 'Series';

  const selectRow = document.createElement('div');
  selectRow.className = 'komga-select-row';
  const seriesSelect = document.createElement('select');
  seriesSelect.id = 'nimi-komga-series-select';
  seriesSelect.className = 'komga-select';
  seriesSelect.dataset.testid = 'nimi-komga-series-select';

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'komga-btn komga-btn-ghost';
  refreshBtn.dataset.testid = 'nimi-komga-refresh-btn';
  refreshBtn.textContent = 'Refresh';
  selectRow.append(seriesSelect, refreshBtn);

  const seriesContextCard = document.createElement('div');
  seriesContextCard.className = 'komga-context-card';
  seriesContextCard.dataset.testid = 'nimi-komga-series-context';

  libraryBar.append(seriesLabel, selectRow, seriesContextCard);

  const panelSection = document.createElement('div');
  panelSection.className = 'komga-panel-section';

  const modesRow = document.createElement('div');
  modesRow.className = 'komga-ai-chips';

  const promptTextarea = document.createElement('textarea');
  promptTextarea.className = 'komga-ai-textarea';
  promptTextarea.dataset.testid = 'nimi-komga-prompt';
  promptTextarea.rows = 3;
  promptTextarea.placeholder = 'Ask for a spoiler-free recap up to your current page, a reading-order guide, or metadata/tag suggestions…';

  const actionsRow = document.createElement('div');
  actionsRow.className = 'komga-ai-actions';
  const runBtn = document.createElement('button');
  runBtn.type = 'button';
  runBtn.className = 'komga-btn komga-btn-primary';
  runBtn.dataset.testid = 'nimi-komga-run-btn';
  runBtn.textContent = 'Generate Recap';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'komga-btn is-hidden';
  cancelBtn.dataset.testid = 'nimi-komga-cancel-btn';
  cancelBtn.textContent = 'Cancel';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'komga-btn komga-btn-ghost is-hidden';
  copyBtn.dataset.testid = 'nimi-komga-copy-btn';
  copyBtn.textContent = 'Copy';

  actionsRow.append(runBtn, cancelBtn, copyBtn);

  const statusLine = document.createElement('div');
  statusLine.className = 'komga-status-line';
  statusLine.dataset.testid = 'nimi-komga-status';

  const outputBox = document.createElement('div');
  outputBox.className = 'komga-ai-output';
  outputBox.dataset.testid = 'nimi-komga-output';
  outputBox.setAttribute('aria-live', 'polite');

  panelSection.append(modesRow, promptTextarea, actionsRow, statusLine, outputBox);

  // Footer
  const footer = document.createElement('div');
  footer.className = 'komga-ai-footer';
  const aiNotice = document.createElement('span');
  aiNotice.className = 'komga-ai-notice';
  aiNotice.textContent = 'AI recaps, reading orders, and tag suggestions are assistive drafts—review before editing Komga metadata.';
  const openDirBtn = document.createElement('button');
  openDirBtn.type = 'button';
  openDirBtn.className = 'komga-btn komga-btn-ghost';
  openDirBtn.dataset.testid = 'nimi-komga-open-dir-btn';
  openDirBtn.textContent = 'Data folder';
  footer.append(aiNotice, openDirBtn);

  body.append(libraryBar, panelSection);
  drawer.append(header, body, footer);
  root.append(iframe, bootOverlay, triggerBtn, backdrop, drawer);
  mountPoint.appendChild(root);

  // State
  let drawerOpen = false;
  let activeMode: CompanionTaskMode = 'recap';
  let serverClaimed = false;
  let seriesList: readonly KomgaSeriesView[] = [];
  let collections: readonly KomgaCollectionView[] = [];
  let readLists: readonly KomgaReadListView[] = [];
  let selectedSeriesId = '';
  let outputText = '';
  let activeAbort: AbortController | null = null;
  let accountEpoch = 0;
  let bootPollTimer: ReturnType<typeof setTimeout> | null = null;
  let destroyed = false;

  const chipButtons = new Map<CompanionTaskMode, HTMLButtonElement>();

  const getSelectedSeries = (): KomgaSeriesView | null =>
    seriesList.find((entry) => entry.id === selectedSeriesId) ?? seriesList[0] ?? null;

  const setStatus = (message: string, tone: 'neutral' | 'error' | 'success' = 'neutral'): void => {
    statusLine.textContent = message;
    statusLine.className = `komga-status-line${tone === 'error' ? ' is-error' : tone === 'success' ? ' is-success' : ''}`;
  };

  const setMode = (nextMode: CompanionTaskMode, fillDefaultPrompt = false): void => {
    activeMode = nextMode;
    const descriptor = COMPANION_MODES.find((m) => m.mode === nextMode) ?? COMPANION_MODES[0]!;
    for (const [modeKey, btn] of chipButtons.entries()) {
      btn.classList.toggle('is-active', modeKey === activeMode);
    }
    if (!activeAbort) {
      runBtn.textContent = descriptor.ctaLabel;
    }
    if (fillDefaultPrompt) {
      promptTextarea.value = descriptor.prompt;
    }
  };

  const renderSeriesContext = (): void => {
    seriesContextCard.replaceChildren();
    const selected = getSelectedSeries();
    if (!selected) {
      const emptyMsg = document.createElement('p');
      emptyMsg.className = 'komga-context-empty';
      emptyMsg.textContent = serverClaimed
        ? 'No comic or eBook series indexed yet. Add a local library folder inside Komga and click Refresh.'
        : 'Claim your local Komga admin account in the main window and add a library folder to enable grounded recaps.';
      seriesContextCard.appendChild(emptyMsg);
      return;
    }

    const spoilerCtx = buildSpoilerSafeSeriesContext(selected);
    const headline = document.createElement('div');
    headline.className = 'komga-context-title';
    headline.textContent = `${selected.title}${selected.publisher ? ` · ${selected.publisher}` : ''}`;

    const meta = document.createElement('div');
    meta.className = 'komga-context-meta';
    meta.textContent = `Spoiler shield: ${spoilerCtx.cutoffSummaryLabel} · ${selected.booksReadCount}/${selected.booksCount} read`;

    seriesContextCard.append(headline, meta);
  };

  const renderSeriesOptions = (): void => {
    seriesSelect.replaceChildren();
    if (seriesList.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = serverClaimed ? 'No indexed series yet' : 'Server awaiting initial claim';
      seriesSelect.appendChild(opt);
      seriesSelect.disabled = true;
      renderSeriesContext();
      return;
    }
    seriesSelect.disabled = false;
    if (!seriesList.some((entry) => entry.id === selectedSeriesId)) {
      selectedSeriesId = seriesList[0]!.id;
    }
    for (const series of seriesList) {
      const opt = document.createElement('option');
      opt.value = series.id;
      opt.textContent = `${series.title} (${series.booksReadCount}/${series.booksCount} read)`;
      if (series.id === selectedSeriesId) opt.selected = true;
      seriesSelect.appendChild(opt);
    }
    renderSeriesContext();
  };

  const renderOutput = (): void => {
    renderSafeMarkdownInto(
      outputBox,
      outputText,
      'Select a series above and choose Spoiler-Free Recap, Reading-Order Guide, or Metadata & Tag Helper.',
    );
    copyBtn.classList.toggle('is-hidden', !outputText.trim());
  };

  const refreshLibrarySnapshot = async (): Promise<void> => {
    try {
      const snapshot = await fetchKomgaLibrarySnapshot(fetchImpl);
      if (snapshot.ok) {
        serverClaimed = Boolean(snapshot.claimed);
        seriesList = Array.isArray(snapshot.series) ? snapshot.series : [];
        collections = Array.isArray(snapshot.collections) ? snapshot.collections : [];
        readLists = Array.isArray(snapshot.readLists) ? snapshot.readLists : [];
        renderSeriesOptions();
      } else if (snapshot.error) {
        setStatus(snapshot.error, 'error');
      }
    } catch {
      // Server may still be starting up; keep existing UI intact.
    }
  };

  const openDrawer = (): void => {
    drawerOpen = true;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    backdrop.classList.add('is-open');
    triggerBtn.setAttribute('aria-expanded', 'true');
    void refreshLibrarySnapshot();
  };

  const closeDrawer = (): void => {
    drawerOpen = false;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    backdrop.classList.remove('is-open');
    triggerBtn.setAttribute('aria-expanded', 'false');
  };

  for (const descriptor of COMPANION_MODES) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `komga-ai-chip${descriptor.mode === activeMode ? ' is-active' : ''}`;
    chip.dataset.testid = `nimi-komga-mode-${descriptor.mode}`;
    chip.textContent = descriptor.label;
    chip.addEventListener('click', () => {
      setMode(descriptor.mode, true);
      promptTextarea.focus();
    });
    chipButtons.set(descriptor.mode, chip);
    modesRow.appendChild(chip);
  }

  const handleIframeLoad = (): void => {
    if (iframe.src && iframe.src !== 'about:blank') {
      bootOverlay.classList.add('is-hidden');
    }
  };
  iframe.addEventListener('load', handleIframeLoad);

  const renderFatalBootError = (message: string, errorCode?: string): void => {
    if (bootPollTimer) {
      clearTimeout(bootPollTimer);
      bootPollTimer = null;
    }
    bootOverlay.replaceChildren();
    bootOverlay.classList.remove('is-hidden');
    triggerBtn.classList.add('is-hidden');

    const card = document.createElement('div');
    card.className = 'komga-boot-error-card';
    card.dataset.testid = 'komga-boot-error';
    card.setAttribute('role', 'alert');

    const heading = document.createElement('h1');
    heading.className = 'komga-boot-error-title';
    heading.textContent = errorCode === 'JAVA_21_REQUIRED'
      ? 'Java 21 Runtime Required'
      : 'Komga Server Could Not Start';

    const detail = document.createElement('p');
    detail.className = 'komga-boot-error-message';
    detail.textContent = message;

    card.append(heading, detail);

    if (errorCode === 'JAVA_21_REQUIRED') {
      const steps = document.createElement('ol');
      steps.className = 'komga-boot-error-steps';
      for (const stepText of [
        'Install Java 21 (LTS) — such as Eclipse Temurin 21 (JRE or JDK).',
        'Ensure Java 21 is available via JAVA_HOME or your system PATH (or set KOMGA_JAVA_BIN).',
        'Close and reopen Komga to start your local library server.',
      ]) {
        const li = document.createElement('li');
        li.textContent = stepText;
        steps.appendChild(li);
      }

      const actions = document.createElement('div');
      actions.className = 'komga-boot-error-actions';
      const downloadLink = document.createElement('a');
      downloadLink.className = 'komga-btn komga-btn-primary komga-boot-error-link';
      downloadLink.href = 'https://adoptium.net/temurin/releases/?version=21';
      downloadLink.target = '_blank';
      downloadLink.rel = 'noopener noreferrer';
      downloadLink.textContent = 'Download Eclipse Temurin 21';
      actions.appendChild(downloadLink);

      card.append(steps, actions);
    }

    bootOverlay.appendChild(card);
  };

  const bootEmbeddedServer = async (attempt = 0): Promise<void> => {
    if (options.skipIframeBoot || destroyed) return;
    try {
      const info = await fetchKomgaRuntimeInfo(fetchImpl);
      if (info.ok && typeof info.appUrl === 'string' && info.appUrl) {
        iframe.src = info.appUrl;
        return;
      }
      if (info.fatal || info.errorCode === 'JAVA_21_REQUIRED') {
        renderFatalBootError(
          info.error || 'The embedded Komga server could not start.',
          info.errorCode,
        );
        return;
      }
      if (info.error) {
        bootText.textContent = info.error;
      }
    } catch {
      // Spring Boot still warming up; retry cleanly.
    }
    if (attempt < 240 && !destroyed) {
      bootPollTimer = setTimeout(() => {
        void bootEmbeddedServer(attempt + 1);
      }, 350);
    }
  };

  if (!options.skipIframeBoot) {
    void bootEmbeddedServer(0);
  }

  const setRunning = (running: boolean): void => {
    const descriptor = COMPANION_MODES.find((m) => m.mode === activeMode) ?? COMPANION_MODES[0]!;
    runBtn.disabled = running;
    cancelBtn.classList.toggle('is-hidden', !running);
    runBtn.textContent = running ? 'Generating…' : descriptor.ctaLabel;
  };

  const runCompanion = async (): Promise<void> => {
    if (activeAbort) return;
    const selected = getSelectedSeries();
    if (!selected) {
      setStatus('Add and scan at least one comic or eBook library in Komga first.', 'neutral');
      return;
    }

    const controller = new AbortController();
    const runEpoch = accountEpoch;
    activeAbort = controller;
    setRunning(true);
    setStatus('');
    outputText = '';
    renderOutput();

    try {
      const result = await runCompanionStream({
        mode: activeMode,
        series: selected,
        allSeries: seriesList,
        collections,
        readLists,
        userPrompt: promptTextarea.value,
        signal: controller.signal,
        requireRuntime: options.requireRuntime,
        onDelta: (acc) => {
          if (runEpoch !== accountEpoch || destroyed) return;
          outputText = acc;
          renderOutput();
        },
      });

      if (runEpoch !== accountEpoch || destroyed) {
        return;
      }

      if (result.status === 'connection-required') {
        setStatus('Connect and choose a text model in Nimi Center to run the Reading Companion.', 'neutral');
        return;
      }
      if (result.status === 'canceled') {
        outputText = result.text;
        setStatus('Generation canceled.', 'neutral');
        renderOutput();
        return;
      }
      if (result.status === 'failed') {
        outputText = result.text;
        setStatus(result.message, 'error');
        renderOutput();
        return;
      }
      outputText = result.text;
      setStatus('Generated from live Komga SQLite library metadata.', 'success');
      renderOutput();
    } finally {
      if (activeAbort === controller) {
        activeAbort = null;
        setRunning(false);
      }
    }
  };

  triggerBtn.addEventListener('click', () => {
    if (drawerOpen) closeDrawer();
    else openDrawer();
  });
  closeBtn.addEventListener('click', closeDrawer);
  backdrop.addEventListener('click', closeDrawer);
  seriesSelect.addEventListener('change', () => {
    selectedSeriesId = seriesSelect.value;
    renderSeriesContext();
  });
  refreshBtn.addEventListener('click', () => void refreshLibrarySnapshot());
  runBtn.addEventListener('click', () => void runCompanion());
  cancelBtn.addEventListener('click', () => activeAbort?.abort());

  copyBtn.addEventListener('click', async () => {
    if (!outputText.trim()) return;
    try {
      await navigator.clipboard.writeText(outputText);
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy';
      }, 1400);
    } catch {
      // Clipboard unavailable in headless test environments.
    }
  });

  openDirBtn.addEventListener('click', async () => {
    try {
      const result = await openKomgaDataDir(fetchImpl);
      if (result.ok) {
        setStatus('Opened local Komga data directory.', 'neutral');
      } else if (result.error) {
        setStatus(result.error, 'error');
      }
    } catch {
      setStatus('Unable to open Komga data directory.', 'error');
    }
  });

  const handleKeyDown = (event: KeyboardEvent): void => {
    if (event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (drawerOpen) closeDrawer();
      else openDrawer();
      return;
    }
    if (event.key === 'Escape' && drawerOpen) {
      event.preventDefault();
      closeDrawer();
    }
  };
  window.addEventListener('keydown', handleKeyDown);

  const shellEl = document.querySelector('nimi-shell') as KomgaShellLifecycleTarget | null;
  const detachScopeLifecycle = attachKomgaScopeLifecycle(shellEl, {
    onTransientDisconnect: () => {
      activeAbort?.abort();
    },
    onAccountRevoked: () => {
      accountEpoch += 1;
      activeAbort?.abort();
      outputText = '';
      setStatus('');
      renderOutput();
    },
  });

  renderSeriesOptions();
  renderOutput();

  return {
    openDrawer,
    closeDrawer,
    getMode: () => activeMode,
    getOutputText: () => outputText,
    destroy: () => {
      destroyed = true;
      if (bootPollTimer) {
        clearTimeout(bootPollTimer);
        bootPollTimer = null;
      }
      activeAbort?.abort();
      iframe.removeEventListener('load', handleIframeLoad);
      window.removeEventListener('keydown', handleKeyDown);
      detachScopeLifecycle();
      mountPoint.replaceChildren();
    },
  };
}
