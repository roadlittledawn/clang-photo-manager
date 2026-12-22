@AGENTS.md

# Developer Notes for Claude Code

## Stack

- **Next.js 16** (App Router), TypeScript, CSS Modules (dark-mode only)
- **MongoDB + Mongoose** — single Atlas cluster; see `src/models/`
- **AWS S3** — private bucket; all access via presigned GET URLs (1hr TTL)
- **clang-auth** — SSO via the `ca_access` cookie (ES256 JWT verified with `jose`); see `docs/clang-auth-migration.md`
- **Sharp** — WebP thumbnail generation (sm 400px / md 1200px / lg 2400px)
- **exifr** — EXIF extraction
- **@tanstack/react-virtual** — `useWindowVirtualizer` for photo grid
- **Leaflet + react-leaflet** — GPS map in EXIF panel (dynamic import, ssr:false)
- **@anthropic-ai/sdk** — Claude claude-sonnet-4-6 for auto-tagging and NL search

## Next.js 16 breaking changes (CRITICAL)

**Always apply these patterns:**

```tsx
// Route handlers — params is a Promise
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
}

// Server pages
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
}

// Client pages — use React.use()
'use client'
import { use } from 'react'
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
}

// cookies() and headers() are async
const cookieStore = await cookies()

// useSearchParams() requires a Suspense boundary — split into inner + outer component
'use client'
import { Suspense } from 'react'
function Inner() { const p = useSearchParams(); ... }
export default function Page() { return <Suspense><Inner /></Suspense> }
```

## Project conventions

- **CSS Modules** colocated with each component (e.g. `Foo.tsx` + `Foo.module.css`)
- **Design tokens** in `src/app/globals.css` — always use CSS variables, never hardcode colors/spacing
- **Mongoose models** use `mongoose.models.X ?? mongoose.model(...)` to avoid hot-reload re-registration
- **Background jobs** use `after()` from `next/server` (stable since v15.1) — used in upload pipeline
- **No Tailwind** — CSS Modules only
- **Single user** — no multi-user support; every protected API route starts with `const guard = await requireUser(); if (guard.response) return guard.response` (`src/lib/auth/current-user.ts`). Client calls to protected APIs use `authFetch()` from `src/lib/auth/client.ts`, never plain `fetch()`, so the 15-minute token refreshes

## Key files

| File | Purpose |
|---|---|
| `src/lib/auth/clang-auth.ts` | Token verification and pure helpers (edge-safe, no DB) |
| `src/lib/auth/current-user.ts` | `getCurrentUser()` / `requireUser()` for route handlers |
| `src/lib/auth/client.ts` | Browser: `authFetch()`, refresh, sign-out |
| `src/components/layout/AuthProvider.tsx` | `useAuth()`; refresh timer; skipped on `/share/*` |
| `src/proxy.ts` | Route protection (Next.js 16 renamed middleware → proxy); public: `/login`, `/share/*`, `/api/share/*`; CSRF origin check on API writes |
| `src/lib/mongodb.ts` | Cached Mongoose connection |
| `src/lib/s3.ts` | S3Client singleton |
| `src/lib/anthropic.ts` | Anthropic client singleton |
| `src/lib/processing.ts` | Download from S3 → EXIF extraction → thumbnail generation → tagging |
| `src/lib/tagging.ts` | Claude Vision auto-tagging (scene + landmarks) |
| `src/lib/hash.ts` | SHA-256 via SubtleCrypto (client-side) |
| `src/models/Photo.ts` | Photo schema with embedded tags |
| `src/models/Album.ts` | Album schema with embedded AlbumShare subdocs |
| `src/app/globals.css` | Design tokens (CSS custom properties) |
| `TASKS.md` | Project task checklist — keep updated as work is completed |

## S3 key structure

```
originals/{year}/{month}/{sha256}.{ext}
thumbnails/{sha256}/sm.webp    (400px wide)
thumbnails/{sha256}/md.webp    (1200px wide)
thumbnails/{sha256}/lg.webp    (2400px wide)
```

All S3 keys stored in DB; presigned GET URLs generated fresh on every API response (1hr TTL). The bucket must be private.

## Upload pipeline

1. Client hashes file (SHA-256) via SubtleCrypto
2. `POST /api/photos/check-duplicate` — hash lookup
3. If duplicate: `DuplicateWarning` modal → user skips or keeps both
4. `POST /api/photos/presign` → presigned PUT URL
5. XHR direct browser → S3 with progress tracking
6. `POST /api/photos` → create Photo document, `after()` fires:
   - `processPhoto()`: download → EXIF extract → Sharp thumbnails → upload to S3
   - `tagPhoto()`: Claude Vision → parse JSON → embed tags with `source: 'ai'`

## AI integration

- **Auto-tagging**: `src/lib/tagging.ts` — presigns md thumbnail, sends to Claude Vision, parses `{scene, landmarks, confidence}` JSON, slugifies and saves
- **NL search**: `src/app/api/search/route.ts` — Claude parses free-text into `{tags, dateHint, location}`, builds MongoDB filter

## Branching

```
<type>/<slug> ──PR──→ develop ──release PR──→ main
```

- `develop` is the default branch. Branch from it and open PRs back into it; `<type>` is `feat`, `fix`, `refactor`, `perf`, `chore` or `docs`
- Release: open a PR from `develop` to `main`. Merging to `main` deploys to production on Vercel; every other branch gets a preview
- An urgent production fix may branch from `main`; merge it back into `develop` straight away
- Rulesets on `main` and `develop` block direct pushes, force pushes and deletion, and require the `Lint & Build` CI check

## Common commands

```bash
npm run dev      # local dev server: open http://photos.localtest.me:3005 (not localhost; needs local clang-auth)
npm run test:auth # auth unit tests (no network)
npm run build    # production build
npm run lint     # ESLint
```

## Deferred features (not yet implemented)

- RAW file support (needs dcraw/libraw system dependency)
- HEIC/HEIF support (needs libvips compiled with HEIC support)
