'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './AlbumPicker.module.css'
import { authFetch } from '@/lib/auth/client'

interface AlbumOption {
  _id: string
  name: string
  photoCount: number
}

interface Props {
  photoId: string
  currentAlbumIds?: string[]
  onClose: () => void
}

export default function AlbumPicker({ photoId, currentAlbumIds = [], onClose }: Props) {
  const [albums, setAlbums] = useState<AlbumOption[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [added, setAdded] = useState<Set<string>>(new Set(currentAlbumIds))
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    authFetch('/api/albums')
      .then((r) => r.json())
      .then((d) => setAlbums(d.albums ?? []))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    window.addEventListener('keydown', handleKey)
    window.addEventListener('mousedown', handleClick)
    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('mousedown', handleClick)
    }
  }, [onClose])

  async function toggle(albumId: string) {
    if (busy) return
    setBusy(albumId)
    const isAdded = added.has(albumId)
    const body = isAdded
      ? { removePhotoId: photoId }
      : { addPhotoId: photoId }

    const res = await authFetch(`/api/albums/${albumId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) {
      setAdded((prev) => {
        const next = new Set(prev)
        if (isAdded) next.delete(albumId)
        else next.add(albumId)
        return next
      })
    }
    setBusy(null)
  }

  return (
    <div className={styles.panel} ref={ref}>
      <div className={styles.header}>Add to album</div>
      {loading ? (
        <div className={styles.empty}>Loading…</div>
      ) : albums.length === 0 ? (
        <div className={styles.empty}>No albums yet</div>
      ) : (
        <ul className={styles.list}>
          {albums.map((album) => {
            const isIn = added.has(album._id)
            return (
              <li key={album._id}>
                <button
                  className={`${styles.item} ${isIn ? styles.itemActive : ''}`}
                  onClick={() => toggle(album._id)}
                  disabled={busy === album._id}
                >
                  <span className={styles.check}>{isIn ? '✓' : ''}</span>
                  <span className={styles.albumName}>{album.name}</span>
                  <span className={styles.count}>{album.photoCount}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
