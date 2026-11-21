'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import AlbumCard, { AlbumSummary } from '@/components/albums/AlbumCard'
import NewAlbumModal from '@/components/albums/NewAlbumModal'
import styles from './page.module.css'
import { authFetch } from '@/lib/auth/client'

export default function AlbumsPage() {
  const [albums, setAlbums] = useState<AlbumSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    authFetch('/api/albums')
      .then((r) => r.json())
      .then((d) => setAlbums(d.albums ?? []))
      .finally(() => setLoading(false))
  }, [])

  function handleCreated(album: { _id: string; name: string }) {
    setAlbums((prev) => [
      { _id: album._id, name: album.name, slug: '', photoCount: 0, coverUrl: null },
      ...prev,
    ])
    setShowModal(false)
  }

  const visible = query.trim()
    ? albums.filter((a) => a.name.toLowerCase().includes(query.toLowerCase()))
    : albums

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleRow}>
          <Link href="/" className={styles.backLink}>← Library</Link>
          <h1 className={styles.title}>Albums</h1>
        </div>
        <button className={styles.newBtn} onClick={() => setShowModal(true)}>
          + New album
        </button>
      </div>

      {albums.length > 0 && (
        <input
          className={styles.search}
          placeholder="Search albums…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}

      {loading ? (
        <div className={styles.empty}>Loading…</div>
      ) : albums.length === 0 ? (
        <div className={styles.empty}>
          No albums yet.{' '}
          <button className={styles.emptyLink} onClick={() => setShowModal(true)}>
            Create one
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className={styles.empty}>No albums match &ldquo;{query}&rdquo;</div>
      ) : (
        <div className={styles.grid}>
          {visible.map((album) => (
            <AlbumCard key={album._id} album={album} />
          ))}
        </div>
      )}

      {showModal && (
        <NewAlbumModal
          onCreated={handleCreated}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  )
}
