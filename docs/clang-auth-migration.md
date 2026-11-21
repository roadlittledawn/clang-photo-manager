# Plan: migrate clang-photo-manager auth to clang-auth

Branch: `docs/clang-auth-migration-plan` (from `main`), holding both this plan and the code. The PR targets `main`, which deploys straight to production on Vercel; this repo has no `develop` branch. See [Merging to `main`](#merging-to-main) for what Vercel needs first.

Reference docs, in the clang-auth repo (`~/Projects/service-clang-auth-claude`): `docs/integration-guide.md`, `docs/migrating-apps.md` and `docs/how-it-works.md`. Lexicon (`web-wtq`), the Knowledgebase (`app-knowledgebase`) and App Cooking (`app-cooking`, `docs/clang-auth-migration.md`) were migrated the same way. App Cooking is the closest match (Next.js 16, Auth.js v5 beta, Mongoose, Vercel), so this plan ports its helpers: the token verifier, `authFetch`, the session hint and the CSRF origin check.

## Status

| Part | State |
|---|---|
| Plan | Drafted 2026-11-21. D1, D3 and D7 confirmed the same day. |
| Code (Parts 1–4) | **Done** on this branch (2026-11-21). `npm run test:auth` (21 tests), `npm run lint` (no new warnings), and `npm run build` pass; the build lists `ƒ Proxy (Middleware)`. The build also succeeds with **no** env vars set, so a preview build can't fail on missing auth config. |
| Local checks | **Done** (2026-11-21, local clang-auth and a throwaway local database, with minted tokens). Signed out: pages `307` to clang-auth with the full `redirect_uri`, APIs answer `401` JSON, `/share/*` and `/api/share/*` stay public, `/api/auth/session` is `404`, and `/login?callbackUrl=//evil.test` returns to `/`. Signed in: `/api/me`, `/api/settings` and reads work, and a same-origin `POST /api/albums` succeeds. A sibling-subdomain `Origin`, or no `Origin` at all, gets `403`. A user without a `photos` grant gets `403` on pages and APIs. The old host gets a `308` to the same path and query on `photos.clintonlangosch.com`. clang-auth answers refresh CORS for the local origin. Browser flow (logo menu, refresh, sign-out) verified locally by you the same day. |
| P1 | **Done 2026-11-21.** Domain added to the Vercel project, and Netlify DNS CNAME `photos → c262f9464cd99fcf.vercel-dns-017.com`. TLS was issued within about 15 s; the domain serves the current production app until the merge. |
| P2 | **Not needed.** The bucket's CORS already allows every origin (`AllowedOrigins: ["*"]`), so uploads work from the new domain. Narrowing it to the app's origins is optional (C3). |
| P3 | **Done 2026-11-21:** prod app `photos` (origin `https://photos.clintonlangosch.com`), with you granted `photos → admin`. |
| P4 | **Done 2026-11-21.** `AUTH_BASE_URL` and `AUTH_APP_SLUG` set in Vercel. |
| Cutover | PR #27 merged to `main` 2026-11-21. Next: V1 on production, then cleanup (C1–C4) in a couple of weeks. |

## Goal

- You sign in once at `https://auth.clintonlangosch.com` and you're signed in to the photo manager and every other `*.clintonlangosch.com` app you have a grant for.
- **Auth.js is removed completely**, including the Credentials provider, `/api/auth/*`, the in-app login form, the Settings page's password change, `AppSettings.passwordHash`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` and `AUTH_SECRET`. The app stores no passwords or auth secrets. It verifies a 15-minute ES256 token (`ca_access`) against clang-auth's public JWKS, with no call to the auth service per request.
- **Public album share links keep working**, including links already sent out on `clang-photo-manager.vercel.app`.
- Uploads, the AI pipeline and S3 access work the same way they do now.

## Current state (what changes)

The app is Next.js 16 with Auth.js (`next-auth@5.0.0-beta.31`, JWT strategy), Mongoose/MongoDB Atlas, S3 for originals and thumbnails, and Vercel (`iad1`). Production is `https://clang-photo-manager.vercel.app`. It's **single-user**: one email (`ADMIN_EMAIL`) and one bcrypt hash (`AppSettings.passwordHash`, falling back to `ADMIN_PASSWORD_HASH`). No model has an owner or user field, so **there are no user records to link** (unlike App Cooking's P5 migration).

| Piece | Today | After |
|---|---|---|
| `src/auth.ts`, `src/auth.config.ts`, `src/app/api/auth/[...nextauth]/route.ts` | Credentials provider. `authorize()` compares against `ADMIN_EMAIL` and the DB or env hash. | Deleted. |
| `src/proxy.ts` | Auth.js wrapper. Everything except `/login`, `/share/*`, `/api/share/*` and `/api/auth` redirects to `/login?callbackUrl=…`. **API routes are redirected too** (a 302 to an HTML page, not a `401`). | Rewritten: verifies `ca_access`, redirects pages to clang-auth, lets `/api` through to the handlers' `401`/`403`, and adds a CSRF check on `/api` writes. |
| `src/app/login/page.tsx` | Email and password form, `signIn('credentials')`. | A tiny redirect to clang-auth that keeps `callbackUrl`, so old links and bookmarks work. |
| 20 `auth()` call sites in `src/app/api/**` | `if (!session) return 401`. Only `session` being truthy is used. | `requireUser()`, which returns the same `401 {"error":"Unauthorized"}` (or `403 {"error":"Forbidden"}` without a grant). |
| `src/app/api/settings/route.ts` | `GET` shows `ADMIN_EMAIL` and the password source. `PATCH` changes the password. | `GET` shows the signed-in email and a link to the auth host. `PATCH` is deleted. |
| `src/app/settings/page.tsx` | Account card plus a change-password form. | Account card shows the clang-auth email and roles, read-only. The password form is deleted. |
| `src/models/AppSettings.ts` | Holds only `passwordHash`. | Deleted (the collection is dropped in cleanup, C1). |
| `TopBar.tsx` | The `clang` logo is a link to `/`. There's no sign-out anywhere in the app. | The logo becomes a menu button that shows your name when you're signed in. Its dropdown has **Library** and **Sign out** (D7). |
| Client `fetch` calls to protected APIs | About 30 plain `fetch()` calls (list below). They have never needed to handle expiry: the Auth.js session lasts 30 days. | `authFetch()`, because `ca_access` expires every 15 minutes (2.3). |
| `package.json` | `next-auth`, `@auth/mongodb-adapter` (unused), `bcryptjs`, `@types/bcryptjs`. | Removed. `jose` added. |
| CI (`.github/workflows/ci.yml`) | Builds with stub `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `NEXTAUTH_URL`. | Stubs `AUTH_BASE_URL` and `AUTH_APP_SLUG`, and runs `npm run test:auth`. |
| S3 bucket CORS | Allows the origins the browser uploads from. | **Must also allow `https://photos.clintonlangosch.com`** (P2), or every upload's direct `PUT` to S3 fails after cutover. |

What doesn't change: S3 keys and presigned URLs, the `after()` processing and tagging pipeline (it runs server-side after the response and needs no auth), the Photo and Album models, and the share-token logic.

## How it works after the change

```
browser (photos.clintonlangosch.com)
  │  cookie ca_access (Domain=.clintonlangosch.com, HttpOnly, Secure, 15 min)
  ├─► page / API request ──► src/proxy.ts
  │       POST/PUT/PATCH/DELETE /api/*    → Origin (or Referer) must equal this request's origin, else 403 (CSRF)
  │       public: /share/*, /api/share/*  → pass through, no token needed
  │       /api/*                          → pass through (handlers answer 401/403 as JSON)
  │       other page, no valid token      → 302 https://auth.clintonlangosch.com/login?redirect_uri=<url>
  │       other page, no `photos` grant   → 403 page (never a redirect: it would loop)
  │
  ├─► requireUser()      verify ca_access, require apps.photos → { sub, email, name, roles } or 401/403
  ├─► GET /api/me        → { sub, email, name, roles, exp } or 401 (drives AuthProvider's refresh timer)
  └─► auth.clintonlangosch.com
        /login?redirect_uri=…          sign in, or bounce straight back if a session exists
        POST /api/session/refresh      new ca_access (credentials: "include")
        POST /logout                   signs out of every app on the domain
```

**Why the CSRF check is new:** today the Auth.js cookie is host-only on `clang-photo-manager.vercel.app`. After the move, every `*.clintonlangosch.com` app is the same *site*, so `SameSite=Lax` no longer stops a sibling subdomain from sending a request that carries `ca_access`. For this app that would mean deleting photos or creating share links.

## Decisions

| # | Decision | Proposed choice | Why |
|---|---|---|---|
| D1 | Subdomain and slug | **`photos.clintonlangosch.com`, slug `photos`** (confirmed) | The convention is subdomain = slug. `photos` is short and says what it is. |
| D2 | Access rule | A valid token whose `apps` contains `photos`, **with any role**. No grant means `403`. | Same rule as the integration guide. The app is single-user, so roles don't change anything today. |
| D3 | Multi-user | **Out of scope** (confirmed). You're the only signed-in user; other people see specific albums only through share links, which need no account. Anyone with a `photos` grant would see and edit the whole library, so grant it only to yourself. | No model has an owner field. Per-user libraries would mean an `ownerSub` on `Photo` and `Album` plus a backfill; that's a separate project if it's ever wanted. |
| D4 | `AUTH_MODE` switch | **None.** Cut over directly, as kb, Lexicon and App Cooking did. | You're the only user. Vercel *Instant Rollback* returns to the previous deployment (old code, old env) in seconds, and the old hash stays in `AppSettings` until cleanup (C1). |
| D5 | How the browser learns `AUTH_BASE_URL` | The root layout (a server component) passes it as a prop to `AuthProvider`. | No new `NEXT_PUBLIC_` variable. Most pages are static, so the value is fixed at build time; on Vercel an env change needs a redeploy anyway. If it's unset, the layout passes `''` rather than throwing, so the build never fails on it. |
| D6 | CSRF origin source | Compare `Origin` (or `Referer`) with the request's own origin. No `APP_ORIGIN` variable. | Same as kb and App Cooking. Works locally, on previews and in prod. |
| D7 | Where sign-out lives | **The TopBar logo becomes the user menu** (confirmed). Signed in, it shows your name in place of `clang`. Clicking it opens a dropdown with **Library** (the logo's old link to `/`) and **Sign out**, captioned "Signs you out of all clintonlangosch.com apps". It's the only sign-out control. | There's no sign-out today, and the logo is where you look for who's signed in. Keeping Library in the menu means home is still one click away. clang-auth's sign-out is domain-wide, so the menu says so. |
| D8 | Old domain | `308` from `clang-photo-manager.vercel.app` to the same path and query on the new domain, in `next.config.ts` `redirects()`, matched on the host. | Bookmarks and **already-shared album links** keep working. The rule matches only the production alias, so preview deployments are unaffected. |
| D9 | Share link base URL | Unchanged: `AlbumShareModal` uses `window.location.origin`, so new links come out as `https://photos.clintonlangosch.com/share/<token>`. | Nothing to change. Old links are covered by D8. |
| D10 | Preview deployments (`*.vercel.app`) | Only the public share pages work. Everything else redirects to clang-auth, which then refuses the unregistered origin. Test auth locally and on prod. | `ca_access` can't reach `*.vercel.app` ([migrating-apps §5](../../service-clang-auth-claude/docs/migrating-apps.md#previews-and-staging)). |
| D11 | Tests | One `tsx` script, `scripts/test/auth.test.ts`, using `node:assert`, run by `npm run test:auth` and added to CI. | The repo has no test framework. Same approach as kb and App Cooking. |

## Prerequisites (outside this repo)

| Step | Action |
|---|---|
| P1 | **Custom domain.** Check first that `photos` is unused in Netlify DNS (zone `66351697a93f241eb3cbe686`) and that there are no CAA records. Vercel project → Settings → Domains → **Add Existing** `photos.clintonlangosch.com`, *alongside* `clang-photo-manager.vercel.app`. Add `CNAME photos → <target Vercel shows>` in Netlify DNS (`netlify api createDnsRecord`). Wait for TLS (about a minute for kb and cooking), then check that `https://photos.clintonlangosch.com/login` serves the current app. |
| P2 | **S3 bucket CORS.** Add `https://photos.clintonlangosch.com` (and `http://photos.localtest.me:3005` for local dev) to the bucket's `AllowedOrigins`, keeping the existing entries until cleanup. Check with `aws s3api get-bucket-cors --bucket <bucket>` first. Without this, uploads fail on the new domain even before the code changes, which is also a good way to test this step in P1. |
| P3 | **Register with prod clang-auth.** Run the CLI from outside the clang-auth repo, so it uses the prod config: `clang-auth app create photos --name Photos --origin https://photos.clintonlangosch.com`, then `clang-auth grant set <your email> photos --role admin`. |
| P4 | **Vercel env vars, Production and Preview:** `AUTH_BASE_URL=https://auth.clintonlangosch.com`, `AUTH_APP_SLUG=photos`. Keep `AUTH_SECRET`, `NEXTAUTH_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH` until cleanup (C2), so Instant Rollback still has them. |

## Part 1: server side

| Step | Change |
|---|---|
| 1.1 | **Dependencies.** Add `jose`. Remove `next-auth`, `@auth/mongodb-adapter`, `bcryptjs` and `@types/bcryptjs`. |
| 1.2 | **`src/lib/auth/clang-auth.ts`** (new), ported from App Cooking's file of the same name. `ACCESS_COOKIE = "ca_access"`. `authSettings()` reads `AUTH_BASE_URL` and `AUTH_APP_SLUG` and throws if either is missing. `verifyAccessToken(token)` uses a module-scoped `createRemoteJWKSet`, `algorithms: ["ES256"]`, `issuer: AUTH_BASE_URL` and `clockTolerance: 30`, and checks that `sub` and `apps` are present. Also `hasAccess(claims)`, `setJwksForTesting()` and `loginUrl(returnTo)`. It must stay edge-safe (no Mongoose), because the proxy imports it. |
| 1.3 | **`src/lib/auth/current-user.ts`** (new). `getCurrentUser(): Promise<CurrentUser \| null>`, wrapped in React `cache()`. It reads `ca_access` with `await cookies()`, verifies it and requires `apps.photos` (D2). `CurrentUser = { sub, email, name, roles }`; there's no DB lookup, because there's no user table (D3). Also `requireUser()`, which returns `{ user } \| { response }` with the `401 {"error":"Unauthorized"}` or `403 {"error":"Forbidden"}` JSON the handlers already return. |
| 1.4 | **Replace all 20 `auth()` calls** in `src/app/api/**` with `requireUser()`: `albums`, `albums/[id]`, `albums/[id]/share`, `albums/[id]/share/[shareId]`, `cameras`, `photos`, `photos/[id]`, `photos/check-duplicate`, `photos/presign`, `search`, `settings` and `tags`. Each is a two-line change. The `share/[token]/**` routes stay unauthenticated. |
| 1.5 | **Rewrite `src/proxy.ts`.** Keep the matcher. **CSRF:** for `POST/PUT/PATCH/DELETE` under `/api/`, `Origin` (or `Referer`'s origin, when `Origin` is missing) must equal the request's origin, else `403` (D6). `/api/share/*` is GET-only, so it's covered without an exception. **Public:** `/share/*`, `/api/share/*`, `/login`. **APIs:** pass through to the handlers, so the client gets a `401` it can refresh on instead of today's 302 to HTML. **Pages:** no valid token → `302` to `loginUrl(origin + pathname + search)`; valid token without the `photos` grant → `403` with a short "You don't have access to Photos" message. |
| 1.6 | **`GET /api/me`** (new): `CurrentUser` plus the token's `exp`, or `401`. |
| 1.7 | **Settings API.** `GET /api/settings` returns `account: { email, name, roles, authBaseUrl }` from `requireUser()` in place of `ADMIN_EMAIL` and `passwordFromDb`. Delete `PATCH` and the `bcryptjs` import. clang-auth has no self-service password change, so the page points at `clang-auth user reset <email>`. |
| 1.8 | **Delete Auth.js:** `src/auth.ts`, `src/auth.config.ts`, `src/app/api/auth/`, `src/models/AppSettings.ts`. |
| 1.9 | **Old-domain redirect** (D8) in `next.config.ts`: `redirects()` with `source: "/:path*"`, `has: [{ type: "host", value: "clang-photo-manager.vercel.app" }]`, `destination: "https://photos.clintonlangosch.com/:path*"`, `permanent: true`. Next preserves the query string. |

## Part 2: client side

| Step | Change |
|---|---|
| 2.1 | **`src/lib/auth/client.ts`** (new, browser only), ported from App Cooking: `refreshSession()` (`POST {authBase}/api/session/refresh`, `credentials: "include"`, with concurrent callers sharing one in-flight request, because bulk delete fires many requests at once), `authFetch(url, init)` (on a `401`, refresh and retry once; if the refresh fails, redirect to login, once), `redirectToLogin(returnTo)` and `logout()` (`POST {authBase}/logout` with `Accept: application/json` and `credentials: "include"`). After sign-out, `AuthProvider` sends you to the auth host's sign-in page, returning to `/`. No session hint is needed: there are no anonymous pages apart from share pages, which never call the auth service. |
| 2.2 | **`AuthProvider` + `useAuth()`** (`src/components/layout/AuthProvider.tsx`), mounted in `src/app/layout.tsx` with `authBaseUrl` passed as a prop (D5). On `/share/*` it does nothing (no `/api/me`, no refresh), so share viewers never call the auth service (it's rate-limited to 5 rps across all apps). It loads `/api/me` once per page load. While signed in, it refreshes about 60 s before `exp`, and on `visibilitychange` when the token has expired. |
| 2.3 | **`fetch` → `authFetch`** for every call to a protected API: `settings/page.tsx` (3), `(gallery)/photo/[id]/page.tsx` (3), `search/page.tsx`, `albums/page.tsx`, `albums/[id]/page.tsx` (3), `FilterSidebar.tsx` (2), `LibraryView.tsx` (bulk delete and the page loader), `AlbumSettingsModal.tsx`, `TagEditor.tsx` (3), `NewAlbumModal.tsx`, `BulkAddToAlbumModal.tsx` (4), `AlbumPicker.tsx` (2), `AlbumShareModal.tsx` (3) and `UploadDropzone.tsx` (check-duplicate, presign, create). The share pages' calls to `/api/share/*` stay plain `fetch`. The direct S3 `PUT` (`XMLHttpRequest`) needs no change: it uses a presigned URL, not the cookie. |
| 2.4 | **Upload batches longer than 15 minutes.** A large drop can outlive one token. `authFetch` covers each of the three API calls per file, and 2.2's timer refreshes in the background, so no extra code is needed. V1 tests it explicitly. |
| 2.5 | **`/login`** becomes a small server component that redirects to clang-auth with `origin + callbackUrl`. Only accept a `callbackUrl` that's a relative path (`/` followed by anything but `/` or `\`); anything else becomes `/`, so it can't be used as an open redirect. The page's CSS module is deleted. |
| 2.6 | **Settings page.** The Account card shows email, name and roles, and a "Manage your account" link to `{authBase}/`. Delete the change-password form, its state and its CSS. |
| 2.7 | **Logo → user menu in `TopBar.tsx`** (D7). Replace the logo `<Link href="/">` with a button in the same spot and with the same `.logo` styling, plus a small chevron. Its label is `user.name` from `useAuth()`, falling back to the email's local part. While `/api/me` is loading, it shows `clang`, so the header doesn't shift or flash empty. The button has `aria-haspopup="menu"` and `aria-expanded`. It opens a dropdown, anchored left under the logo, with: your email (muted), **Library** (a link to `/`, keeping the logo's old job), a divider, the caption "Signs you out of all clintonlangosch.com apps", and **Sign out**, which calls `logout()`. Escape, a click outside and choosing an item close it. On narrow screens, long names truncate with an ellipsis (the header was just made mobile-friendly in #25). Styles go in `TopBar.module.css` using the existing tokens, with a new `ChevronDownIcon` in `components/ui/icons.tsx` if one doesn't exist. |

## Part 3: local development and tests

| Step | Change |
|---|---|
| 3.1 | Run local clang-auth (`auth.localtest.me:4000`, see its README). Check what's on :4000 first with `lsof -nP -iTCP:4000 -sTCP:LISTEN`, because sibling projects use it too. Register the app: `clang-auth app create photos --name Photos --origin http://photos.localtest.me:3005`, then `clang-auth grant set dev@localtest.me photos --role admin`. Run these from inside the clang-auth repo, so the CLI uses the local `.env`. |
| 3.2 | `"dev": "next dev -p 3005"` and open **`http://photos.localtest.me:3005`**, not `localhost`: a `Domain=.localtest.me` cookie is never sent to `localhost`. Port 3005 avoids Lexicon (3002) and App Cooking (3004). |
| 3.3 | `next.config.ts`: `allowedDevOrigins: ["photos.localtest.me"]`, so the Next 16 dev server allows HMR from that host. |
| 3.4 | `.env.local.example`: remove `NEXTAUTH_URL`, `AUTH_SECRET`, `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH`. Add `AUTH_BASE_URL=http://auth.localtest.me:4000` and `AUTH_APP_SLUG=photos`, with a comment pointing here. **`.env.local` points at the Atlas cluster and the real S3 bucket**, so local uploads and deletes touch real data. Use a local `MONGODB_URI` and a scratch bucket or prefix for write tests. |
| 3.5 | **`scripts/test/auth.test.ts`** (D11), run with `tsx` (added as a dev dependency). It generates a throwaway ES256 keypair, injects it with `setJwksForTesting`, and signs tokens. It asserts that `verifyAccessToken` accepts valid claims and rejects a missing token, an expired token, the wrong `iss`, an HS256 or forged signature, an unknown `kid`, and a missing `sub`. It also covers `hasAccess` (a grant with any role, a grant for another app, no `apps`), the proxy's CSRF origin comparison, and the `callbackUrl` validator from 2.5 (`/a`, `//evil.test`, `/\evil.test`, `https://evil.test`). |
| 3.6 | **CI:** replace the `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` and `NEXTAUTH_URL` stubs with `AUTH_BASE_URL: https://auth.test` and `AUTH_APP_SLUG: photos`, and add a `npm run test:auth` step before the build. |

## Part 4: docs

- `CLAUDE.md`: replace the NextAuth stack line and the `src/auth.ts` row, and change the "Single user" convention to "all protected API routes start with `requireUser()` from `src/lib/auth/current-user.ts`". Update the `src/proxy.ts` row with the new public routes. Note local dev on `photos.localtest.me:3005`.
- `README.md`: new env var table, an Authentication section (clang-auth, `clang-auth grant set <email> photos`, local setup), the new origin in the S3 CORS example, and drop the bcrypt `$`-escaping gotcha. "Settings — change password at runtime" becomes "Settings — config status and account info", and note that sign-out is in the menu under the logo (your name).
- `docs/architecture.md`: rewrite the Auth section and mark `/api/me` in the API table.
- `.env.local.example`: as in 3.4.

## Merging to `main`

`main` deploys to production, so the merge is the cutover. Before merging:

1. **P1–P4 first**, especially P4: set `AUTH_BASE_URL` and `AUTH_APP_SLUG` in Vercel for **Production and Preview**. Without them the build still succeeds, but every request to a protected page or API fails at runtime with "AUTH_BASE_URL and AUTH_APP_SLUG must be set".
2. **The PR's preview build** runs `npm ci` and `npm run build`. It doesn't need any auth env vars to succeed (checked locally with an empty environment). GitHub CI runs lint, `npm run test:auth` and the build with stub values.
3. **What the preview can show:** only the shared album pages. Every other page redirects to clang-auth, which refuses the `*.vercel.app` origin (D10). That's expected, not a failed preview. Test sign-in locally before merging, and on production after.
4. Keep the old env vars (`AUTH_SECRET`, `NEXTAUTH_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`) until cleanup, so Instant Rollback works.

## Rollout

1. **P1–P4.** The new domain serves the current app and uploads work there; nothing changes for you yet.
2. **Merge the PR to `main`.** That deploy is the cutover: the new code, and the `308` from `clang-photo-manager.vercel.app`.
3. **Verify (V1)** on `https://photos.clintonlangosch.com`.
4. **Rollback** if needed: Vercel → Deployments → the previous production deployment → Instant Rollback. The old code, old env vars and the password hash are all still there until cleanup. You can sign in on `clang-photo-manager.vercel.app` as before.
5. **Cleanup** after a couple of weeks (C1–C4).

## Verification (V1)

- [ ] Signed out, `/` redirects to `https://auth.clintonlangosch.com/login?redirect_uri=https://photos.clintonlangosch.com/`. If you're already signed in to another `*.clintonlangosch.com` app, it bounces straight back without showing the form.
- [ ] Signed out, `curl -s -o /dev/null -w '%{http_code}' https://photos.clintonlangosch.com/api/photos` prints `401`, not `302`.
- [ ] Signed in, the library, timeline, filters, search, a photo's EXIF panel and map, and albums all load.
- [ ] Upload a JPEG and a RAW file: progress shows, the duplicate check works, and thumbnails and AI tags appear.
- [ ] Edit tags, add photos to an album, bulk-delete a test photo, and set an album cover.
- [ ] Create a share link: it starts with `https://photos.clintonlangosch.com/share/`. Open it in a private window, where it loads without signing in, and opening a photo in it works.
- [ ] An **existing** share link on `https://clang-photo-manager.vercel.app/share/<token>` → `308` to the new domain, then loads signed out.
- [ ] `curl -sI 'https://clang-photo-manager.vercel.app/albums?x=1'` → `308` with `location: https://photos.clintonlangosch.com/albums?x=1`.
- [ ] Wait more than 15 minutes (or delete `ca_access` in devtools), then edit a tag: `authFetch` refreshes silently.
- [ ] Start an upload batch, delete `ca_access` in devtools mid-batch, and check that the remaining files finish.
- [ ] A clang-auth user without a `photos` grant gets `403` on `/` (not a redirect loop), and `403` JSON from `/api/photos`.
- [ ] A `DELETE /api/photos/<id>` with `Origin: https://lexicon.clintonlangosch.com` returns `403`.
- [ ] Signed in, the TopBar logo shows your name. Clicking it opens the dropdown; Escape and a click outside close it; **Library** goes to `/`; it works at phone width.
- [ ] **Sign out** in that dropdown signs you out here and in other `*.clintonlangosch.com` apps.
- [ ] `/api/auth/session` returns `404`, and Settings has no password form.
- [ ] Devtools shows `ca_access` with domain `.clintonlangosch.com`, `HttpOnly`, `Secure`.
- [ ] `npm run test:auth`, `npm run lint`, `npx tsc --noEmit` and `npm run build` pass, and the build output lists `ƒ Proxy (Middleware)`.

## Cleanup (after a couple of weeks)

| Step | Change |
|---|---|
| C1 | Drop the `appsettings` collection (`db.appsettings.drop()`), so the old password hash can't be attacked ([migrating-apps §4.4](../../service-clang-auth-claude/docs/migrating-apps.md#4-apps-that-already-have-users)). Check the collection name in Atlas first. After this, rollback means a forward fix. |
| C2 | Delete `AUTH_SECRET`, `NEXTAUTH_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH` from Vercel (all environments). |
| C3 | Optional: narrow the S3 bucket's CORS `AllowedOrigins` from `*` to `https://photos.clintonlangosch.com` and `http://photos.localtest.me:3005`. |
| C4 | Keep `clang-photo-manager.vercel.app` redirecting. It's the Vercel project's own alias, so it can't lapse while the project exists, and old share links depend on it. |

## Risks

| Risk | Mitigation |
|---|---|
| S3 CORS is missed and uploads break on the new domain. | P2 happens before cutover, and P1's check on the new domain exercises it while the old code is still live. |
| A shared album link sent before the move stops working. | D8's `308` keeps path and token. V1 tests an old link explicitly. |
| The token expires during a long upload batch or while a tab sits idle. | `authFetch` retries after a refresh, and `AuthProvider` refreshes before expiry and on tab focus. V1 tests both. |
| Granting `photos` to someone else exposes the whole library. | D3: grant it only to yourself. `clang-auth user list --app photos` shows who has it. |
| A share page starts calling the auth service. | `AuthProvider` doesn't mount on `/share/*` (2.2), and `/api/share/*` stays public in the proxy (1.5). V1 checks share pages in a private window. |
| The proxy imports Mongoose and breaks on the edge runtime. | 1.2 keeps the token helper DB-free, and there's no DB lookup in the auth path at all (1.3). |
| Local testing touches production data. | 3.4: point `.env.local` at a local Mongo and a scratch bucket before testing writes. |

## Commit sequence on this branch

1. This plan.
2. The switch to clang-auth in one commit: dependencies, token helpers, `requireUser()` call sites, proxy, `/api/me`, settings, the Auth.js removal, `AuthProvider`, `authFetch`, `/login`, the logo menu, the old-domain redirect, local dev settings, the test script and CI (Parts 1–3). Splitting it would leave a broken app, as kb found.
3. Docs (Part 4) and this plan's status.
