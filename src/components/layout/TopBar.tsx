'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { SearchIcon } from '@/components/ui/icons'
import styles from './TopBar.module.css'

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
      <Link href="/" className={styles.logo}>clang</Link>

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
