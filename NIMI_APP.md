# Komga

Local-first comic, manga, graphic novel, and zine library and interactive reader in your browser—browse bookshelves, organize collections and read lists, edit series metadata, import local `.cbz` archives or image folders, and read offline with zero login wall.

## What you can do today

- **Browse and Filter Your Bookshelves**: Open directly into four illustrated starter series (*Kurogane Express*, *Starlight Cartographer*, *Nocturne Alley Detective*, and *Kyoto Ramen Zine*) across **All Series**, **Continue Reading**, **Collections**, and **Read Lists**. Search across titles, creators, publishers, genres, and tags, and filter by Genre, Publication Status (`Ongoing`, `Completed`, `Hiatus`), or Read Status (`Unread`, `In Progress`, `Read`).
- **Read Comics and Manga Your Way**: Launch the full-screen interactive **Komga Reader** directly from any series, issue, Continue Reading shelf, or Read List. Switch live between **Single Page**, **Double-Page Spread** (with authentic right-to-left manga and left-to-right comic pairing), and **Vertical Webtoon Strip** modes, toggle **RTL / LTR** reading direction, pick **Fit Height**, **Fit Width**, or **Original** zoom, scrub pages with the bottom bar, and navigate using keyboard shortcuts (`ArrowLeft`, `ArrowRight`, `Space`, `1`/`2`/`3`, `Escape`). Your page progress saves automatically as you read.
- **Import Local `.cbz` / `.zip` Archives and Images**: Drag and drop or pick `.cbz` / `.zip` comic files (with automatic natural numeric page sorting and `ComicInfo.xml` metadata extraction when present) or select multiple page images to build issues locally in your browser.
- **Edit Series Metadata and Curate Shelves**: Open any Series Detail page to inspect all volumes/issues, mark individual books read or unread, update Publisher, Writer, Artist, Status, Reading Direction, Genres, Tags, and Synopsis, and organize custom Collections and ordered Read Lists.
- **Use Nimi AI on demand**:
  - **AI Comic & Manga Curator**: Open the on-demand curator drawer to turn rough notes or a volume blurb into structured spoiler-free series catalog metadata (title, creators, genres, reading direction, tags, and synopsis) with 1-click addition to your library, or generate custom themed Read Lists and reading-order recommendations grounded in your current shelves and reading progress.
- **Provide Cross-App Library Access (`io.github.nimiplatform.komga.library.v1`)**: When approved in Nimi Home Integrations, other local Nimi apps can list series (`library.list_series`) and query reading progress (`library.get_reading_progress`) from your active library.

## Setup and sign-in

- No sign-in or Nimi PC connection is required to browse shelves, read starter issues, import `.cbz` or image comics, edit metadata, or manage collections and read lists.
- Connecting to Nimi PC is requested only on demand when you invoke the **AI Comic & Manga Curator** (`comic_curator` text slot). Model selection is managed in Nimi Center, and cross-app integration permissions are managed in Nimi Home Integrations.

## Data and storage

- Your comic catalog metadata, custom series, collections, read lists, reader preferences, and per-issue reading progress are stored locally in your browser's `localStorage` so your shelves work offline and stay private.
- Local `.cbz` / `.zip` archives and multi-image uploads are unpacked purely client-side inside your browser; images are never uploaded to a remote server. Very large imported binary comic archives are held in browser session memory when their decoded pages exceed `localStorage` quota, while your catalog entries and reading progress remain saved.
- No publisher cloud backend, telemetry, third-party accounts, or external API keys are required.
- When you use the AI Comic & Manga Curator drawer, only the blurb text or compact library shelf summary you submit is sent through your chosen Nimi Runtime text model.

## Limits and help

- Client-side archive import supports `.cbz`, `.zip`, and common browser image formats (`.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`, `.svg`). Proprietary `.cbr` (RAR), encrypted PDF, DRM-protected eBooks, and multi-user OPDS/Kobo server sync are not bundled in this local-first browser app.
- AI-generated synopses, metadata tags, and reading-order suggestions are assistive drafts—review details before adding them to your library.
- Adapted from the MIT-licensed [Komga](https://github.com/gotson/komga) project by Gauthier Roebroeck and contributors. Report Nimi adaptation issues at [nimiplatform/komga](https://github.com/nimiplatform/komga/issues).
