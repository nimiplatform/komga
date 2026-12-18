import { describe, expect, it } from 'vitest';
import { createStarterLibraryState } from '@/komga/seed';
import {
  buildReadListCuratorMessages,
  buildSeriesCatalogMessages,
  parseReadListRecommendations,
  parseSeriesCatalogProposal,
  SAMPLE_CATALOG_BLURB,
} from '@/lib/nimi-comic-curator';

describe('AI Comic & Manga Curator parser and prompt builders', () => {
  it('parses fenced JSON series catalog metadata and normalizes enums', () => {
    const reply = `Here is your spoiler-free catalog entry:
\`\`\`json
{
  "title": "Tidebound Clockwork",
  "publisher": "Kuroshio Comics",
  "writer": "Aoi Nakamura",
  "artist": "Aoi Nakamura",
  "status": "ongoing",
  "readingDirection": "right-to-left",
  "year": 2025,
  "language": "EN",
  "genres": ["Steampunk", "Adventure", "Sci-Fi"],
  "tags": ["#Manga", "Clockwork", "ocean-adventure"],
  "spoilerFreeSynopsis": "Apprentice horologist Kai maintains brass diving bells across a sunken archipelago.",
  "recapHighlights": ["Submerged lighthouse towns", "Clockwork ocean couriers"],
  "issues": [
    { "number": 1, "numberLabel": "Vol. 1", "title": "The Brass Lighthouse", "summary": "Kai takes his first deep-sea repair contract.", "pageCount": 5 },
    { "number": 2, "numberLabel": "Vol. 2", "title": "Currents of Glass", "summary": "A tidal storm reveals an uncharted kelp reef.", "pageCount": 4 }
  ]
}
\`\`\``;

    const result = parseSeriesCatalogProposal(reply);
    expect(result.valid).toBe(true);
    expect(result.draft).not.toBeNull();
    expect(result.draft?.title).toBe('Tidebound Clockwork');
    expect(result.draft?.readingDirection).toBe('RTL');
    expect(result.draft?.status).toBe('ONGOING');
    expect(result.draft?.tags).toEqual(['manga', 'clockwork', 'ocean-adventure']);
    expect(result.draft?.issues).toHaveLength(2);
    expect(result.draft?.issues[0].numberLabel).toBe('Vol. 1');
  });

  it('creates a default opening issue when the AI reply omits the issues array', () => {
    const reply = JSON.stringify({
      name: 'Paper Lantern Ghosts',
      author: 'Mina Cho',
      reading_direction: 'webtoon',
      status: 'completed',
      summary: 'A cozy vertical scroll comic about spirit-mending paper makers.',
      genres: 'Fantasy, Slice of Life',
    });

    const result = parseSeriesCatalogProposal(reply);
    expect(result.valid).toBe(true);
    expect(result.draft?.title).toBe('Paper Lantern Ghosts');
    expect(result.draft?.readingDirection).toBe('VERTICAL');
    expect(result.draft?.status).toBe('COMPLETED');
    expect(result.draft?.genres).toEqual(['Fantasy', 'Slice of Life']);
    expect(result.draft?.issues).toHaveLength(1);
  });

  it('rejects malformed JSON or missing title with a clear error summary', () => {
    const malformed = parseSeriesCatalogProposal('```json\n{ bad json\n```');
    expect(malformed.valid).toBe(false);
    expect(malformed.errorSummary).toMatch(/malformed json/i);

    const noTitle = parseSeriesCatalogProposal('{"publisher":"Test"}');
    expect(noTitle.valid).toBe(false);
    expect(noTitle.errorSummary).toMatch(/title/i);

    const proseOnly = parseSeriesCatalogProposal('No structured block here.');
    expect(proseOnly.valid).toBe(false);
    expect(proseOnly.errorSummary).toMatch(/structured json/i);
  });

  it('parses curated Read Lists and resolves only real library book IDs', () => {
    const state = createStarterLibraryState();
    const reply = `Start by wrapping up your active rail arc before diving into Nocturne Alley.
\`\`\`json
[
  {
    "name": "Neon Rain Marathon",
    "theme": "Cyberpunk & Noir",
    "rationale": "Alternates fast-paced manga rails with moody detective mysteries.",
    "bookIds": ["book-kurogane-v1", "Case of the Silent Tram", "fake-hallucinated-id", "book-kurogane-v2"]
  }
]
\`\`\``;

    const lists = parseReadListRecommendations(reply, state);
    expect(lists).toHaveLength(1);
    expect(lists[0].name).toBe('Neon Rain Marathon');
    expect(lists[0].bookIds).toEqual([
      'book-kurogane-v1',
      'book-nocturne-01',
      'book-kurogane-v2',
    ]);
    expect(lists[0].bookLabels[0]).toContain('Kurogane Express');
  });

  it('builds grounded prompt messages for cataloging and read-list curation', () => {
    const state = createStarterLibraryState();
    const catalogMsgs = buildSeriesCatalogMessages(SAMPLE_CATALOG_BLURB, state.series);
    expect(catalogMsgs).toHaveLength(2);
    expect(catalogMsgs[0].text).toContain('spoiler-free');
    expect(catalogMsgs[1].text).toContain('Tidebound Clockwork');

    const curatorMsgs = buildReadListCuratorMessages(state, 'Finish sci-fi first');
    expect(curatorMsgs).toHaveLength(2);
    expect(curatorMsgs[1].text).toContain('book-kurogane-v1');
    expect(curatorMsgs[1].text).toContain('Finish sci-fi first');
  });
});
