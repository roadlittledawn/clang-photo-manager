'use client'

import { use, useEffect, useRef, useState } from 'react'
import styles from './page.module.css'

interface Photo {
  _id: string
  filename: string
  takenAt: string | null
  thumbnailUrl: string | null
  lgUrl: string | null
  originalUrl: string | null
  gpsLat: number | null
  gpsLng: number | null
}

interface Album {
  _id: string
  name: string
  photoCount: number
}

export default function SharePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params)

  const [album, setAlbum] = useState<Album | null>(null)
  const [photos, setPhotos] = useState<Photo[]>([])
  const [loading, setLoading] = useState(true)
  const [expired, setExpired] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  // Lightbox
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null)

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

  // Lightbox keyboard nav
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (lightboxIdx === null) return
      if (e.key === 'ArrowLeft')  setLightboxIdx((i) => Math.max(0, (i ?? 0) - 1))
      if (e.key === 'ArrowRight') setLightboxIdx((i) => Math.min(photos.length - 1, (i ?? 0) + 1))
      if (e.key === 'Escape')     setLightboxIdx(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightboxIdx, photos.length])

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

  const lightboxPhoto = lightboxIdx !== null ? photos[lightboxIdx] : null

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.title}>{album.name}</h1>
        <span className={styles.count}>{album.photoCount} photo{album.photoCount !== 1 ? 's' : ''}</span>
      </div>

      <div className={styles.grid}>
        {photos.map((photo, idx) => (
          <button
            key={photo._id}
            className={styles.card}
            onClick={() => setLightboxIdx(idx)}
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

      {/* Lightbox */}
      {lightboxPhoto && (
        <div
          className={styles.lightbox}
          onClick={(e) => { if (e.target === e.currentTarget) setLightboxIdx(null) }}
        >
          <img
            src={lightboxPhoto.lgUrl ?? lightboxPhoto.thumbnailUrl ?? ''}
            alt={lightboxPhoto.filename}
            className={styles.lightboxImg}
          />

          <button
            className={`${styles.lbNav} ${styles.lbPrev}`}
            onClick={() => setLightboxIdx((i) => Math.max(0, (i ?? 0) - 1))}
            disabled={lightboxIdx === 0}
            aria-label="Previous"
          >‹</button>
          <button
            className={`${styles.lbNav} ${styles.lbNext}`}
            onClick={() => setLightboxIdx((i) => Math.min(photos.length - 1, (i ?? 0) + 1))}
            disabled={lightboxIdx === photos.length - 1}
            aria-label="Next"
          >›</button>
          <button
            className={styles.lbClose}
            onClick={() => setLightboxIdx(null)}
            aria-label="Close"
          >✕</button>

          <div className={styles.lbFooter}>
            <div className={styles.lbMeta}>
              <span className={styles.lbFilename}>{lightboxPhoto.filename}</span>
              <div className={styles.lbSub}>
                {lightboxPhoto.takenAt && (
                  <span>{new Date(lightboxPhoto.takenAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                )}
                {lightboxPhoto.gpsLat !== null && lightboxPhoto.gpsLng !== null && (
                  <a
                    className={styles.lbGps}
                    href={`https://maps.google.com/?q=${lightboxPhoto.gpsLat},${lightboxPhoto.gpsLng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {lightboxPhoto.gpsLat.toFixed(4)}, {lightboxPhoto.gpsLng.toFixed(4)} ↗
                  </a>
                )}
              </div>
            </div>
            <div className={styles.lbActions}>
              {lightboxPhoto.originalUrl && (
                <a
                  className={styles.lbOriginalBtn}
                  href={lightboxPhoto.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                >
                  Open original
                </a>
              )}
              <span className={styles.lbCounter}>{(lightboxIdx ?? 0) + 1} / {photos.length}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
