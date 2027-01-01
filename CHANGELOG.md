# Changelog

All notable changes to the YT-DLP Web Interface.

## [2.1.1] — 2026-12-27

### Fixed
- A download whose filename was already taken was skipped but reported as completed. Files keep the video title and get a number when the name is taken.
- Proxy and other network options now apply to lookups and subscription checks.
- yt-dlp options and the parallel-download count survive a restart.
- Settings no longer offers options that were silently dropped, such as the cookies file.
- The download button for selected videos stays on screen instead of sitting below the whole list.
- Formats open under each video in a list instead of leaving the page, and each selected video can have its own quality.
- A newly added subscription no longer shows up twice.
- Updated dependencies with known vulnerabilities.

### Removed
- Unused endpoints `/api/metadata`, `/api/scrape`, `/api/format-list` and `POST /api/download`.

## [2.1.0] — 2026-12-26

### Added
- Captions mode: download subtitles as `.srt` or `.vtt` without the video.

## [2.0.0] — 2026-12-26

### Changed
- Rebuilt the interface: a compact layout with the queue beside every screen, light and dark themes, and self-hosted fonts.
- "Fetch Metadata", "Scrape Playlist" and "List Formats" are one lookup that needs a single yt-dlp run.
- The interface no longer polls; the queue and library follow the server's event stream.
- A resolution the chosen container can't deliver (such as 2160p in MP4) now downloads in the codec that has it, instead of quietly returning 1080p.
- Queue filters, pagination and multi-select are replaced by status groups with group actions.

### Added
- A preview of the exact yt-dlp command, with copy.
- `GET /api/lookup` and `POST /api/preview`.

### Fixed
- Unticking a yt-dlp option and applying now removes it.
- Saved download defaults now respect the area for batch downloads.

## [1.1.0] — 2026-11-20

### Added
- Accessible tooltips on the download composer's output settings.
- An in-app "What's new" dialog, opened from the sidebar.
- Loading skeleton, empty state and error state for the format picker.
- Per-column filters and sortable columns in the format picker.
- Explicit "Use" and "+ Audio" actions on each format row.
- A persistent selected-format notice showing the chosen format's container, resolution, codec and stream type, with Change/Clear actions.

### Changed
- Redesigned the download composer around peer-level **Video** and **Audio** modes instead of one mixed quality dropdown.
  - Video exposes Resolution and Container.
  - Audio exposes Quality and Audio format.
  - Presets remain the primary path; advanced options are progressively disclosed.
- Removed the redundant `custom` quality entry. `List Formats` is now the explicit advanced format override.
- Switching modes keeps each mode's settings but clears an incompatible format override.
- Audio-only downloads can pass an audio quality (`--audio-quality`) to yt-dlp.

## [1.0.0]

### Added
- Node.js + Express backend and Vue 3 + Vite frontend.
- Metadata lookup, playlist/channel scraping and batch queueing.
- Persistent parallel download queue with live SSE progress, pause/resume/cancel.
- Library with search, file actions and download history.
- Subscriptions manager for channels.
- yt-dlp flags/options editor and managed yt-dlp/ffmpeg binaries.
- Optional local hostname alias and local HTTPS.
