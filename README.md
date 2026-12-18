# Komga (Nimi Adaptation)

Local-first Comic & Manga Library and Interactive Reader adapted from upstream [gotson/komga](https://github.com/gotson/komga) (MIT License, baseline v1.30.3 / commit `83356fe`).

## Highlights

- **Library & Bookshelves**: All Series, Continue Reading, Collections, and Read Lists with instant search, genre/status/read-status filtering, and Series Detail metadata editor.
- **Interactive Comic & Manga Reader**: Single Page, Double-Page Spread (RTL & LTR aware), and Vertical Webtoon Strip modes, zoom/fit controls, keyboard navigation, scrubber bar, and automatic `localStorage` reading progress persistence.
- **Client-Side CBZ/ZIP & Image Importer**: Unpacks `.cbz` / `.zip` archives in-browser via `fflate` with natural page filename sorting and `ComicInfo.xml` metadata extraction.
- **On-Demand Nimi AI Comic & Manga Curator** (`comic_curator` slot): Spoiler-free series cataloging from notes/blurbs and reading-order curation grounded in your library shelves.
- **Cross-App Integration** (`io.github.nimiplatform.komga.library.v1`): Exposes `library.list_series` and `library.get_reading_progress` via Nimi Runtime `integration.provide`.

## Development

```bash
pnpm install
pnpm run dev:web-renderer   # Vite dev server on http://127.0.0.1:4479
pnpm run typecheck          # tsc --noEmit
pnpm run test               # vitest run
pnpm run build              # managed-web renderer build (dist/renderer)
pnpm run build:web          # hosted web build (dist-web)
pnpm exec nimi-app sync
pnpm exec nimi-app check --json
pnpm exec nimi-app pack --target desktop-universal --json
```

## Attribution & License

Preserves the upstream MIT License (`LICENSE`, Copyright (c) 2019 Gauthier Roebroeck) and Komga icon artwork (`assets/icon.png`, `public/favicon.svg`).
