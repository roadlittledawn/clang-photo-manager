# clang-photo-manager — Task List

## Project Setup

- [x] Initialize Next.js 16 project with TypeScript
- [x] Configure CSS Modules (global styles, CSS variables for design tokens)
- [x] Set up MongoDB connection with Mongoose
- [x] Configure AWS S3 client
- [x] Set up NextAuth.js (single user, credentials or magic link)
- [x] Define Mongoose schemas (Photo, Album)
- [x] Configure environment variables (.env.local template)

## Upload

- [x] Build `UploadDropzone` component (drag-and-drop + file picker)
- [x] Implement client-side SHA-256 hashing via SubtleCrypto
- [x] `POST /api/photos/check-duplicate` — hash lookup
- [x] Build `DuplicateWarning` modal (side-by-side, skip/keep both)
- [x] `POST /api/photos/presign` — generate S3 presigned POST URL
- [x] Implement direct browser → S3 upload with XHR progress tracking
- [x] `POST /api/photos` — create Photo document, trigger background jobs
- [x] EXIF extraction with exifr (update photo doc with exif, GPS, takenAt)
- [x] Thumbnail generation with Sharp (sm/md/lg WebP → S3)
- [ ] RAW file support: dcraw/libraw → JPEG preview → Sharp thumbnails
- [ ] HEIC/HEIF support via Sharp

## AI

- [x] Claude Vision auto-tagging on upload (scene + landmark labels)
- [x] Parse Claude response and embed tags into Photo document
- [x] NL search intent parsing via Claude (`GET /api/search`)

## Library & Browse

- [x] `GET /api/photos` — paginated, cursor-based, filterable
- [x] `PhotoGrid` component (virtualized infinite scroll)
- [x] `PhotoCard` component (thumbnail, hover state)
- [x] Date timeline view (year/month section headers)
- [x] View toggle (grid ↔ timeline)
- [x] Grid density toggle (compact / default / large)

## Filtering

- [ ] `GET /api/tags` — distinct tags with counts (aggregation)
- [ ] `FilterSidebar` component (tags, date range, camera model)
- [ ] Wire filter state to `GET /api/photos` query params
- [ ] Active filter chips with remove button

## Photo Viewer

- [ ] `GET /api/photos/[id]` — single photo detail
- [ ] `Lightbox` component (fullscreen, prev/next, keyboard nav)
- [ ] Button to open just photo file in original dimensions in new tab
- [ ] `ExifPanel` component (camera settings, collapsible)
- [ ] GPS map embed (Mapbox or Leaflet) in ExifPanel
- [ ] `TagEditor` component (add/remove tags, autocomplete)
- [ ] `PATCH /api/photos/[id]` — update tags

## Albums

- [ ] `POST /api/albums` — create album
- [ ] `GET /api/albums` — list albums
- [ ] `GET /api/albums/[id]` — album + photos
- [ ] `PATCH /api/albums/[id]` — rename, set cover photo
- [ ] `DELETE /api/albums/[id]` — delete album
- [ ] Albums grid page (`/albums`)
- [ ] Album detail page (`/albums/[id]`)
- [ ] Add/remove photos from album (UI + API)

## Sharing

- [ ] `POST /api/albums/[id]/share` — generate token with expiry
- [ ] `DELETE /api/albums/[id]/share/[shareId]` — revoke link
- [ ] `AlbumShareModal` component (generate, copy, revoke)
- [ ] Public album view (`/share/[token]`) — no auth, presigned S3 URLs

## Search

- [ ] `/search` page with NL query bar
- [ ] Wire `GET /api/search` to Claude intent parsing + MongoDB query
- [ ] Display interpreted tags/filters below search bar

## Settings

- [ ] `/settings` page (S3 config, Claude API key, account)

## Polish & Non-Functional

- [ ] `DELETE /api/photos/[id]` — delete photo doc + S3 objects
- [ ] Loading skeletons for PhotoGrid
- [ ] Error states (upload failure, S3 error, AI timeout)
- [ ] Keyboard shortcuts (arrows in lightbox, U for upload, Esc to dismiss)
- [ ] Mobile / responsive layout
- [ ] S3 presigned URL TTL management (short-lived URLs for all photo access)
