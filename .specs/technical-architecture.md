# Technical Architecture — clang-photo-manager

## Stack Overview

| Layer | Technology |
|---|---|
| Framework | Next.js 14 (App Router), TypeScript |
| Styling | Tailwind CSS |
| Database | PostgreSQL — Supabase (local dev) / AWS RDS (prod) |
| ORM | Prisma |
| Storage | AWS S3 |
| Image processing | Sharp (JPEG/HEIC thumbnails + WebP conversion), dcraw or libraw (RAW → JPEG preview) |
| Dedup | SHA-256 via SubtleCrypto API (client-side, before upload) |
| AI | Claude claude-sonnet-4-6 Vision API (auto-tagging + NL search intent parsing) |
| Maps | Mapbox GL JS or Leaflet (GPS location display in EXIF panel) |
| Auth | NextAuth.js (credentials or magic link, single user) |
| Upload | S3 presigned POST URLs (direct browser → S3) |

---

## Data Models

```prisma
model Photo {
  id                String    @id @default(cuid())
  s3Key             String    @unique        // originals/{year}/{month}/{sha256}.{ext}
  thumbnailKeys     Json                     // { sm, md, lg } → S3 keys
  filename          String
  mimeType          String
  sha256            String    @unique
  sizeBytes         Int
  width             Int?
  height            Int?
  takenAt           DateTime?               // from EXIF DateTimeOriginal
  uploadedAt        DateTime  @default(now())
  exif              Json?                   // full EXIF blob from exifr
  gpsLat            Float?
  gpsLng            Float?
  aiTagsGeneratedAt DateTime?
  tags              PhotoTag[]
  albums            PhotoAlbum[]
}

model Tag {
  id     String     @id @default(cuid())
  name   String     @unique
  slug   String     @unique
  source TagSource
  photos PhotoTag[]
}

enum TagSource {
  manual
  ai
}

model PhotoTag {
  photo      Photo  @relation(fields: [photoId], references: [id], onDelete: Cascade)
  photoId    String
  tag        Tag    @relation(fields: [tagId], references: [id], onDelete: Cascade)
  tagId      String
  confidence Float?                         // 0–1 for AI tags; null for manual

  @@id([photoId, tagId])
}

model Album {
  id           String       @id @default(cuid())
  name         String
  slug         String       @unique
  coverPhotoId String?
  createdAt    DateTime     @default(now())
  photos       PhotoAlbum[]
  shares       AlbumShare[]
}

model PhotoAlbum {
  photo    Photo  @relation(fields: [photoId], references: [id], onDelete: Cascade)
  photoId  String
  album    Album  @relation(fields: [albumId], references: [id], onDelete: Cascade)
  albumId  String
  addedAt  DateTime @default(now())
  position Int

  @@id([photoId, albumId])
}

model AlbumShare {
  id        String    @id @default(cuid())
  album     Album     @relation(fields: [albumId], references: [id], onDelete: Cascade)
  albumId   String
  token     String    @unique @default(cuid())
  expiresAt DateTime
  createdAt DateTime  @default(now())
}
```

---

## S3 Key Structure

```
originals/{year}/{month}/{sha256}.{ext}
    e.g. originals/2024/07/a3f9…c1.jpg

thumbnails/{sha256}/sm.webp     (400px longest edge)
thumbnails/{sha256}/md.webp     (1200px longest edge)
thumbnails/{sha256}/lg.webp     (2400px longest edge)
```

- Originals keyed by year/month for human browsability.
- Thumbnails keyed by content hash — regenerating them is idempotent.
- RAW files store the original alongside a generated JPEG preview under `thumbnails/`.

---

## Upload Pipeline

```
1. Client: hash file via SubtleCrypto SHA-256
2. POST /api/photos/check-duplicate { sha256 }
   → 200 { exists: false }
   → 200 { exists: true, photo: { id, thumbnailKeys, takenAt, ... } }
3. If duplicate → render DuplicateWarning modal
   → user picks "Skip" (abort) or "Keep Both" (continue with new record)
4. POST /api/photos/presign { filename, mimeType, sha256 }
   → returns { uploadUrl, s3Key, fields } (presigned POST)
5. Browser PUTs file directly to S3 using presigned URL
6. POST /api/photos { s3Key, filename, mimeType, sha256, sizeBytes }
   → creates Photo DB record
   → enqueues background jobs:
      a. Extract EXIF with exifr; PATCH photo record with exif, gpsLat, gpsLng, takenAt
      b. Generate thumbnails with Sharp (or dcraw for RAW) → upload to S3 → PATCH thumbnailKeys
      c. Call Claude Vision with md thumbnail → parse tags → create Tag + PhotoTag records
```

Background jobs run as Next.js Route Handler async tasks or a lightweight queue (e.g. BullMQ + Redis, or Supabase Edge Functions). Photos appear in the grid immediately after step 6; thumbnails and tags populate asynchronously.

---

## AI Integration

### Auto-Tagging (on upload)

```typescript
// Pseudocode
const response = await anthropic.messages.create({
  model: "claude-sonnet-4-6",
  max_tokens: 1024,
  messages: [{
    role: "user",
    content: [
      {
        type: "image",
        source: { type: "url", url: signedThumbnailUrl },
      },
      {
        type: "text",
        text: `Analyze this photo and return a JSON object with:
- "scene": array of scene/subject labels (e.g. ["beach", "sunset", "portrait"])
- "landmarks": array of location or landmark names if identifiable (e.g. ["Eiffel Tower", "Paris"])
- "confidence": object mapping each tag to a 0–1 confidence score
Return only valid JSON.`,
      },
    ],
  }],
});
```

Tags are stored in the `Tag` table with `source: "ai"` and confidence scores in `PhotoTag.confidence`.

### Natural Language Search

```typescript
// Pseudocode — /api/search?q=sunset+in+mountains+last+summer
const intent = await anthropic.messages.create({
  model: "claude-sonnet-4-6",
  max_tokens: 512,
  messages: [{
    role: "user",
    content: `Parse this photo search query and return JSON:
Query: "${q}"
Return: { "tags": string[], "dateHint": { "year"?: number, "season"?: string, "after"?: string, "before"?: string } | null, "location": string | null }
Return only valid JSON.`,
  }],
});
// Use intent to build Prisma WHERE clause filtering PhotoTag and Photo fields
```

---

## API Routes

| Method | Route | Auth | Description |
|---|---|---|---|
| POST | `/api/photos/check-duplicate` | Required | Check SHA-256 against DB |
| POST | `/api/photos/presign` | Required | Return presigned S3 POST URL |
| POST | `/api/photos` | Required | Create photo record, trigger background jobs |
| GET | `/api/photos` | Required | Paginated list; query params: `cursor`, `limit`, `tags`, `dateFrom`, `dateTo`, `camera` |
| GET | `/api/photos/[id]` | Required | Single photo with EXIF, tags, album membership |
| PATCH | `/api/photos/[id]` | Required | Update tags, album membership |
| DELETE | `/api/photos/[id]` | Required | Delete photo record + S3 objects |
| GET | `/api/tags` | Required | All tags with counts |
| POST | `/api/albums` | Required | Create album |
| GET | `/api/albums` | Required | List albums |
| GET | `/api/albums/[id]` | Required | Album + photos |
| PATCH | `/api/albums/[id]` | Required | Rename, set cover photo |
| DELETE | `/api/albums/[id]` | Required | Delete album (photos remain) |
| POST | `/api/albums/[id]/share` | Required | Generate share token with expiry |
| DELETE | `/api/albums/[id]/share/[shareId]` | Required | Revoke share link |
| GET | `/api/search` | Required | NL + tag search; `?q=` |
| GET | `/share/[token]` | None | Public album view — validates token + expiry |

---

## Auth

- **NextAuth.js** with a single-user credential provider or magic link (email).
- All `/api/*` routes except `/share/[token]` require a valid session.
- The public `/share/[token]` page is a Next.js App Router page that reads the `AlbumShare` record server-side, validates `expiresAt`, and renders photos from S3 using temporary signed URLs.
- S3 bucket is private; all photo URLs served to clients (including the public share page) are pre-signed with short TTLs (e.g. 1 hour).
