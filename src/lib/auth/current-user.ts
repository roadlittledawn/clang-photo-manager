import { cache } from 'react'
import { cookies, headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { ACCESS_COOKIE, displayName, loginUrl, resolveToken, type AuthState } from './clang-auth'

/**
 * Server-side auth for route handlers and server components. The only
 * supported way to ask "who is signed in?" in this app.
 *
 * The app is single-user and no model has an owner, so there's no user table:
 * the verified token is the user. Access means a `photos` grant (any role).
 */

export interface CurrentUser {
  sub: string
  email: string
  /** The token's name, else the email's local part. */
  name: string
  roles: string[]
  /** Access-token expiry, seconds since the epoch. */
  exp: number
}

/** `cache()` dedupes within one request. */
export const getAuthState = cache(async (): Promise<AuthState> => {
  const cookieStore = await cookies()
  return resolveToken(cookieStore.get(ACCESS_COOKIE)?.value)
})

/** The signed-in user with access to this app, or null. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const state = await getAuthState()
  if (state.status !== 'ok') return null
  const { sub, email, roles, exp } = state.identity
  return { sub, email, name: displayName(state.identity), roles, exp }
})

type Guard = { user: CurrentUser; response?: never } | { user?: never; response: NextResponse }

/** For route handlers: the user, or the 401/403 response to return. */
export async function requireUser(): Promise<Guard> {
  const state = await getAuthState()
  if (state.status === 'anonymous') {
    return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }
  if (state.status === 'forbidden') {
    return { response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user: (await getCurrentUser())! }
}

/**
 * Sign-in URL that returns to `path` on this app. For server components,
 * which don't see the request URL; src/proxy.ts builds its own.
 */
export async function loginUrlFor(path: string): Promise<string> {
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host')
  const proto = h.get('x-forwarded-proto') ?? 'https'
  return loginUrl(`${proto}://${host}${path}`)
}
