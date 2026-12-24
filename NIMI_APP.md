# Komga

Local-first comic, manga, graphic novel, and eBook media server running the real upstream Komga Kotlin/Spring Boot engine, SQLite database, Apache Lucene search index, and Vue WebUI inside a native desktop window—with an on-demand Nimi Reading Companion and cross-app library integration.

## What you can do today

- **Run the Real Komga Server Locally**: Claim your local admin account on first launch, add one or more local folders containing `.cbz`, `.cbr`, `.pdf`, or `.epub` files, and let Komga scan, hash, extract `ComicInfo.xml` / EPUB metadata, generate cover thumbnails, and index everything in SQLite and Lucene.
- **Browse, Organize, and Read**: Use the full upstream Komga Vue WebUI—including series & book views, Collections, ordered Read Lists, metadata editing, duplicate page detection, live SSE scan progress, the Webreader (single page, double-page spread, continuous vertical webtoon, RTL/LTR), and the Readium EPUB reader.
- **Use the On-Demand Reading Companion (`Alt+K`)**: Open the floating **Reading Companion** drawer whenever you want Nimi AI assistance grounded directly in your live Komga SQLite library and reading progress:
  - **Spoiler-Free Recap**: Summarizes your selected series strictly up to your current read-progress volume and page—withholding unread later volumes from the prompt context.
  - **Reading-Order Guide**: Builds a practical volume, oneshot, and read-list order grounded in your scanned library shelves and current progress.
  - **Metadata & Tag Helper**: Drafts clean genres, tags, reading direction, and a spoiler-free synopsis based on your existing series and volume metadata.
- **Provide Cross-App Library Access (`io.github.nimiplatform.komga.library.v1`)**: When approved in Nimi Home Integrations, other local Nimi apps (such as eBook readers or manga editors) can query live series (`library.list_series`) and reading progress (`library.get_progress`) from your local Komga SQLite database.

## Setup and sign-in

- **Local Komga Server Setup**: On first launch, Komga prompts you to create a local administrator account (stored strictly inside your local `komga-data/database.sqlite`), then lets you add local comic/manga/eBook folders as libraries.
- **Java 21 Runtime**: The embedded upstream Komga Boot JAR requires a local Java 21 (or newer) runtime. Komga discovers Java 21+ automatically from `KOMGA_JAVA_BIN`, `JAVA_HOME`, your system `PATH`, or standard OS Java installation directories. If Java 21+ is not installed, Komga shows setup guidance to install a Java 21 runtime (such as Eclipse Temurin 21) and reopen the app.
- **Nimi PC Connection**: No Nimi sign-in is required to run Komga, scan libraries, edit metadata, or read books. Connecting to Nimi PC is requested only on demand when you invoke the **Reading Companion** (`companion` text slot) or approve cross-app integration calls. Model selection is managed in Nimi Center, and cross-app integration permissions are managed in Nimi Home Integrations.

## Data and storage

- Komga binds strictly to loopback (`127.0.0.1`) on an ephemeral port and stores all server state inside your Electron `userData/komga-data/` profile directory:
  - `database.sqlite`, `tasks.sqlite`, and `sessions.sqlite` (libraries, series, books, thumbnails, reading progress, background tasks, and local server accounts/sessions)
  - `lucene/` (full-text search index), `fonts/`, and `logs/komga.log`
- This local Komga server storage is machine-local inside the Nimi host profile and is not isolated per Nimi account.
- Your comic and eBook files remain in the local folders you add to Komga libraries; nothing is uploaded to a publisher cloud backend, and no telemetry or third-party accounts are used.
- When you invoke the Reading Companion, only compact metadata and read-progress context up to your current page for the selected series (and your prompt) are sent to your selected Nimi Runtime text model.

## Limits and help

- Komga requires a local Java 21 runtime on your machine to start the embedded Spring Boot server.
- Because the server binds to `127.0.0.1` on an ephemeral local port, it is intended for local desktop use rather than remote LAN/WAN OPDS hosting.
- AI-generated recaps, reading-order guides, and metadata/tag suggestions are assistive drafts—review details before updating your Komga library metadata.
- Built on the MIT-licensed [Komga](https://github.com/gotson/komga) project by Gauthier Roebroeck and contributors. Report Nimi adaptation issues on the [Nimi issue tracker](https://github.com/nimiplatform/nimi/issues).
