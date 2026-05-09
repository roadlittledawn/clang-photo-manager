# Architecture Notes

## Data models

### Photo
```
_id           ObjectId
filename      String
s3Key         String          — originals/{year}/{month}/{sha256}.{ext}
thumbnailKeys { sm, md, lg }  — S3 keys for WebP thumbnails
mimeType      String
sha256        String          — indexed; used for dedup
sizeBytes     Number
width/height  Number
takenAt       Date            — from EXIF DateTimeOriginal; indexed
uploadedAt    Date
exif          Object          — raw exifr output
gpsLat/Lng    Number          — extracted from EXIF GPS tags
tags          [{ name, slug, source('ai'|'manual'), confidence }]  — embedded
aiTagsGeneratedAt  Date
```

### Album
```
_id           ObjectId
name          String
slug          String          — unique, URL-safe
coverPhotoId  ObjectId ref
photoIds      [ObjectId]      — ordered array; determines display order
shares        [{ _id, token, expiresAt, createdAt }]  — embedded subdocs
createdAt     Date
```
Index: `shares.token` (for public share lookups)

### AppSettings
```
_id           ObjectId
passwordHash  String | null   — overrides ADMIN_PASSWORD_HASH env var
updatedAt     Date
```
Single document. Created on first password change via `/settings`.

## API routes

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/photos/check-duplicate` | ✓ | Hash lookup; returns existing photo if found |
| POST | `/api/photos/presign` | ✓ | Issue presigned S3 PUT URL |
| GET | `/api/photos` | ✓ | Paginated library (cursor-based), filterable |
| POST | `/api/photos` | ✓ | Create Photo doc; fires background processing |
| GET | `/api/photos/[id]` | ✓ | Single photo + presigned lg/md/original URLs + prev/next IDs |
| PATCH | `/api/photos/[id]` | ✓ | Add/remove tags |
| DELETE | `/api/photos/[id]` | ✓ | Delete doc + all S3 objects |
| GET | `/api/tags` | ✓ | Tag list with counts (aggregation) |
| GET | `/api/cameras` | ✓ | Camera model list with counts |
| GET | `/api/search` | ✓ | NL + tag search via Claude |
| GET | `/api/albums` | ✓ | List albums with presigned cover URLs |
| POST | `/api/albums` | ✓ | Create album |
| GET | `/api/albums/[id]` | ✓ | Album + paginated photos (offset-based) |
| PATCH | `/api/albums/[id]` | ✓ | Rename / set cover / add photo (`addPhotoId`) / bulk-add photos (`addPhotoIds[]`) / remove photo |
| DELETE | `/api/albums/[id]` | ✓ | Delete album (photos stay in library) |
| POST | `/api/albums/[id]/share` | ✓ | Generate share token |
| GET | `/api/albums/[id]/share` | ✓ | List active shares |
| DELETE | `/api/albums/[id]/share/[shareId]` | ✓ | Revoke share |
| GET | `/api/share/[token]` | public | Public album view |
| GET | `/api/settings` | ✓ | Config status |
| PATCH | `/api/settings` | ✓ | Change password |

## Presigned URL strategy

All S3 objects are private. Every API response that includes photo data generates fresh presigned GET URLs (`expiresIn: 3600` — 1 hour). No URLs are cached server-side. The client always gets fresh URLs from the API on page load / navigation.

## Pagination

- **Library** (`/api/photos`): cursor-based (`_id` descending); `nextCursor` is the `_id` of the last returned photo
- **Album photos** (`/api/albums/[id]`): offset-based; album `photoIds` array preserves manual order
- **Search** (`/api/search`): cursor-based, same as library

## Background processing (after())

`after()` from `next/server` runs after the HTTP response is sent. Used in `POST /api/photos`:
1. Download original from S3
2. Extract EXIF via exifr (update photo doc with takenAt, gpsLat/Lng, exif fields)
3. Generate sm/md/lg WebP thumbnails via Sharp, upload to S3
4. Presign md thumbnail → Claude Vision → parse tags → update photo doc

## Auth

NextAuth v5 (beta), JWT strategy. Single user only. `authorize()` in `src/auth.ts`:
1. Check `AppSettings.passwordHash` (set via Settings page)
2. Fall back to `ADMIN_PASSWORD_HASH` env var
3. Compare with bcryptjs

Session is a JWT; `auth()` is called at the top of every protected API route.

## Caveats

- **Sharp on Vercel**: Sharp includes native binaries. Vercel auto-detects and uses the correct platform binary. No extra config needed.
- **Function timeout**: Large file processing (EXIF + 3 thumbnail sizes) can take 5–15s for large RAW files. Vercel Pro/Enterprise plans have longer function timeouts. With free plan, processing may time out for very large files — thumbnails and tags would not be generated but the original is already safely in S3.
- **MongoDB connection pooling**: The `src/lib/mongodb.ts` uses a cached global connection to survive Next.js hot reloads in dev and cold starts in serverless.
- **Leaflet SSR**: `GpsMap` uses `dynamic(() => import('./GpsMap'), { ssr: false })` because Leaflet requires browser APIs.
- **proxy.ts**: Next.js 16 renamed `middleware.ts` to `proxy.ts`. Functionality is identical.
- **useSearchParams()**: Any client component using `useSearchParams()` must be wrapped in a `<Suspense>` boundary, or the build will fail during static prerendering. Pattern: split into an inner component that calls the hook and an outer page that wraps it in `<Suspense>`.
