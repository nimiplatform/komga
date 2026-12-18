import type { ComicPage, ComicSeries, KomgaLibraryState } from '@/komga/types';

export const KOMGA_STORAGE_KEY = 'komga.nimi.library.v1';

function buildStarterPages(prefix: string, count: number): readonly ComicPage[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${prefix}-p${idx + 1}`,
    number: idx + 1,
    filename: `page_${String(idx + 1).padStart(3, '0')}.svg`,
    title: `Page ${idx + 1}`,
    width: 760,
    height: 1100,
    artKey: `page:${prefix}:${idx + 1}`,
  }));
}

export function createStarterLibraryState(): KomgaLibraryState {
  const series: ComicSeries[] = [
    {
      id: 'series-kurogane-express',
      title: 'Kurogane Express',
      sortTitle: 'Kurogane Express',
      publisher: 'Ironline Press',
      writer: 'Kenji Takahashi',
      artist: 'Kenji Takahashi',
      status: 'ONGOING',
      readingDirection: 'RTL',
      language: 'en',
      year: 2025,
      genres: ['Cyberpunk', 'Action', 'Sci-Fi'],
      tags: ['manga', 'trains', 'mecha', 'shonen'],
      summary:
        'A rogue armored steam-maglev crew hauls encrypted archive cores across rain-lashed orbital viaducts while outrunning corporate rail interceptors.',
      coverArtKey: 'cover:kurogane',
      createdAt: '2026-11-12T09:00:00.000Z',
      books: [
        {
          id: 'book-kurogane-v1',
          seriesId: 'series-kurogane-express',
          number: 1,
          numberLabel: 'Vol. 1',
          title: 'Iron Departure',
          releaseDate: '2025-04-18',
          summary:
            'Ren and navigator Sora fire up Engine 04 at Sector 9 Railhead when a syndicate boarding party hits the viaduct roof.',
          pageCount: 6,
          pages: buildStarterPages('kurogane-v1', 6),
          coverArtKey: 'cover:kurogane',
          sourceFormat: 'STARTER',
          fileSizeLabel: '6 illustrated pages',
        },
        {
          id: 'book-kurogane-v2',
          seriesId: 'series-kurogane-express',
          number: 2,
          numberLabel: 'Vol. 2',
          title: 'Signals in the Snow',
          releaseDate: '2025-10-02',
          summary:
            'Pursued by twin-boiler Engine 09 along the Northern Frost Line, the crew uncovers a forgotten mountain roundhouse and a trans-Pacific timetable.',
          pageCount: 6,
          pages: buildStarterPages('kurogane-v2', 6),
          coverArtKey: 'cover:kurogane',
          sourceFormat: 'STARTER',
          fileSizeLabel: '6 illustrated pages',
        },
      ],
    },
    {
      id: 'series-starlight-cartographer',
      title: 'Starlight Cartographer',
      sortTitle: 'Starlight Cartographer',
      publisher: 'Éditions Azur',
      writer: 'Claire Moreau',
      artist: 'Claire Moreau',
      status: 'COMPLETED',
      readingDirection: 'LTR',
      language: 'en',
      year: 2024,
      genres: ['Adventure', 'Sci-Fi', 'Fantasy'],
      tags: ['bande-dessinee', 'ligne-claire', 'airships', 'maps'],
      summary:
        'In a sunlit sky-archipelago of brass observatories and floating terracotta isles, cartographer Elise and engineer Henri chart the lost Seventh Arch aboard the dirigible Alouette.',
      coverArtKey: 'cover:starlight',
      createdAt: '2026-10-20T14:30:00.000Z',
      books: [
        {
          id: 'book-starlight-01',
          seriesId: 'series-starlight-cartographer',
          number: 1,
          numberLabel: 'Issue #01',
          title: 'The Brass Compass',
          releaseDate: '2024-03-14',
          summary:
            'Setting sail from Port-Celeste, Elise discovers a clockwork dome whose starlight lenses project safe harbors across the sky.',
          pageCount: 6,
          pages: buildStarterPages('starlight-1', 6),
          coverArtKey: 'cover:starlight',
          sourceFormat: 'STARTER',
          fileSizeLabel: '6 illustrated pages',
        },
        {
          id: 'book-starlight-02',
          seriesId: 'series-starlight-cartographer',
          number: 2,
          numberLabel: 'Issue #02',
          title: 'The Meridian Glass',
          releaseDate: '2024-09-21',
          summary:
            'Returning with the missing southern prism, Alouette reignites the archipelago beacons and opens the Great Sky Atlas to every traveler.',
          pageCount: 6,
          pages: buildStarterPages('starlight-2', 6),
          coverArtKey: 'cover:starlight',
          sourceFormat: 'STARTER',
          fileSizeLabel: '6 illustrated pages',
        },
      ],
    },
    {
      id: 'series-nocturne-alley',
      title: 'Nocturne Alley Detective',
      sortTitle: 'Nocturne Alley Detective',
      publisher: 'Midnight Ink Comics',
      writer: 'Marcus Vance',
      artist: 'Sonia Kowalski',
      status: 'ONGOING',
      readingDirection: 'LTR',
      language: 'en',
      year: 2026,
      genres: ['Noir', 'Mystery', 'Crime'],
      tags: ['detective', 'hardboiled', 'neon-noir'],
      summary:
        'Private investigator Marlowe traces ghostly transit lines, missing broadsheet presses, and rain-slick harbor secrets after midnight.',
      coverArtKey: 'cover:nocturne',
      createdAt: '2026-12-01T18:15:00.000Z',
      books: [
        {
          id: 'book-nocturne-01',
          seriesId: 'series-nocturne-alley',
          number: 1,
          numberLabel: 'Issue #01',
          title: 'Case of the Silent Tram',
          releaseDate: '2026-01-19',
          summary:
            'A brass token from a decommissioned pier railway draws Marlowe into a storm-night smuggling ring at Pier 6.',
          pageCount: 5,
          pages: buildStarterPages('nocturne-1', 5),
          coverArtKey: 'cover:nocturne',
          sourceFormat: 'STARTER',
          fileSizeLabel: '5 illustrated pages',
        },
        {
          id: 'book-nocturne-02',
          seriesId: 'series-nocturne-alley',
          number: 2,
          numberLabel: 'Issue #02',
          title: 'The Amber Typewriter',
          releaseDate: '2026-06-11',
          summary:
            'An unsigned proof sheet slipped under the office door leads to an underground bindery printing the harbor audit before sunrise.',
          pageCount: 5,
          pages: buildStarterPages('nocturne-2', 5),
          coverArtKey: 'cover:nocturne',
          sourceFormat: 'STARTER',
          fileSizeLabel: '5 illustrated pages',
        },
      ],
    },
    {
      id: 'series-kyoto-ramen-zine',
      title: 'Kyoto Ramen Zine',
      sortTitle: 'Kyoto Ramen Zine',
      publisher: 'Kamogawa Riso Studio',
      writer: 'Hana Sato',
      artist: 'Hana Sato',
      status: 'HIATUS',
      readingDirection: 'VERTICAL',
      language: 'en',
      year: 2025,
      genres: ['Slice of Life', 'Food', 'Indie'],
      tags: ['webtoon', 'risograph', 'zine', 'kyoto'],
      summary:
        'A warm two-color risograph webtoon diary sketching late-night Kamo River ramen counters, yuzu shio broth anatomy, and the regulars who gather after 11 PM.',
      coverArtKey: 'cover:ramenzine',
      createdAt: '2026-11-28T22:00:00.000Z',
      books: [
        {
          id: 'book-ramenzine-01',
          seriesId: 'series-kyoto-ramen-zine',
          number: 1,
          numberLabel: 'Zine #01',
          title: 'Midnight Shio Broth',
          releaseDate: '2025-11-08',
          summary:
            'Seven cedar stools, paper lanterns in the drizzle, and Chef Ken’s clear kombu-yuzu tare recipe card.',
          pageCount: 6,
          pages: buildStarterPages('ramenzine-1', 6),
          coverArtKey: 'cover:ramenzine',
          sourceFormat: 'STARTER',
          fileSizeLabel: '6 vertical plates',
        },
      ],
    },
  ];

  return {
    version: 1,
    series,
    collections: [
      {
        id: 'col-cyberpunk-noir',
        name: 'Cyberpunk & Noir Vault',
        description: 'Rain-soaked rails, midnight mysteries, and high-contrast ink storytelling.',
        seriesIds: ['series-kurogane-express', 'series-nocturne-alley'],
      },
      {
        id: 'col-indie-bd',
        name: 'Indie & Bande Dessinée Picks',
        description: 'Hand-crafted ligne claire voyages and warm risograph culinary zines.',
        seriesIds: ['series-starlight-cartographer', 'series-kyoto-ramen-zine'],
      },
    ],
    readLists: [
      {
        id: 'rl-weekend-scifi',
        name: 'Weekend Sci-Fi Binge',
        description: 'A curated jump from orbital steam rails into sunlit sky-archipelagos.',
        bookIds: ['book-kurogane-v1', 'book-starlight-01', 'book-kurogane-v2', 'book-starlight-02'],
        ordered: true,
      },
      {
        id: 'rl-midnight-ink',
        name: 'Midnight Ink Anthology',
        description: 'Late-night rain, neon clues, and a hot bowl of Kyoto yuzu shio ramen.',
        bookIds: ['book-nocturne-01', 'book-ramenzine-01', 'book-nocturne-02'],
        ordered: true,
      },
    ],
    progressByBookId: {
      'book-kurogane-v1': {
        bookId: 'book-kurogane-v1',
        page: 4,
        completed: false,
        lastReadAt: '2026-12-18T20:15:00.000Z',
      },
      'book-starlight-01': {
        bookId: 'book-starlight-01',
        page: 6,
        completed: true,
        lastReadAt: '2026-12-16T19:40:00.000Z',
      },
      'book-starlight-02': {
        bookId: 'book-starlight-02',
        page: 2,
        completed: false,
        lastReadAt: '2026-12-17T21:05:00.000Z',
      },
    },
    readerPrefs: {
      mode: 'single',
      fit: 'fit-height',
      background: 'black',
      coverSinglePage: true,
      showPageNumbers: true,
    },
  };
}

export function loadLibraryState(): KomgaLibraryState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createStarterLibraryState();
  }
  try {
    const raw = window.localStorage.getItem(KOMGA_STORAGE_KEY);
    if (!raw) return createStarterLibraryState();
    const parsed = JSON.parse(raw) as Partial<KomgaLibraryState>;
    if (!parsed || !Array.isArray(parsed.series) || parsed.series.length === 0) {
      return createStarterLibraryState();
    }
    const starter = createStarterLibraryState();
    return {
      version: 1,
      series: parsed.series,
      collections: Array.isArray(parsed.collections) ? parsed.collections : starter.collections,
      readLists: Array.isArray(parsed.readLists) ? parsed.readLists : starter.readLists,
      progressByBookId:
        parsed.progressByBookId && typeof parsed.progressByBookId === 'object'
          ? parsed.progressByBookId
          : {},
      readerPrefs: {
        ...starter.readerPrefs,
        ...(parsed.readerPrefs ?? {}),
      },
    };
  } catch {
    return createStarterLibraryState();
  }
}

/**
 * Persists library state to `localStorage`. If an oversized binary `.cbz` import
 * exceeds browser storage quota, gracefully trims large inline `imageDataUrl`
 * page payloads in storage while keeping catalog metadata and reading progress intact.
 */
export function saveLibraryState(state: KomgaLibraryState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(KOMGA_STORAGE_KEY, JSON.stringify(state));
  } catch {
    try {
      const compact: KomgaLibraryState = {
        ...state,
        series: state.series.map((series) => ({
          ...series,
          books: series.books.map((book) => ({
            ...book,
            pages: book.pages.map((p) =>
              p.imageDataUrl && p.imageDataUrl.length > 64_000
                ? {
                    ...p,
                    imageDataUrl: undefined,
                    artKey: p.artKey ?? `dynamic-page:${book.id}:${p.number}`,
                  }
                : p,
            ),
          })),
        })),
      };
      window.localStorage.setItem(KOMGA_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Best-effort persistence when browser storage is full or disabled.
    }
  }
}
