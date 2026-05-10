'use client'

import React, { use, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import ExifPanel from '@/components/viewer/ExifPanel'
import { BackArrowIcon, ExternalLinkIcon, InfoIcon, ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/icons'
import styles from './page.module.css'

interface PhotoDetail {
  _id: string
  filename: string
  sizeBytes: number
  takenAt: string | null
  exif: Record<string, unknown> | null
  gpsLat: number | null
  gpsLng: number | null
  lgUrl: string | null
  mdUrl: string | null
  originalUrl: string | null
  rotation?: number
}

interface PhotoData {
  photo: PhotoDetail
  prevId: string | null
  nextId: string | null
  shareMetadata: boolean
}

export default function SharePhotoPage({ params }: { params: Promise<{ token: string; photoId: string }> }) {
  const { token, photoId } = use(params)
  const router = useRouter()

  const [data, setData] = useState<PhotoData | null>(null)
  const [loading, setLoading] = useState(true)
  const imageAreaRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState<{ w: number; h: number } | null>(null)
  const [panelOpen, setPanelOpen] = useState(() => {
    if (typeof window === 'undefined') return true
    const stored = localStorage.getItem('exifPanelOpen')
    return stored === null ? true : stored === 'true'
  })

  async function loadPhoto(pId: string) {
    setLoading(true)
    try {
      const res = await fetch(`/api/share/${token}/photos/${pId}`)
      if (!res.ok) { router.replace(`/share/${token}`); return }
      setData(await res.json())
    } catch {
      router.replace(`/share/${token}`)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const el = imageAreaRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      setContainerSize({ w: entry.contentRect.width, h: entry.contentRect.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadPhoto(photoId) }, [photoId])

  useEffect(() => { localStorage.setItem('exifPanelOpen', String(panelOpen)) }, [panelOpen])

  const goTo = useCallback((targetId: string | null) => {
    if (targetId) router.push(`/share/${token}/${targetId}`)
  }, [router, token])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowLeft')  goTo(data?.prevId ?? null)
      if (e.key === 'ArrowRight') goTo(data?.nextId ?? null)
      if (e.key === 'Escape')     router.push(`/share/${token}`)
      if (e.key === 'i' || e.key === 'I') setPanelOpen((p) => !p)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [data, goTo, router, token])

  const photo = data?.photo
  const imgSrc = photo?.lgUrl ?? photo?.mdUrl ?? null
  const rotation = photo?.rotation ?? 0
  const is90or270 = rotation === 90 || rotation === 270
  const imgStyle: React.CSSProperties = {
    transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
    ...(is90or270 && containerSize
      ? { maxWidth: `${containerSize.h}px`, maxHeight: `${containerSize.w}px` }
      : {}),
  }

  return (
    <div className={styles.page}>
      <div className={styles.topbar}>
        <Link href={`/share/${token}`} className={styles.back}>
          <BackArrowIcon size={14} /> Album
        </Link>
        <span className={styles.filename}>{photo?.filename ?? ''}</span>
        <div className={styles.actions}>
          {photo?.originalUrl && (
            <a
              href={photo.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.iconBtn}
              title="Open original file"
            >
              <ExternalLinkIcon size={15} />
            </a>
          )}
          {data?.shareMetadata && (
            <button
              className={`${styles.iconBtn} ${panelOpen ? styles.active : ''}`}
              onClick={() => setPanelOpen((p) => !p)}
              title="Toggle info panel (I)"
              aria-pressed={panelOpen}
            >
              <InfoIcon size={15} />
            </button>
          )}
        </div>
      </div>

      <div className={styles.body}>
        <div className={styles.viewerCol}>
          <div ref={imageAreaRef} className={styles.imageArea}>
            {loading && <span className={styles.placeholder}>Loading…</span>}
            {!loading && !photo && <span className={styles.placeholder}>Photo not found.</span>}
            {imgSrc && (
              <img
                key={imgSrc}
                className={styles.image}
                style={imgStyle}
                src={imgSrc}
                alt={photo?.filename ?? ''}
                draggable={false}
              />
            )}
          </div>
          <div className={styles.navBar}>
            <button
              className={styles.navBtn}
              onClick={() => goTo(data?.prevId ?? null)}
              disabled={!data?.prevId}
              aria-label="Previous photo"
            >
              <ChevronLeftIcon size={20} />
            </button>
            <button
              className={styles.navBtn}
              onClick={() => goTo(data?.nextId ?? null)}
              disabled={!data?.nextId}
              aria-label="Next photo"
            >
              <ChevronRightIcon size={20} />
            </button>
          </div>
        </div>

        {photo && data?.shareMetadata && (
          <ExifPanel
            photo={{ ...photo, tags: [] }}
            collapsed={!panelOpen}
            readOnly
          />
        )}
      </div>
    </div>
  )
}
