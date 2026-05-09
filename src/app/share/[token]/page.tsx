'use client'

import { use, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import styles from './page.module.css'

interface Photo {
  _id: string
  filename: string
  thumbnailUrl: string | null
}

interface Album {
  _id: string
  name: string
  photoCount: number
}

export default function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)
  const router = useRouter()

  const [album, setAlbum] = useState<Album | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [loading, setLoading] = useState(true)
  const [expired, setExpired] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  async function load(offset = 0, append = false) {
    if (offset === 0) setLoading(true)
    else setLoadingMore(true)
    try {
      const res = await fetch(`/api/share/${token}?offset=${offset}&limit=50`)
      if (res.status === 410 || res.status === 404) { setExpired(true); return }
      if (!res.ok) { setExpired(true); return }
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
  useEffect(() => { load(0) }, [token])

  const sentinelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!sentinelRef.current || !hasMore) return
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && nextOffset !== null && !loadingMore) {
        load(nextOffset, true)
      }
    }, { rootMargin: '400px' })
    obs.observe(sentinelRef.current)
    return () => obs.disconnect()
  }, [hasMore, nextOffset, loadingMore])

  if (loading) {
    return (
      <div className={styles.page}>
        <div className={styles.loadingMsg}>Loading…</div>
      </div>
    )
  }

  if (expired || !album) {
    return (
      <div className={styles.page}>
        <div className={styles.expiredMsg}>
          <div className={styles.expiredIcon}>🔗</div>
          <p>This share link has expired or is invalid.</p>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>{album.name}</h1>
        <span className={styles.count}>{album.photoCount} photo{album.photoCount !== 1 ? 's' : ''}</span>
      </div>

      <div className={styles.grid}>
        {photos.map((photo) => (
          <button
            key={photo._id}
            className={styles.card}
            onClick={() => router.push(`/share/${token}/${photo._id}`)}
          >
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
          </button>
        ))}
      </div>

      {hasMore && <div ref={sentinelRef} className={styles.sentinel} />}
      {loadingMore && <div className={styles.loadingMore}>Loading more…</div>}
    </div>
  )
}
