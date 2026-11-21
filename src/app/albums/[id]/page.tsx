'use client'

import { use, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AlbumShareModal from '@/components/albums/AlbumShareModal'
import AlbumSettingsModal from '@/components/albums/AlbumSettingsModal'
import styles from './page.module.css'
import { authFetch } from '@/lib/auth/client'

interface Photo {
  _id: string
  filename: string
  thumbnailUrl: string | null
  takenAt: string | null
  tags: { name: string }[]
}

interface Album {
  _id: string
  name: string
  photoCount: number
  shareMetadata: boolean
}

export default function AlbumDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()

  const [album, setAlbum] = useState<Album | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [loading, setLoading] = useState(true)
  const [hasMore, setHasMore] = useState(false)
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  const [confirmDelete, setConfirmDelete] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)
  const [settingsModalOpen, setSettingsModalOpen] = useState(false)

  async function load(offset = 0, append = false) {
    if (offset === 0) setLoading(true)
    else setLoadingMore(true)
    try {
      const res = await authFetch(`/api/albums/${id}?offset=${offset}&limit=50`)
      if (!res.ok) { router.push('/albums'); return }
      const data = await res.json()
      setAlbum(data.album)
      setPhotos((prev) => append ? [...prev, ...data.photos] : data.photos)
      setHasMore(data.hasMore)
      setNextOffset(data.nextOffset)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(0) }, [id])

  const sentinelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!sentinelRef.current || !hasMore) return
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && nextOffset !== null && !loadingMore) {
        load(nextOffset, true)
      }
    }, { rootMargin: '300px' })
    obs.observe(sentinelRef.current)
    return () => obs.disconnect()
  }, [hasMore, nextOffset, loadingMore])

  async function removePhoto(photoId: string) {
    setPhotos((prev) => prev.filter((p) => p._id !== photoId))
    setAlbum((a) => a ? { ...a, photoCount: a.photoCount - 1 } : a)
    await authFetch(`/api/albums/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ removePhotoId: photoId }),
    })
  }

  async function handleDelete() {
    const res = await authFetch(`/api/albums/${id}`, { method: 'DELETE' })
    if (res.ok) router.push('/albums')
  }

  function handleSettingsSave(updated: { name: string; shareMetadata: boolean }) {
    setAlbum((a) => a ? { ...a, ...updated } : a)
    setSettingsModalOpen(false)
  }

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingMsg}>Loading…</div>
      </div>
    )
  }

  if (!album) return null

  return (
    <div className={styles.page}>
      {/* Header */}
      <div className={styles.header}>
        <Link href="/albums" className={styles.back}>← Albums</Link>

        <div className={styles.titleRow}>
          <h1 className={styles.title}>{album.name}</h1>
          <span className={styles.count}>
            {album.photoCount} photo{album.photoCount !== 1 ? 's' : ''}
          </span>
        </div>

        <div className={styles.actions}>
          <button className={styles.actionBtn} onClick={() => setSettingsModalOpen(true)}>Settings</button>
          <button className={styles.actionBtn} onClick={() => setShareModalOpen(true)}>Share</button>
          {confirmDelete ? (
            <>
              <span className={styles.confirmMsg}>Delete album?</span>
              <button className={`${styles.actionBtn} ${styles.danger}`} onClick={handleDelete}>Yes, delete</button>
              <button className={styles.actionBtn} onClick={() => setConfirmDelete(false)}>Cancel</button>
            </>
          ) : (
            <button className={`${styles.actionBtn} ${styles.danger}`} onClick={() => setConfirmDelete(true)}>
              Delete album
            </button>
          )}
        </div>
      </div>

      {/* Photo grid */}
      {photos.length === 0 ? (
        <div className={styles.empty}>
          This album has no photos. Add some from the{' '}
          <Link href="/" className={styles.emptyLink}>library</Link>.
        </div>
      ) : (
        <div className={styles.grid}>
          {photos.map((photo) => (
            <div key={photo._id} className={styles.card}>
              <Link href={`/photo/${photo._id}`} className={styles.imgLink}>
                {photo.thumbnailUrl ? (
                  <img
                    src={photo.thumbnailUrl}
                    alt={photo.filename}
                    loading="lazy"
                    className={styles.thumb}
                  />
                ) : (
                  <div className={styles.noThumb}>▣</div>
                )}
              </Link>
              <button
                className={styles.removeBtn}
                onClick={() => removePhoto(photo._id)}
                title="Remove from album"
                aria-label="Remove from album"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
      )}

      {hasMore && <div ref={sentinelRef} className={styles.sentinel} />}
      {loadingMore && <div className={styles.loadingMore}>Loading…</div>}

      {shareModalOpen && (
        <AlbumShareModal
          albumId={id}
          albumName={album.name}
          onClose={() => setShareModalOpen(false)}
        />
      )}

      {settingsModalOpen && (
        <AlbumSettingsModal
          albumId={id}
          initialName={album.name}
          initialShareMetadata={album.shareMetadata}
          onSave={handleSettingsSave}
          onClose={() => setSettingsModalOpen(false)}
        />
      )}
    </div>
  )
}
