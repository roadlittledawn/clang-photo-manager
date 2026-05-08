'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './BulkAddToAlbumModal.module.css'

interface AlbumOption {
  _id: string
  name: string
  photoCount: number
}

interface Props {
  photoIds: string[]
  onClose: () => void
  onDone: () => void
}

export default function BulkAddToAlbumModal({ photoIds, onClose, onDone }: Props) {
  const [albums, setAlbums] = useState<AlbumOption[]>([])
  const [loadingAlbums, setLoadingAlbums] = useState(true)
  const [query, setQuery] = useState('')
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    searchRef.current?.focus()
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  useEffect(() => {
    fetch('/api/albums')
      .then((r) => r.json())
      .then((d) => setAlbums(d.albums ?? []))
      .finally(() => setLoadingAlbums(false))
  }, [])

  const filtered = albums.filter((a) =>
    a.name.toLowerCase().includes(query.toLowerCase())
  )

  async function handleConfirm() {
    if (!selectedAlbumId) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`/api/albums/${selectedAlbumId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addPhotoIds: photoIds }),
      })
      if (!res.ok) throw new Error('Failed to add photos')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setSaving(false)
    }
  }

  return (
    <div className={styles.overlay} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={styles.modal}>
        <h2 className={styles.title}>
          Add {photoIds.length} photo{photoIds.length !== 1 ? 's' : ''} to album
        </h2>

        <input
          ref={searchRef}
          className={styles.search}
          placeholder="Search albums…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className={styles.list}>
          {loadingAlbums ? (
            <div className={styles.empty}>Loading…</div>
          ) : filtered.length === 0 ? (
            <div className={styles.empty}>{query ? 'No albums match' : 'No albums yet'}</div>
          ) : (
            filtered.map((album) => (
              <button
                key={album._id}
                className={`${styles.item} ${selectedAlbumId === album._id ? styles.itemSelected : ''}`}
                onClick={() => setSelectedAlbumId(album._id)}
              >
                <span className={styles.albumName}>{album.name}</span>
                <span className={styles.albumCount}>{album.photoCount} photo{album.photoCount !== 1 ? 's' : ''}</span>
              </button>
            ))
          )}
        </div>

        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={onClose}>Cancel</button>
          <button
            type="button"
            className={styles.confirm}
            disabled={!selectedAlbumId || saving}
            onClick={handleConfirm}
          >
            {saving ? 'Adding…' : 'Add to Album'}
          </button>
        </div>
      </div>
    </div>
  )
}
