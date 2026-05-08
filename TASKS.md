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

- [x] `GET /api/tags` — distinct tags with counts (aggregation)
- [x] `FilterSidebar` component (tags, date range, camera model)
- [x] Wire filter state to `GET /api/photos` query params
- [x] Active filter chips with remove button

## Photo Viewer

- [x] `GET /api/photos/[id]` — single photo detail
- [x] `Lightbox` component (fullscreen, prev/next, keyboard nav)
- [x] Button to open just photo file in original dimensions in new tab
- [x] `ExifPanel` component (camera settings, collapsible)
- [x] GPS map embed (Mapbox or Leaflet) in ExifPanel
- [x] `TagEditor` component (add/remove tags, autocomplete)
- [x] `PATCH /api/photos/[id]` — update tags

## Albums

- [x] `POST /api/albums` — create album
- [x] `GET /api/albums` — list albums
- [x] `GET /api/albums/[id]` — album + photos
- [x] `PATCH /api/albums/[id]` — rename, set cover photo
- [x] `DELETE /api/albums/[id]` — delete album
- [x] Albums grid page (`/albums`)
- [x] Album detail page (`/albums/[id]`)
- [x] Add/remove photos from album (UI + API)

## Sharing

- [x] `POST /api/albums/[id]/share` — generate token with expiry
- [x] `DELETE /api/albums/[id]/share/[shareId]` — revoke link
- [x] `AlbumShareModal` component (generate, copy, revoke)
- [x] Public album view (`/share/[token]`) — no auth, presigned S3 URLs

## Search

- [x] `/search` page with NL query bar
- [x] Wire `GET /api/search` to Claude intent parsing + MongoDB query
- [x] Display interpreted tags/filters below search bar

## Settings

- [x] `/settings` page (S3 config, Claude API key, account)

## Polish & Non-Functional

- [x] `DELETE /api/photos/[id]` — delete photo doc + S3 objects
- [x] Loading skeletons for PhotoGrid
- [x] Error states (upload failure, S3 error, AI timeout)
- [x] Keyboard shortcuts (arrows in lightbox, U for upload, Esc to dismiss)
- [x] Mobile / responsive layout
- [x] S3 presigned URL TTL management (short-lived URLs for all photo access)
- [x] Ensure all icons are proper sizes and prefer SVG over emojis
- [x] Update docs (CLAUDE.md, README.md for humans, add any important info / caveats / detailed architecture notes in docs/ dir)

## Testing

- [ ] Have Clinton test UX by running site locally and capturing UI / UX bugs
- [x] Set up PR validation github action workflow (build and lint at minimum)
- [ ] Do a bug bash to fix all reported issues

## Deployment

- [x] Set up deployment to Vercel
- [ ] Deploy
