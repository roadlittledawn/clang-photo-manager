'use client'

import { useEffect, useState } from 'react'
import AlbumCard, { AlbumSummary } from '@/components/albums/AlbumCard'
import NewAlbumModal from '@/components/albums/NewAlbumModal'
import styles from './page.module.css'

export default function AlbumsPage() {
  const [albums, setAlbums] = useState<AlbumSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)

  useEffect(() => {
    fetch('/api/albums')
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

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>Albums</h1>
        <button className={styles.newBtn} onClick={() => setShowModal(true)}>
          + New album
        </button>
      </div>

      {loading ? (
        <div className={styles.empty}>Loading…</div>
      ) : albums.length === 0 ? (
        <div className={styles.empty}>
          No albums yet.{' '}
          <button className={styles.emptyLink} onClick={() => setShowModal(true)}>
            Create one
          </button>
        </div>
      ) : (
        <div className={styles.grid}>
          {albums.map((album) => (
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
