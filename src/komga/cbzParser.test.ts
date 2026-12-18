import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  addImportedArchiveToLibrary,
  inferBookMetadataFromFilename,
  isImageFilename,
  parseCbzBytes,
  parseComicInfoXml,
} from '@/komga/cbzParser';
import { createStarterLibraryState } from '@/komga/seed';

const TINY_PNG = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0,
  0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84, 120,
  156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68,
  174, 66, 96, 130,
]);

describe('Komga CBZ / ZIP archive parser', () => {
  it('filters out macOS metadata, hidden files, and non-image entries', () => {
    expect(isImageFilename('vol1/page_01.jpg')).toBe(true);
    expect(isImageFilename('002.WEBP')).toBe(true);
    expect(isImageFilename('__MACOSX/._page_01.jpg')).toBe(false);
    expect(isImageFilename('.DS_Store')).toBe(false);
    expect(isImageFilename('ComicInfo.xml')).toBe(false);
    expect(isImageFilename('notes.txt')).toBe(false);
  });

  it('extracts a real CBZ archive with natural page ordering and embedded ComicInfo.xml', () => {
    const comicInfoXml = `<?xml version="1.0"?>
      <ComicInfo>
        <Series>Neon Drift</Series>
        <Title>Midnight Circuit</Title>
        <Number>3</Number>
        <Publisher>Tokyo Ink</Publisher>
        <Writer>Satoshi Sato</Writer>
        <Penciller>Yuki Mori</Penciller>
        <Genre>Cyberpunk, Racing</Genre>
        <Summary>Street drifters race across elevated expressways &amp; neon bridges.</Summary>
        <Year>2026</Year>
        <Manga>YesAndRightToLeft</Manga>
      </ComicInfo>`;

    const zipBytes = zipSync({
      'ComicInfo.xml': strToU8(comicInfoXml),
      '__MACOSX/._page1.png': TINY_PNG,
      'readme.txt': strToU8('ignore me'),
      'pages/page10.png': TINY_PNG,
      'pages/page2.png': TINY_PNG,
      'pages/page1.png': TINY_PNG,
    });

    const parsed = parseCbzBytes(zipBytes, 'Neon_Drift_Vol_03.cbz');
    expect(parsed.sourceFormat).toBe('CBZ');
    expect(parsed.pages.map((p) => p.filename)).toEqual([
      'page1.png',
      'page2.png',
      'page10.png',
    ]);
    expect(parsed.pages[0].imageDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(parsed.inferredSeriesTitle).toBe('Neon Drift');
    expect(parsed.inferredBookTitle).toBe('Midnight Circuit');
    expect(parsed.inferredNumber).toBe(3);
    expect(parsed.comicInfo.readingDirection).toBe('RTL');
    expect(parsed.comicInfo.genres).toEqual(['Cyberpunk', 'Racing']);
    expect(parsed.comicInfo.summary).toContain('& neon bridges');
  });

  it('infers series title and volume/issue numbers from common comic filenames', () => {
    const vol = inferBookMetadataFromFilename('Kurogane_Express_Vol.03_(Digital)_[Group].cbz');
    expect(vol.seriesTitle).toBe('Kurogane Express');
    expect(vol.number).toBe(3);
    expect(vol.numberLabel).toBe('Vol. 3');

    const issue = inferBookMetadataFromFilename('Nocturne Alley #04 - Midnight Rain.zip');
    expect(issue.seriesTitle).toBe('Nocturne Alley');
    expect(issue.number).toBe(4);
    expect(issue.numberLabel).toBe('Issue #04');
    expect(issue.bookTitle).toBe('Midnight Rain');
  });

  it('throws a clear error when a CBZ archive contains no image pages', () => {
    const emptyZip = zipSync({
      'readme.txt': strToU8('no images inside'),
    });
    expect(() => parseCbzBytes(emptyZip, 'empty.cbz')).toThrow(/No supported image pages/i);
  });

  it('parses ComicInfo XML and imports an archive into either a new or existing series', () => {
    const meta = parseComicInfoXml('<ComicInfo><Series>Atlas</Series><Manga>No</Manga></ComicInfo>');
    expect(meta.series).toBe('Atlas');
    expect(meta.readingDirection).toBe('LTR');

    const zipBytes = zipSync({
      '01.png': TINY_PNG,
      '02.png': TINY_PNG,
    });
    const archive = parseCbzBytes(zipBytes, 'Kurogane Express Vol. 3.cbz');
    const state = createStarterLibraryState();

    // Append to existing series
    const appended = addImportedArchiveToLibrary(state, archive, {
      targetSeriesId: 'series-kurogane-express',
      seriesTitle: 'Kurogane Express',
      bookTitle: 'Iron Winter',
      numberLabel: 'Vol. 3',
      readingDirection: 'RTL',
    });
    const kurogane = appended.state.series.find((s) => s.id === 'series-kurogane-express')!;
    expect(kurogane.books).toHaveLength(3);
    expect(kurogane.books[2].sourceFormat).toBe('CBZ');

    // Or create brand new series
    const created = addImportedArchiveToLibrary(state, archive, {
      targetSeriesId: 'NEW',
      seriesTitle: 'Solarpunk Gliders',
      bookTitle: 'Issue #01',
      numberLabel: 'Issue #01',
      readingDirection: 'LTR',
      publisher: 'Sun Press',
    });
    expect(created.state.series).toHaveLength(state.series.length + 1);
    expect(created.state.series[0].title).toBe('Solarpunk Gliders');
  });
});
