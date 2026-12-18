import { describe, expect, it } from 'vitest';
import {
  computeSpreads,
  filterAndSortSeries,
  getBookProgress,
  getContinueReadingItems,
  getSeriesProgress,
  getSpreadIndexForPage,
  markBookProgress,
  naturalCompare,
} from '@/komga/engine';
import { createStarterLibraryState } from '@/komga/seed';
import type { ComicPage } from '@/komga/types';

function makePages(count: number): ComicPage[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `p-${idx + 1}`,
    number: idx + 1,
    filename: `page_${idx + 1}.png`,
    width: 760,
    height: 1100,
  }));
}

describe('Komga core engine', () => {
  it('sorts page filenames naturally across numeric lengths and prefixes', () => {
    const unsorted = [
      'page10.jpg',
      'page2.jpg',
      'page1.jpg',
      'page020.jpg',
      'Page3.jpg',
      'ch01_p12.png',
      'ch01_p2.png',
      'ch01_p1.png',
    ];
    const sorted = [...unsorted].sort(naturalCompare);
    expect(sorted).toEqual([
      'ch01_p1.png',
      'ch01_p2.png',
      'ch01_p12.png',
      'page1.jpg',
      'page2.jpg',
      'Page3.jpg',
      'page10.jpg',
      'page020.jpg',
    ]);
  });

  it('pairs double-page spreads in LTR order with solo cover page', () => {
    const pages = makePages(6);
    const spreads = computeSpreads(pages, 'double', 'LTR', true);
    expect(spreads).toHaveLength(4);
    expect(spreads[0].pages.map((p) => p.number)).toEqual([1]);
    expect(spreads[0].label).toBe('1');
    expect(spreads[1].pages.map((p) => p.number)).toEqual([2, 3]);
    expect(spreads[1].label).toBe('2–3');
    expect(spreads[2].pages.map((p) => p.number)).toEqual([4, 5]);
    expect(spreads[3].pages.map((p) => p.number)).toEqual([6]);
  });

  it('pairs double-page spreads in RTL manga order ([higher, lower] left-to-right)', () => {
    const pages = makePages(6);
    const spreads = computeSpreads(pages, 'double', 'RTL', true);
    expect(spreads).toHaveLength(4);
    expect(spreads[0].pages.map((p) => p.number)).toEqual([1]);
    // Visual left slot = page 3, right slot = page 2 so manga reads right-to-left
    expect(spreads[1].pages.map((p) => p.number)).toEqual([3, 2]);
    expect(spreads[1].primaryPageNumber).toBe(2);
    expect(spreads[2].pages.map((p) => p.number)).toEqual([5, 4]);
    expect(spreads[3].pages.map((p) => p.number)).toEqual([6]);

    // Without cover solo page
    const noSolo = computeSpreads(pages, 'double', 'RTL', false);
    expect(noSolo).toHaveLength(3);
    expect(noSolo[0].pages.map((p) => p.number)).toEqual([2, 1]);
    expect(noSolo[1].pages.map((p) => p.number)).toEqual([4, 3]);
    expect(noSolo[2].pages.map((p) => p.number)).toEqual([6, 5]);
  });

  it('locates the matching spread index for any page number', () => {
    const spreads = computeSpreads(makePages(6), 'double', 'RTL', true);
    expect(getSpreadIndexForPage(spreads, 1)).toBe(0);
    expect(getSpreadIndexForPage(spreads, 2)).toBe(1);
    expect(getSpreadIndexForPage(spreads, 3)).toBe(1);
    expect(getSpreadIndexForPage(spreads, 5)).toBe(2);
    expect(getSpreadIndexForPage(spreads, 6)).toBe(3);
  });

  it('rolls up book and series reading progress accurately', () => {
    const state = createStarterLibraryState();
    const starlight = state.series.find((s) => s.id === 'series-starlight-cartographer')!;

    // Starter: Issue #1 completed (6/6), Issue #2 at page 2/6 -> 8/12 pages = 67%
    const sp = getSeriesProgress(starlight, state.progressByBookId);
    expect(sp.totalBooks).toBe(2);
    expect(sp.completedBooks).toBe(1);
    expect(sp.inProgressBooks).toBe(1);
    expect(sp.unreadBooks).toBe(0);
    expect(sp.pagesRead).toBe(8);
    expect(sp.totalPages).toBe(12);
    expect(sp.percent).toBe(67);
    expect(sp.status).toBe('IN_PROGRESS');
    expect(sp.nextBookId).toBe('book-starlight-02');

    // Finish Issue #2 -> series becomes READ 100%
    const finished = markBookProgress(state, 'book-starlight-02', 6);
    const bp2 = getBookProgress(starlight.books[1], finished.progressByBookId);
    expect(bp2.completed).toBe(true);
    expect(bp2.status).toBe('READ');

    const spDone = getSeriesProgress(starlight, finished.progressByBookId);
    expect(spDone.completedBooks).toBe(2);
    expect(spDone.percent).toBe(100);
    expect(spDone.status).toBe('READ');
  });

  it('orders Continue Reading by most recent in-progress activity and promotes up-next issues', () => {
    let state = createStarterLibraryState();
    const initial = getContinueReadingItems(state);
    // Kurogane Vol.1 (2026-12-18) before Starlight #2 (2026-12-17)
    expect(initial.map((e) => e.book.id)).toEqual([
      'book-kurogane-v1',
      'book-starlight-02',
    ]);

    // Finish Kurogane Vol.1 -> Kurogane Vol.2 appears as 'up-next'
    state = markBookProgress(state, 'book-kurogane-v1', 6, true, '2026-12-19T10:00:00.000Z');
    const updated = getContinueReadingItems(state);
    expect(updated[0].book.id).toBe('book-kurogane-v2');
    expect(updated[0].reason).toBe('up-next');
  });

  it('filters series by search query, genre, status, and read status', () => {
    const state = createStarterLibraryState();

    const byGenre = filterAndSortSeries(state.series, state.progressByBookId, {
      search: '',
      genre: 'Noir',
      status: 'ALL',
      readStatus: 'ALL',
      sort: 'title',
    });
    expect(byGenre.map((s) => s.id)).toEqual(['series-nocturne-alley']);

    const byHiatus = filterAndSortSeries(state.series, state.progressByBookId, {
      search: '',
      genre: 'ALL',
      status: 'HIATUS',
      readStatus: 'UNREAD',
      sort: 'title',
    });
    expect(byHiatus.map((s) => s.id)).toEqual(['series-kyoto-ramen-zine']);

    const bySearch = filterAndSortSeries(state.series, state.progressByBookId, {
      search: 'Takahashi',
      genre: 'ALL',
      status: 'ALL',
      readStatus: 'IN_PROGRESS',
      sort: 'title',
    });
    expect(bySearch.map((s) => s.id)).toEqual(['series-kurogane-express']);
  });
});
