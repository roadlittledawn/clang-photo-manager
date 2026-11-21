'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { ChevronDownIcon, SearchIcon } from '@/components/ui/icons'
import { useAuth } from './AuthProvider'
import styles from './TopBar.module.css'

/**
 * The logo doubles as the account menu: it shows the signed-in user's name,
 * and its dropdown holds Library (the logo's old link) and Sign out.
 */
function AccountMenu() {
  const { status, user, signOut } = useAuth()
  const [open, setOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  // Until /api/me answers, show the old logo text so the header doesn't jump.
  const label = status === 'authenticated' && user ? user.name : 'clang'

  async function handleSignOut() {
    setSigningOut(true)
    await signOut()
  }

  return (
    <div className={styles.account} ref={rootRef}>
      <button
        type="button"
        className={styles.logo}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title={user?.email}
      >
        <span className={styles.logoText}>{label}</span>
        <ChevronDownIcon size={12} />
      </button>

      {open && (
        <div className={styles.menu} role="menu">
          {user && <div className={styles.menuEmail}>{user.email}</div>}
          <Link href="/" role="menuitem" className={styles.menuItem} onClick={() => setOpen(false)}>
            Library
          </Link>
          <div className={styles.menuDivider} role="separator" />
          <p className={styles.menuCaption}>Signs you out of all clintonlangosch.com apps</p>
          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      )}
    </div>
  )
}

export default function TopBar() {
  const router = useRouter()
  const [query, setQuery] = useState('')

  function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    const q = query.trim()
    if (q) router.push(`/search?q=${encodeURIComponent(q)}`)
  }

  return (
    <header className={styles.topbar}>
      <AccountMenu />

      <form className={styles.search} onSubmit={handleSearch} role="search">
        <span className={styles.searchIcon}><SearchIcon size={14} /></span>
        <input
          className={styles.searchInput}
          type="search"
          placeholder="Search photos…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search photos"
        />
      </form>

      <nav className={styles.nav}>
        <Link href="/albums" className={styles.navLink}>Albums</Link>
        <Link href="/search" className={styles.navLink}>Search</Link>
        <Link href="/settings" className={styles.navLink}>Settings</Link>
      </nav>

      <div className={styles.actions}>
        <Link href="/upload" className={styles.uploadBtn}>Upload</Link>
      </div>
    </header>
  )
}
