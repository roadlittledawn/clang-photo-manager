'use client'

import { use, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import AlbumShareModal from '@/components/albums/AlbumShareModal'
import styles from './page.module.css'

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

  // Rename state
  const [renaming, setRenaming] = useState(false)
  const [renameName, setRenameName] = useState('')
  const renameRef = useRef<HTMLInputElement>(null)

  // Confirm delete
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [shareModalOpen, setShareModalOpen] = useState(false)

  async function load(offset = 0, append = false) {
    if (offset === 0) setLoading(true)
    else setLoadingMore(true)
    try {
      const res = await fetch(`/api/albums/${id}?offset=${offset}&limit=50`)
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
    await fetch(`/api/albums/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ removePhotoId: photoId }),
    })
  }

  async function handleRename(e: React.FormEvent) {
    e.preventDefault()
    if (!renameName.trim()) return
    const res = await fetch(`/api/albums/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: renameName.trim() }),
    })
    if (res.ok) {
      const data = await res.json()
      setAlbum((a) => a ? { ...a, name: data.album.name } : a)
      setRenaming(false)
    }
  }

  async function handleDelete() {
    const res = await fetch(`/api/albums/${id}`, { method: 'DELETE' })
    if (res.ok) router.push('/albums')
  }

  function startRename() {
    setRenameName(album?.name ?? '')
    setRenaming(true)
    setTimeout(() => renameRef.current?.focus(), 0)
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
          {renaming ? (
            <form onSubmit={handleRename} className={styles.renameForm}>
              <input
                ref={renameRef}
                className={styles.renameInput}
                value={renameName}
                onChange={(e) => setRenameName(e.target.value)}
                onBlur={() => setRenaming(false)}
                onKeyDown={(e) => { if (e.key === 'Escape') setRenaming(false) }}
                maxLength={100}
              />
            </form>
          ) : (
            <h1 className={styles.title} onDoubleClick={startRename}>
              {album.name}
            </h1>
          )}
          <span className={styles.count}>
            {album.photoCount} photo{album.photoCount !== 1 ? 's' : ''}
          </span>
        </div>

        <div className={styles.actions}>
          <button className={styles.actionBtn} onClick={startRename}>Rename</button>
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
    </div>
  )
}
