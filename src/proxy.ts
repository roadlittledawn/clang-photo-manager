import { NextRequest, NextResponse } from 'next/server'
import { ACCESS_COOKIE, isSameOrigin, loginUrl, resolveToken } from './lib/auth/clang-auth'

/**
 * Next.js 16 Proxy: auth gate for pages, and a CSRF check for API writes.
 *
 * Sessions come from clang-auth (the `ca_access` cookie, see
 * docs/clang-auth-migration.md).
 *
 * - Public: shared albums (/share/*, /api/share/*) and /login, which only
 *   redirects to the auth service.
 * - Page, signed out → redirect to the auth service's sign-in page, which
 *   returns here afterwards (silently, if a session already exists).
 * - Page, signed in without a `photos` grant → 403. Never a redirect: it
 *   would loop.
 * - API routes pass through: handlers answer 401/403 themselves
 *   (requireUser), which authFetch() relies on.
 * - State-changing API requests must come from this app's own origin. The
 *   cookie is shared across *.clintonlangosch.com and SameSite=Lax treats
 *   sibling subdomains as same-site, so this blocks forged cross-app requests.
 */

const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE']

function isPublicPage(pathname: string): boolean {
  return pathname === '/login' || pathname.startsWith('/share/')
}

/**
 * This app's public origin as the browser sees it. From the Host header (or
 * Vercel's x-forwarded-host) rather than nextUrl, which can report the dev
 * server's bind address instead of photos.localtest.me.
 */
function requestOrigin(request: NextRequest): string {
  const host =
    request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? request.nextUrl.host
  const proto =
    request.headers.get('x-forwarded-proto') ?? request.nextUrl.protocol.replace(/:$/, '')
  return `${proto}://${host}`
}

export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl

  if (pathname.startsWith('/api/')) {
    if (
      WRITE_METHODS.includes(request.method) &&
      !isSameOrigin(request.headers.get('origin'), request.headers.get('referer'), requestOrigin(request))
    ) {
      return NextResponse.json({ error: 'Cross-origin request refused' }, { status: 403 })
    }
    return NextResponse.next()
  }

  if (isPublicPage(pathname)) return NextResponse.next()

  const auth = await resolveToken(request.cookies.get(ACCESS_COOKIE)?.value)
  if (auth.status === 'anonymous') {
    return NextResponse.redirect(loginUrl(`${requestOrigin(request)}${pathname}${search}`))
  }
  if (auth.status === 'forbidden') {
    return new NextResponse("You don't have access to Photos.", {
      status: 403,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }
  return NextResponse.next()
}

export const config = {
  // Everything except static files and Next.js internals
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
}
