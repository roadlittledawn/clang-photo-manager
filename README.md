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
- **Settings** — config status dashboard; change password at runtime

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
| `AUTH_SECRET` | Random 32-char secret (`openssl rand -base64 32`) |
| `NEXTAUTH_URL` | App base URL (`http://localhost:3000` for local) |
| `ADMIN_EMAIL` | Login email |
| `ADMIN_PASSWORD_HASH` | bcrypt hash of your password |

**Generate a password hash:**
```bash
node -e "const b=require('bcryptjs'); b.hash('yourpassword',12).then(console.log)"
```

> **Gotcha:** bcrypt hashes contain `$` signs. In `.env.local`, dotenv expands bare `$` as variable references — escape every `$` with a backslash:
> ```
> ADMIN_PASSWORD_HASH=\$2b\$12\$...
> ```
> Single quotes do **not** work here; only backslash escaping does.

### 3. S3 bucket configuration

The bucket must be **private** (block all public access). All photo access uses presigned URLs generated server-side with a 1-hour TTL.

Recommended CORS configuration for uploads:
```json
[{
  "AllowedHeaders": ["*"],
  "AllowedMethods": ["PUT", "GET"],
  "AllowedOrigins": ["http://localhost:3000", "https://yourdomain.com"],
  "MaxAgeSeconds": 3000
}]
```

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and log in with your configured credentials.

## Deployment

### Vercel (recommended)

1. Push to GitHub
2. Import repo at [vercel.com/new](https://vercel.com/new)
3. Add all environment variables in the Vercel dashboard
4. Deploy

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
