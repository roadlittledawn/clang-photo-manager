'use client'

/**
 * AuthProvider / useAuth
 *
 * One source of truth for "who is signed in" in the browser, backed by
 * GET /api/me. Also keeps the 15-minute clang-auth token fresh while a tab is
 * open, so long upload batches and idle tabs don't hit an expired token.
 *
 * Shared-album pages (/share/*) are public: nothing here calls /api/me or the
 * auth service there. The auth service is rate-limited across all apps.
 */

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { logout as endSession, redirectToLogin, refreshSession, setAuthBaseUrl } from '@/lib/auth/client'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous' | 'forbidden'

export interface AuthUser {
  sub: string
  email: string
  name: string
  roles: string[]
  exp: number
}

interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

/** Refresh this long before the token expires. */
const REFRESH_LEAD_MS = 60_000

function isPublicPath(pathname: string): boolean {
  return pathname.startsWith('/share/')
}

type MeResult = { status: 200; user: AuthUser } | { status: 401 | 403 }

async function fetchMe(): Promise<MeResult> {
  try {
    const res = await fetch('/api/me', { cache: 'no-store' })
    if (res.ok) return { status: 200, user: (await res.json()) as AuthUser }
    return { status: res.status === 403 ? 403 : 401 }
  } catch {
    return { status: 401 }
  }
}

interface AuthProviderProps {
  authBaseUrl: string
  children: React.ReactNode
}

export function AuthProvider({ authBaseUrl, children }: AuthProviderProps) {
  // Set synchronously so children's effects (authFetch calls) see it.
  setAuthBaseUrl(authBaseUrl)

  const pathname = usePathname()
  const isPublic = isPublicPath(pathname)
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // The refresh timer calls the latest applyMe() through this ref.
  const applyRef = useRef<(me: MeResult) => Promise<void>>(async () => {})

  /**
   * Act on a /api/me result: on 401, try one refresh, then update state and
   * schedule the next proactive refresh. Passing { status: 401 } forces a
   * refresh.
   */
  const applyMe = useCallback(async (initial: MeResult) => {
    let me = initial
    if (me.status === 401 && (await refreshSession())) me = await fetchMe()

    if (timer.current) clearTimeout(timer.current)
    if (me.status === 200) {
      const signedIn = me.user
      setUser(signedIn)
      setStatus('authenticated')
      const delay = Math.max(signedIn.exp * 1000 - Date.now() - REFRESH_LEAD_MS, 5_000)
      timer.current = setTimeout(() => void applyRef.current({ status: 401 }), delay)
    } else {
      setUser(null)
      setStatus(me.status === 403 ? 'forbidden' : 'anonymous')
    }
  }, [])

  useEffect(() => {
    applyRef.current = applyMe
    if (isPublic) return
    void fetchMe().then(applyMe)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [applyMe, isPublic])

  // Timers are throttled in background tabs: re-check when the tab returns.
  useEffect(() => {
    if (isPublic) return
    function onVisible() {
      if (document.visibilityState === 'visible') void fetchMe().then(applyMe)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [applyMe, isPublic])

  const signOut = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    await endSession()
    setUser(null)
    setStatus('anonymous')
    // Every page but shared albums needs a session: go to the sign-in page,
    // which returns to the library afterwards.
    redirectToLogin(`${window.location.origin}/`)
  }, [])

  return (
    <AuthContext.Provider value={{ status, user, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
