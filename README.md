# clang-photo-manager

A personal photo library manager. Upload, organize, and search your photo collection with AI-powered tagging and natural language search.

## Features

- **Upload** — drag-and-drop or file picker; SHA-256 dedup detection with side-by-side comparison
- **Library** — infinite-scroll grid and date timeline views with density toggle
- **Filtering** — tag multi-select, date range, camera model filter sidebar
- **Photo viewer** — fullscreen lightbox with EXIF panel, GPS map, and tag editor
- **AI tagging** — Claude Vision auto-tags scene, subjects, and landmarks on upload
- **NL search** — describe what you're looking for in plain English; Claude parses intent
- **Albums** — create/rename/delete; add/remove individual photos; bulk-select photos from the library grid and add to an album in one step; search albums by name; set cover photo
- **Sharing** — generate time-limited public links for albums (no auth required for viewer)
- **Settings** — config status dashboard and account info (sign-out is in the menu under your name, top left)

## Requirements

- Node.js 20+
- MongoDB (local or Atlas)
- AWS S3 bucket (private)
- Anthropic API key (for AI tagging + search)

## Setup

### 1. Clone and install

```bash
git clone https://github.com/roadlittledawn/clang-photo-manager.git
cd clang-photo-manager
npm install
```

### 2. Environment variables

Copy `.env.local.example` to `.env.local` and fill in all values:

```bash
cp .env.local.example .env.local
```

| Variable | Description |
|---|---|
| `MONGODB_URI` | MongoDB connection string |
| `AWS_REGION` | S3 bucket region (e.g. `us-east-1`) |
| `AWS_ACCESS_KEY_ID` | AWS access key |
| `AWS_SECRET_ACCESS_KEY` | AWS secret key |
| `AWS_S3_BUCKET` | S3 bucket name (must be **private**) |
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `AUTH_BASE_URL` | clang-auth URL (`https://auth.clintonlangosch.com`; `http://auth.localtest.me:4000` locally) |
| `AUTH_APP_SLUG` | This app's clang-auth slug: `photos` |

### Authentication

Sign-in is handled by [clang-auth](https://github.com/roadlittledawn/service-clang-auth-claude): one sign-in for every `*.clintonlangosch.com` app. The app stores no passwords. To give an account access:

```bash
clang-auth grant set you@example.com photos --role admin
```

Shared album links (`/share/<token>`) are public and need no account. Details: [`docs/clang-auth-migration.md`](docs/clang-auth-migration.md).

### 3. S3 bucket configuration

The bucket must be **private** (block all public access). All photo access uses presigned URLs generated server-side with a 1-hour TTL.

Recommended CORS configuration for uploads:
```json
[{
  "AllowedHeaders": ["*"],
  "AllowedMethods": ["PUT", "GET"],
  "AllowedOrigins": ["http://photos.localtest.me:3005", "https://photos.clintonlangosch.com"],
  "MaxAgeSeconds": 3000
}]
```

### 4. Run locally

Run [clang-auth locally](https://github.com/roadlittledawn/service-clang-auth-claude#quickstart-local-development) on `auth.localtest.me:4000`, and register this app there once:

```bash
clang-auth app create photos --name Photos --origin http://photos.localtest.me:3005
clang-auth grant set dev@localtest.me photos --role admin
```

Then:

```bash
npm run dev
```

Open [http://photos.localtest.me:3005](http://photos.localtest.me:3005), **not** `localhost` (the auth cookie is set on `.localtest.me` and never sent to `localhost`), and sign in as `dev@localtest.me`.

> `.env.local` may point at the real database and bucket. Override `MONGODB_URI` with a local database before testing uploads or deletes.

## Branching

Work happens on `<type>/<slug>` branches (`feat/…`, `fix/…`, `docs/…`) cut from `develop`, the default branch, and merged back by PR. A release is a PR from `develop` to `main`; merging it deploys to production. CI must pass on both.

## Deployment

### Vercel (recommended)

1. Push to GitHub
2. Import repo at [vercel.com/new](https://vercel.com/new)
3. Add all environment variables in the Vercel dashboard, for **Production and Preview**. `AUTH_BASE_URL` and `AUTH_APP_SLUG` are needed at runtime; the build itself succeeds without them.
4. Deploy

> **Previews:** `*.vercel.app` preview URLs can't receive the clang-auth cookie (it's set on `.clintonlangosch.com`), so on a preview only shared album pages work; everything else sends you to clang-auth, which refuses the unregistered origin. Test sign-in locally or on production.

The app uses Next.js App Router and is compatible with Vercel's serverless runtime. Sharp's native binaries are auto-detected by Vercel — no extra config needed.

> **Function timeout:** Thumbnail generation (EXIF + 3 Sharp sizes) can take 5–15 s for large files. Vercel's free plan has a 10 s limit; very large files may time out during processing. The original is already safely in S3 — only thumbnails and AI tags would be skipped. Upgrade to Pro/Enterprise for the 60 s limit.

### Self-hosted

```bash
npm run build
npm start
```

## Architecture

See [`docs/architecture.md`](docs/architecture.md) for detailed notes on the data models, upload pipeline, AI integration, and API routes.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `U` | Go to upload page |
| `←` / `→` | Previous / next photo in viewer |
| `I` | Toggle EXIF info panel |
| `Esc` | Close modal / return to library |

## Limitations

- **RAW files** — not supported (requires dcraw/libraw system dependency not available on Vercel)
- **HEIC/HEIF** — not supported (requires libvips compiled with HEIC support)
- **Single user only** — no multi-user or team support
