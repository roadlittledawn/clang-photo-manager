# Design Spec — clang-photo-manager

## Design Principles

1. **Dark-mode first** — Photography apps live in dark environments. A near-black background makes images pop and reduces eye strain during long editing sessions. Light mode is not planned.
2. **Image-first** — UI chrome is minimal and retreats when not needed. Photos are the hero; controls are secondary.
3. **Keyboard-friendly** — Power users should never need the mouse for common actions. Arrow keys navigate the lightbox; `U` triggers upload; `F` toggles fullscreen; `Escape` dismisses modals.

---

## Visual Language

### Palette

| Role | Token | Value |
|---|---|---|
| Background (base) | `bg-base` | `#0a0a0a` |
| Surface (cards, panels) | `bg-surface` | `#141414` |
| Surface elevated | `bg-elevated` | `#1e1e1e` |
| Border | `border-subtle` | `#2a2a2a` |
| Text primary | `text-primary` | `#f0f0f0` |
| Text secondary | `text-secondary` | `#888888` |
| Accent (interactive) | `accent` | `#3b82f6` (blue-500) |
| Accent hover | `accent-hover` | `#2563eb` (blue-600) |
| Destructive | `destructive` | `#ef4444` (red-500) |
| Tag AI | `tag-ai` | `#7c3aed` (violet-600) |
| Tag manual | `tag-manual` | `#0891b2` (cyan-600) |

### Typography

| Role | Font | Size | Weight |
|---|---|---|---|
| App shell | Inter (system-ui fallback) | — | — |
| Body | Inter | 14px | 400 |
| Label / caption | Inter | 12px | 400 |
| Heading (album name, section) | Inter | 18–24px | 600 |
| EXIF values | JetBrains Mono (monospace) | 13px | 400 |

### Spacing & Radius

- Grid gap: `8px`
- Card radius: `6px`
- Panel radius: `8px`
- Modal radius: `12px`
- Standard padding unit: `4px` base (Tailwind `p-1` = 4px)

### Thumbnail Grid Sizes

| Name | Columns (default) | Card width approx. |
|---|---|---|
| Compact | 8 | ~150px |
| Default | 5 | ~240px |
| Large | 3 | ~400px |

User can toggle density from a toolbar icon.

---

## App Routes & Page Layouts

### `/` — Library

**Purpose:** Primary browsing surface for the full photo collection.

**Layout:**
```
┌─────────────────────────────────────────────────────────┐
│ TopBar: Logo · SearchBar (prominent) · Upload btn · Avatar│
├──────────┬──────────────────────────────────────────────┤
│ Filter   │ Toolbar: View toggle (grid/timeline) ·       │
│ Sidebar  │ Density toggle · Sort dropdown               │
│ (240px)  ├──────────────────────────────────────────────┤
│ - Tags   │                                              │
│ - Date   │   PhotoGrid (infinite scroll)                │
│ - Camera │                                              │
│          │                                              │
│ [collapr]│                                              │
└──────────┴──────────────────────────────────────────────┘
```

- Sidebar collapses to an icon rail on small screens.
- Active filters render as removable chips in the toolbar row.
- Timeline view replaces the grid with year/month section headers above photo rows.

---

### `/photo/[id]` — Photo Viewer (Lightbox)

**Purpose:** Fullscreen photo detail with metadata.

**Layout:**
```
┌─────────────────────────────────────────────────────────┐
│ ← Back   filename.jpg                    [Panel toggle] │
├──────────────────────────────────┬──────────────────────┤
│                                  │ EXIF Panel           │
│                                  │ ─────────────        │
│   Image (centered, fill height)  │ Camera body          │
│                                  │ Lens                 │
│                                  │ Aperture / Shutter   │
│  ← Prev          Next →          │ ISO / Focal length   │
│                                  │ ─────────────        │
│                                  │ Map (if GPS)         │
│                                  │ ─────────────        │
│                                  │ Tags (pills)         │
│                                  │ + Add tag            │
└──────────────────────────────────┴──────────────────────┘
```

- Panel collapses to give the image full width.
- Keyboard: `←` / `→` navigate; `I` toggles panel; `Escape` returns to library.

---

### `/upload` — Upload Zone

**Purpose:** Dedicated upload surface with progress tracking and dedup handling.

**Layout:**
```
┌─────────────────────────────────────────────────────────┐
│ ← Back to Library                                       │
├─────────────────────────────────────────────────────────┤
│                                                         │
│  ┌───────────────────────────────────────────────────┐  │
│  │                                                   │  │
│  │   Drop photos or folders here                     │  │
│  │   or  [Choose Files]  [Choose Folder]             │  │
│  │                                                   │  │
│  └───────────────────────────────────────────────────┘  │
│                                                         │
│  File List:                                             │
│  ● photo_001.jpg  ████████░░  80%  Uploading           │
│  ✓ photo_002.jpg              Done                      │
│  ⚠ photo_003.jpg              Duplicate — decide        │
│  ○ photo_004.raw              Queued                    │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

Duplicate warning opens a modal overlay (see DuplicateWarning component).

---

### `/albums` — Albums Grid

**Purpose:** Overview of all albums.

**Layout:** Standard TopBar + grid of AlbumCard components (cover image, name, photo count). New Album button in top right.

---

### `/albums/[id]` — Album View

**Purpose:** Library grid scoped to one album.

Identical layout to `/` but without the filter sidebar. Album name in the page header. Share button in toolbar.

---

### `/search` — Search Results

**Purpose:** Display results for a natural language query.

**Layout:**
```
┌─────────────────────────────────────────────────────────┐
│ TopBar                                                  │
├─────────────────────────────────────────────────────────┤
│ 🔍 [sunset in the mountains last summer      ] [Clear]  │
│ 42 results · Interpreted as: tags [sunset, mountain] …  │
├─────────────────────────────────────────────────────────┤
│ PhotoGrid (results)                                     │
└─────────────────────────────────────────────────────────┘
```

---

### `/share/[token]` — Public Album View

**Purpose:** Read-only view for external viewers; no authentication required.

**Layout:** No navigation bar (no auth controls). Album name + photo count in a minimal header. Photo grid below. Footer with "Powered by clang-photo-manager". No download buttons unless explicitly added in Phase 3.

---

### `/settings` — Settings

**Sections:**
- **Storage:** S3 bucket name, region, access key (masked), test connection
- **AI:** Claude API key (masked), tagging on/off toggle, NL search on/off toggle
- **Account:** Change password / magic link email

---

## Key Components

### `PhotoGrid`

- Uniform grid (not masonry) with configurable column count.
- Virtualized with `react-virtual` or `@tanstack/react-virtual` for 10k+ photos.
- Loads next page when user scrolls within 200px of the bottom.
- Accepts a `photos` prop + `onLoadMore` callback.

### `PhotoCard`

- Renders `<img>` with the `sm` thumbnail by default.
- On hover: overlay with date (bottom-left) and tag count badge (bottom-right).
- Click navigates to `/photo/[id]`.
- Shows a spinner placeholder while thumbnail URL is pending.

### `Lightbox`

- Full-viewport overlay with `position: fixed`.
- Image rendered with `object-fit: contain` centered in the available space.
- Prev/Next buttons on image edges; also responds to keyboard arrows.
- Swipe gesture support (touch devices).
- Escape closes and returns to previous scroll position in the grid.

### `ExifPanel`

- Right-side collapsible panel (slide in/out).
- Sections: Camera Settings (tabular) → Map (if GPS present) → Tags.
- Camera settings use monospace font for alignment.
- Map: Mapbox or Leaflet embed centered on GPS coordinates, zoom 13, non-interactive marker.

### `UploadDropzone`

- Full-area drag target with dashed border; highlights on drag-enter.
- Accepts `multiple` and `webkitdirectory` attributes to handle folders.
- On file selection, hashes each file client-side and begins the pipeline.
- Renders a scrollable file list below the drop zone.
- Each row: file icon · filename · progress bar · status badge.

### `DuplicateWarning`

- Modal dialog (centered, max-width 680px).
- Two-column layout: existing photo thumbnail (left) vs incoming photo thumbnail (right).
- Below each: file metadata (date, size, dimensions).
- Two CTA buttons: **Skip** (secondary) and **Keep Both** (primary).
- Triggered per-file; queue pauses until user decides.

### `TagEditor`

- Inline pill list of current tags.
- Each pill: tag name + `×` remove button. AI tags shown in violet, manual in cyan.
- Append input with autocomplete dropdown (matches existing tag names as user types).
- Submit on Enter or selecting a suggestion.

### `FilterSidebar`

- **Tags section:** Searchable list of all tags with checkbox per tag and photo count. Multi-select.
- **Date range:** Two date picker inputs (from / to).
- **Camera model:** Dropdown list of all camera models found in EXIF data. Multi-select.
- **Clear All** button at the bottom.
- Active filter count badge on the sidebar toggle icon.

### `SearchBar`

- Prominent full-width input in the TopBar.
- Placeholder: "Search photos…"
- Recent searches shown in a dropdown on focus (stored in localStorage).
- Submitting navigates to `/search?q=…`.

### `AlbumShareModal`

- Modal opened from album view Share button.
- Shows current active share link if one exists (with copy button).
- Expiry selector: 24 hours / 7 days / 30 days / Custom date.
- **Generate Link** button → calls `POST /api/albums/[id]/share`.
- **Revoke** link to delete the active share.

---

## UX Flows

### Upload Flow

```
User drops files onto /upload
  → UploadDropzone collects File objects
  → For each file (in parallel, up to 3 concurrent):
      1. Hash via SubtleCrypto
      2. POST /api/photos/check-duplicate
         → If duplicate: pause this file, show DuplicateWarning modal
            → Skip: mark file as "Skipped", continue queue
            → Keep Both: continue as if no duplicate
      3. POST /api/photos/presign → get presigned URL
      4. PUT to S3 (track XHR progress for progress bar)
      5. POST /api/photos → register in DB
         → File status: "Processing" (thumbnail + AI tagging happening async)
      6. File status updates to "Done" when DB record confirmed
  → New photos appear in Library grid after a short poll or WebSocket event
```

### Natural Language Search Flow

```
User types in SearchBar → navigates to /search?q=…
  → /search page mounts, reads q from URL
  → GET /api/search?q=… (debounced 300ms)
      → Server: POST to Claude with the query text
      → Claude returns { tags, dateHint, location }
      → Server builds Prisma WHERE clause
      → Returns paginated Photo results + interpretation string
  → Page renders interpretation chip + PhotoGrid of results
  → User can edit query in the search bar inline (updates URL, re-fetches)
```

### Sharing Flow

```
User opens an album → clicks Share button
  → AlbumShareModal opens
  → User selects expiry duration
  → Clicks "Generate Link"
      → POST /api/albums/[id]/share { expiresAt }
      → Server creates AlbumShare record, returns { token, expiresAt }
  → Modal shows full URL: https://app.domain/share/{token}
  → User copies link
  → Viewer opens /share/[token]
      → Server validates token and expiresAt
      → Renders album grid with S3 presigned thumbnail URLs (1h TTL)
      → No auth controls visible
```

### Tagging Flow

```
On upload (async, after photo record created):
  → Server fetches md thumbnail as signed URL
  → POST to Claude Vision with tagging prompt
  → Claude returns { scene: [...], landmarks: [...], confidence: {...} }
  → Server upserts Tags, creates PhotoTag records with source: "ai"
  → Photo detail page shows AI tags in violet pills

User manually adds tag:
  → Clicks tag input in ExifPanel or photo detail
  → Types tag name → autocomplete suggests existing tags
  → Presses Enter → POST /api/photos/[id] { addTag: "name" }
  → Tag appears in cyan pill immediately (optimistic update)

User removes tag:
  → Clicks × on a tag pill
  → PATCH /api/photos/[id] { removeTag: "tagId" }
  → Pill removed immediately (optimistic update)
```
