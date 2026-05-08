# Functional Requirements — clang-photo-manager

## Project Overview & Goals

A personal photo library manager for a single user. The primary goals are:

- Store originals safely in AWS S3, organized and deduplicated
- Browse and discover photos through timeline, albums, filters, and natural language search
- Enrich photos automatically with AI-generated tags on ingest
- Support RAW files (CR2, CR3, NEF, ARW) alongside JPEG and HEIC
- Share albums publicly via time-limited links without requiring viewers to authenticate
- Never edit pixels — this is a pure organizer

---

## User Stories

### Upload

- **US-01** As a user, I can drag and drop files or folders onto the upload zone so I can bulk-import photos without using a file picker.
- **US-02** As a user, I can use a file picker dialog to select individual files or an entire folder so I have a fallback when drag-and-drop is unavailable.
- **US-03** As a user, I can upload JPEG, HEIC/HEIF, and RAW files (CR2, CR3, NEF, ARW) so my entire camera roll is supported.
- **US-04** As a user, I see per-file upload progress so I know which files are still in flight.

### Deduplication

- **US-05** As a user, when I upload a file whose SHA-256 hash already exists in the library, the app shows me a side-by-side warning with the existing photo and the incoming photo so I can make an informed decision.
- **US-06** As a user, from the duplicate warning I can choose to skip the duplicate so the original is preserved without a second copy.
- **US-07** As a user, from the duplicate warning I can choose to keep both so the incoming file is stored under a new record regardless of the hash match.

### Storage & Thumbnails

- **US-08** As a user, my original files are uploaded directly to S3 so Next.js is never a bottleneck for large files.
- **US-09** As a user, WebP thumbnails at three sizes (small 400px, medium 1200px, large 2400px) are generated automatically after upload so the grid loads fast.
- **US-10** As a user, RAW files get a JPEG preview/thumbnail generated on ingest so they display in the grid like any other photo.

### Browse

- **US-11** As a user, I can scroll through an infinite-scroll photo grid showing all my photos so I can browse the full library without pagination clicks.
- **US-12** As a user, I can switch to a date timeline view so photos are grouped by year and month.
- **US-13** As a user, I can switch between grid and timeline view without losing my scroll position.

### Filter

- **US-14** As a user, I can filter the grid by one or more tags so I see only photos matching those tags.
- **US-15** As a user, I can filter by a date range (from / to) so I can narrow to a trip or event.
- **US-16** As a user, I can filter by camera model derived from EXIF so I can compare shots from different bodies.
- **US-17** As a user, active filters are displayed as removable chips so I always know what's applied.

### Natural Language Search

- **US-18** As a user, I can type a free-text phrase (e.g. "sunset in the mountains last summer") into the search bar so I can find photos without knowing their exact tags.
- **US-19** As a user, the app sends my query to Claude which extracts structured intent (tags, date hints, location) and queries the database, so results are semantically relevant.
- **US-20** As a user, search results show a grid with my query displayed at the top so I can refine or clear it.

### Photo Viewer

- **US-21** As a user, clicking a photo opens a fullscreen lightbox so I can view it at full resolution.
- **US-22** As a user, in the lightbox I can navigate to the previous/next photo with arrow keys or on-screen buttons.
- **US-23** As a user, I see an EXIF panel in the lightbox showing camera body, lens, aperture, shutter speed, ISO, and focal length.
- **US-24** As a user, if the photo has GPS coordinates, an embedded map shows the capture location in the EXIF panel.
- **US-25** As a user, I can collapse the EXIF/tags panel so the image fills the screen.

### Tagging

- **US-26** As a user, photos are automatically tagged with scene/subject labels (e.g. "beach", "portrait") and location/landmark names after upload so the library is searchable immediately.
- **US-27** As a user, I can add custom tags to any photo so I can apply my own vocabulary.
- **US-28** As a user, I can remove any tag (AI-generated or manual) from a photo.
- **US-29** As a user, tag autocomplete suggests existing tags as I type so the tag vocabulary stays consistent.

### Albums

- **US-30** As a user, I can create an album with a name so I can group photos by event or project.
- **US-31** As a user, I can rename or delete an album.
- **US-32** As a user, I can add photos to an album from the library grid or the photo viewer.
- **US-33** As a user, I can remove photos from an album without deleting them from the library.
- **US-34** As a user, I can set a cover photo for an album so the albums grid looks curated.
- **US-35** As a user, I can view an album as its own photo grid.

### Sharing

- **US-36** As a user, I can generate a public share link for any album so I can send it to others.
- **US-37** As a user, a generated share link works without the viewer logging in so sharing is frictionless.
- **US-38** As a user, shared album links are time-limited (expiry set at generation) so access doesn't persist forever.
- **US-39** As a user, I can revoke a share link from the album settings so I can cut off access early.

---

## Feature Inventory

| Feature | Scope | Phase |
|---|---|---|
| Drag-and-drop upload | Files + folders | MVP |
| File picker upload | Files + folders | MVP |
| SHA-256 dedup with warning UI | Exact hash match | MVP |
| S3 presigned upload | Bypasses Next.js server | MVP |
| WebP thumbnail generation | 3 sizes via Sharp | MVP |
| RAW file ingest (CR2/CR3/NEF/ARW) | JPEG preview generation | MVP |
| HEIC/HEIF support | Thumbnail via Sharp | MVP |
| Infinite-scroll library grid | All photos | MVP |
| Date timeline view | Year/month grouping | MVP |
| Filter sidebar | Tags, date range, camera | MVP |
| Natural language search | Claude intent parsing + DB query | MVP |
| Fullscreen lightbox | Prev/next navigation | MVP |
| EXIF metadata panel | Camera settings | MVP |
| GPS map embed | Mapbox/Leaflet | MVP |
| AI auto-tagging on upload | Scene + landmark labels | MVP |
| Manual tag add/remove | With autocomplete | MVP |
| Albums (create/rename/delete) | Manual curation | MVP |
| Add/remove photos in albums | | MVP |
| Public album share links | Time-limited | MVP |
| iCloud / Apple Photos import | | Phase 2 |
| Smart albums (auto-grouped) | By date/location | Phase 2 |
| Star ratings / culling pass | | Phase 2 |
| Bulk tag operations | | Phase 2 |
| Bulk album operations | | Phase 2 |
| Face detection / people albums | | Phase 3 |
| Share link expiry controls | Granular | Phase 3 |
| Password-protected shares | | Phase 3 |

---

## Non-Functional Requirements

| Requirement | Target |
|---|---|
| Grid load time | First contentful paint < 1.5s on a library of 10k photos |
| Upload throughput | Direct browser→S3 (no server proxy); limited only by user's connection |
| Thumbnail generation | Completed within 30s of upload confirmation |
| AI tagging latency | Non-blocking; photos appear in grid before tags arrive |
| Search response time | < 2s for NL search including Claude round-trip |
| Dedup check latency | < 500ms for hash lookup |
| Photo storage | Originals never deleted unless user explicitly deletes |
| Security | Single-user; all write APIs require authenticated session; share links are read-only |
| RAW support | CR2, CR3, NEF, ARW must produce a viewable thumbnail |
| Data portability | S3 key structure is human-readable; DB can be exported |
