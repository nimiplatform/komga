import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { KOMGA_STORAGE_KEY } from '@/komga/seed';
import type { StreamComicCuratorOptions, StreamComicCuratorResult } from '@/lib/nimi-adapter';

describe('Komga App UI, Reader, AI Curator & Passive Lifecycle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.body.innerHTML = '';
  });

  it('renders starter library with 4 series, switches shelves, and mounts zero nimi-model-pill outside drawer', () => {
    render(<App />);

    expect(screen.getByTestId('komga-series-count')).toHaveTextContent('4 Series');
    expect(document.querySelectorAll('nimi-model-pill')).toHaveLength(0);

    // Switch to Continue Reading shelf
    fireEvent.click(screen.getByTestId('komga-nav-continue'));
    expect(screen.getByTestId('komga-shelf-continue')).toBeInTheDocument();
    expect(screen.getByText('Kurogane Express')).toBeInTheDocument();

    // Switch to Read Lists shelf
    fireEvent.click(screen.getByTestId('komga-nav-readlists'));
    expect(screen.getByTestId('komga-shelf-readlists')).toBeInTheDocument();
    expect(screen.getByText('Weekend Sci-Fi Binge')).toBeInTheDocument();

    // Switch back to All Series
    fireEvent.click(screen.getByTestId('komga-nav-library'));
    expect(screen.getByTestId('komga-shelf-library')).toBeInTheDocument();
  });

  it('launches interactive Reader, switches Single/Spread/Webtoon & RTL/LTR, navigates via keyboard, and saves progress', () => {
    render(<App />);

    // Open Reader from featured Continue Reading button (Kurogane Express Vol. 1 is at page 4/6, RTL)
    fireEvent.click(screen.getByTestId('komga-open-reader-btn'));
    expect(screen.getByTestId('komga-reader-view')).toBeInTheDocument();
    expect(screen.getByTestId('komga-reader-page-indicator')).toHaveTextContent('Page 4 / 6');

    // In RTL manga mode, ArrowLeft moves forward to Page 5
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByTestId('komga-reader-page-indicator')).toHaveTextContent('Page 5 / 6');

    // Switch to Double-Page Spread mode
    fireEvent.click(screen.getByTestId('komga-reader-mode-double'));
    expect(screen.getByTestId('komga-reader-page-indicator')).toHaveTextContent('Pages 4–5 / 6');

    // Toggle direction from RTL to LTR
    fireEvent.click(screen.getByTestId('komga-reader-direction-toggle'));
    expect(screen.getByTestId('komga-reader-spread-stage')).toHaveAttribute('data-direction', 'LTR');

    // Switch to Vertical Webtoon strip mode
    fireEvent.click(screen.getByTestId('komga-reader-mode-webtoon'));
    expect(screen.getByTestId('komga-reader-webtoon-strip')).toBeInTheDocument();

    // Close reader via Escape
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('komga-reader-view')).not.toBeInTheDocument();

    // Verify reading progress persisted in localStorage
    const savedRaw = window.localStorage.getItem(KOMGA_STORAGE_KEY);
    expect(savedRaw).toBeTruthy();
    const saved = JSON.parse(savedRaw!);
    expect(saved.progressByBookId['book-kurogane-v1'].page).toBe(5);
  });

  it('opens Series Detail and persists inline metadata edits', () => {
    render(<App />);

    fireEvent.click(screen.getByText('Nocturne Alley Detective'));
    expect(screen.getByTestId('komga-series-detail')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('komga-edit-metadata-btn'));
    const publisherInput = screen.getByLabelText('Publisher');
    fireEvent.change(publisherInput, { target: { value: 'Shadowline Press' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Metadata' }));

    expect(screen.getByText(/Shadowline Press/)).toBeInTheDocument();
  });

  it('catalogs a series via AI Curator drawer (mounting nimi-model-pill ONLY inside drawer) and adds it to library', async () => {
    const mockStream = vi.fn(
      async (opts: StreamComicCuratorOptions): Promise<StreamComicCuratorResult> => {
        const reply = `\`\`\`json
{
  "title": "Tidebound Clockwork",
  "publisher": "Kuroshio Comics",
  "writer": "Aoi Nakamura",
  "artist": "Aoi Nakamura",
  "status": "ONGOING",
  "readingDirection": "RTL",
  "year": 2025,
  "language": "en",
  "genres": ["Steampunk", "Adventure"],
  "tags": ["manga", "clockwork"],
  "spoilerFreeSynopsis": "Apprentice horologist Kai repairs wind-up diving bells across a sunken archipelago.",
  "recapHighlights": ["Brass diving bells", "Submerged archipelago"],
  "issues": [
    { "number": 1, "numberLabel": "Vol. 1", "title": "The Brass Lighthouse", "summary": "First deep-sea repair.", "pageCount": 4 }
  ]
}
\`\`\``;
        opts.onDelta(reply, reply);
        return { status: 'completed', text: reply };
      },
    );

    render(<App streamTurnFn={mockStream} />);

    // Open AI Curator drawer
    fireEvent.click(screen.getByTestId('komga-open-ai-btn'));
    const drawer = screen.getByTestId('komga-ai-drawer');
    expect(drawer).toBeInTheDocument();

    const pills = drawer.querySelectorAll('nimi-model-pill[slot-id="comic_curator"]');
    expect(pills).toHaveLength(1);
    expect(document.querySelectorAll('nimi-model-pill')).toHaveLength(1);

    // Load sample blurb and generate
    fireEvent.click(screen.getByTestId('komga-ai-sample-btn'));
    expect((screen.getByTestId('komga-ai-input') as HTMLTextAreaElement).value).toContain(
      'Tidebound Clockwork',
    );

    fireEvent.click(screen.getByTestId('komga-ai-generate-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('komga-ai-add-btn')).toBeInTheDocument();
    });

    // 1-click Add Series to Library -> series count increments from 4 to 5
    fireEvent.click(screen.getByTestId('komga-ai-add-btn'));
    expect(screen.getByTestId('komga-series-count')).toHaveTextContent('5 Series');
  });

  it('shows komga-ai-error when Nimi Runtime reports connection-required', async () => {
    const mockDisconnected = vi.fn(
      async (): Promise<StreamComicCuratorResult> => ({
        status: 'connection-required',
      }),
    );

    render(<App streamTurnFn={mockDisconnected} />);
    fireEvent.click(screen.getByTestId('komga-open-ai-btn'));
    fireEvent.click(screen.getByTestId('komga-ai-sample-btn'));
    fireEvent.click(screen.getByTestId('komga-ai-generate-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('komga-ai-error')).toBeInTheDocument();
    });
    expect(screen.getByTestId('komga-ai-error')).toHaveTextContent(/Connect to Nimi PC/i);
  });

  it('retains local comic library and reading progress across transient nimi:scope-change disconnect', async () => {
    // Mount sibling <nimi-shell> matching index.html architecture
    const shell = document.createElement('nimi-shell');
    shell.setAttribute('app-id', 'io.github.nimiplatform.komga');
    document.body.appendChild(shell);

    const mockStream = vi.fn(
      async (opts: StreamComicCuratorOptions): Promise<StreamComicCuratorResult> => {
        const reply = JSON.stringify({
          title: 'Clockwork Harbor',
          publisher: 'Harbor Press',
          writer: 'E. Lin',
          artist: 'E. Lin',
          status: 'ONGOING',
          readingDirection: 'LTR',
          year: 2026,
          genres: ['Sci-Fi'],
          tags: ['harbor'],
          spoilerFreeSynopsis: 'Harbor pilots mend floating beacons.',
          issues: [{ number: 1, numberLabel: 'Issue #01', title: 'Beacon One', summary: 'Opening.', pageCount: 4 }],
        });
        opts.onDelta(reply, reply);
        return { status: 'completed', text: reply };
      },
    );

    render(<App streamTurnFn={mockStream} />);

    // Add a 5th series and advance reading progress on Kurogane Vol. 1 to page 5
    fireEvent.click(screen.getByTestId('komga-open-ai-btn'));
    fireEvent.click(screen.getByTestId('komga-ai-sample-btn'));
    fireEvent.click(screen.getByTestId('komga-ai-generate-btn'));
    await waitFor(() => expect(screen.getByTestId('komga-ai-add-btn')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('komga-ai-add-btn'));
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.getByTestId('komga-series-count')).toHaveTextContent('5 Series');

    fireEvent.click(screen.getByTestId('komga-open-reader-btn'));
    fireEvent.keyDown(window, { key: 'ArrowLeft' }); // RTL page 4 -> page 5
    fireEvent.keyDown(window, { key: 'Escape' });

    // Dispatch transient disconnect on sibling <nimi-shell>
    shell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'transient-disconnect' },
      }),
    );

    // Local comic library and reading progress MUST remain completely intact!
    expect(screen.getByTestId('komga-series-count')).toHaveTextContent('5 Series');
    expect(screen.getByText('Clockwork Harbor')).toBeInTheDocument();
    const persisted = JSON.parse(window.localStorage.getItem(KOMGA_STORAGE_KEY)!);
    expect(persisted.series).toHaveLength(5);
    expect(persisted.progressByBookId['book-kurogane-v1'].page).toBe(5);
  });
});
