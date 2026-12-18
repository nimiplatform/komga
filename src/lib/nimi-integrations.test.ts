import { describe, expect, it, vi } from 'vitest';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { createStarterLibraryState } from '@/komga/seed';
import {
  dispatchKomgaLibraryOperation,
  KOMGA_GET_READING_PROGRESS_OP,
  KOMGA_LIBRARY_INTEGRATION_ID,
  KOMGA_LIBRARY_OPERATIONS,
  KOMGA_LIST_SERIES_OP,
  selectLibrarySeriesSnapshot,
  selectReadingProgressSnapshot,
  serveKomgaIntegrationScope,
} from '@/lib/nimi-integrations';

describe('Komga Nimi cross-app integration provider', () => {
  it('declares library.list_series and library.get_reading_progress with retryPolicy none and supportsCancel false', () => {
    expect(KOMGA_LIBRARY_INTEGRATION_ID).toBe('io.github.nimiplatform.komga.library.v1');
    expect(KOMGA_LIBRARY_OPERATIONS).toHaveLength(2);
    expect(KOMGA_LIBRARY_OPERATIONS.map((op) => op.name)).toEqual([
      KOMGA_LIST_SERIES_OP,
      KOMGA_GET_READING_PROGRESS_OP,
    ]);
    for (const op of KOMGA_LIBRARY_OPERATIONS) {
      expect(op.effect).toBe('read');
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
    }
  });

  it('filters series cleanly via library.list_series', () => {
    const state = createStarterLibraryState();
    const all = selectLibrarySeriesSnapshot(state);
    expect(all.totalCount).toBe(4);
    expect(all.returnedCount).toBe(4);

    const mangaOnly = selectLibrarySeriesSnapshot(state, { readingDirection: 'RTL' });
    expect(mangaOnly.totalCount).toBe(1);
    expect(mangaOnly.series[0].title).toBe('Kurogane Express');
    expect(mangaOnly.series[0].readStatus).toBe('IN_PROGRESS');

    const unreadNoir = selectLibrarySeriesSnapshot(state, {
      genre: 'Noir',
      readStatus: 'UNREAD',
    });
    expect(unreadNoir.series.map((s) => s.id)).toEqual(['series-nocturne-alley']);
  });

  it('returns accurate library-wide and filtered reading progress via library.get_reading_progress', () => {
    const state = createStarterLibraryState();
    const full = selectReadingProgressSnapshot(state);
    expect(full.totalSeries).toBe(4);
    expect(full.totalBooks).toBe(7);
    expect(full.completedBooks).toBe(1);
    expect(full.inProgressBooks).toBe(2);
    expect(full.unreadBooks).toBe(4);
    expect(full.overallCompletionPct).toBeGreaterThan(0);

    const activeOnly = selectReadingProgressSnapshot(state, { onlyInProgress: true });
    expect(activeOnly.entries.map((e) => e.bookId)).toEqual([
      'book-kurogane-v1',
      'book-starlight-02',
    ]);
  });

  it('rejects malformed input JSON and unsupported operation names with deterministic error codes', () => {
    const state = createStarterLibraryState();
    expect(() =>
      dispatchKomgaLibraryOperation(() => state, KOMGA_LIST_SERIES_OP, '{invalid'),
    ).toThrow('KOMGA_INVALID_INPUT');

    expect(() =>
      dispatchKomgaLibraryOperation(() => state, 'library.unknown_op', '{}'),
    ).toThrow('KOMGA_UNSUPPORTED_OPERATION');
  });

  it('registers, polls, completes calls, and unregisters cleanly on abort', async () => {
    const state = createStarterLibraryState();
    const controller = new AbortController();

    const completedCalls: Array<{ callId: string; resultJson: string; errorCode: string }> = [];
    let pollCount = 0;

    const provider: NimiAppIntegrationProvider = {
      registerProvider: vi.fn().mockResolvedValue({ targetRef: 'target-komga-1' }),
      unregisterProvider: vi.fn().mockResolvedValue(undefined),
      pollProvider: vi.fn().mockImplementation(async () => {
        pollCount += 1;
        if (pollCount === 1) {
          return {
            calls: [
              {
                callId: 'call-1',
                targetRef: 'target-komga-1',
                operation: KOMGA_LIST_SERIES_OP,
                inputJson: JSON.stringify({ readingDirection: 'RTL' }),
              },
              {
                callId: 'call-2',
                targetRef: 'target-komga-1',
                operation: KOMGA_GET_READING_PROGRESS_OP,
                inputJson: JSON.stringify({ onlyInProgress: true }),
              },
              {
                callId: 'call-3',
                targetRef: 'wrong-target',
                operation: KOMGA_LIST_SERIES_OP,
                inputJson: '{}',
              },
            ],
          };
        }
        controller.abort();
        return { calls: [] };
      }),
      completeProvider: vi.fn().mockImplementation(async (req) => {
        completedCalls.push(req);
      }),
    };

    await serveKomgaIntegrationScope(provider, () => state, controller.signal);

    expect(provider.registerProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        integrationId: KOMGA_LIBRARY_INTEGRATION_ID,
      }),
    );
    expect(completedCalls).toHaveLength(3);

    const listResult = JSON.parse(completedCalls[0].resultJson);
    expect(completedCalls[0].errorCode).toBe('');
    expect(listResult.series[0].title).toBe('Kurogane Express');

    const progressResult = JSON.parse(completedCalls[1].resultJson);
    expect(completedCalls[1].errorCode).toBe('');
    expect(progressResult.entries).toHaveLength(2);

    expect(completedCalls[2].errorCode).toBe('KOMGA_TARGET_MISMATCH');
    expect(provider.unregisterProvider).toHaveBeenCalledWith({
      targetRef: 'target-komga-1',
    });
  });
});
