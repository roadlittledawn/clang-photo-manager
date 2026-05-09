'use client'

import { use, useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import ExifPanel from '@/components/viewer/ExifPanel'
import AlbumPicker from '@/components/albums/AlbumPicker'
import { BackArrowIcon, ExternalLinkIcon, AlbumAddIcon, InfoIcon, ChevronLeftIcon, ChevronRightIcon } from '@/components/ui/icons'
import styles from './page.module.css'

interface Tag { name: string; slug: string; source: 'ai' | 'manual'; confidence?: number }

interface PhotoDetail {
  _id: string
  filename: string
  sizeBytes: number
  takenAt: string | null
  exif: Record<string, unknown> | null
  gpsLat: number | null
  gpsLng: number | null
  tags: Tag[]
  lgUrl: string | null
  mdUrl: string | null
  originalUrl: string | null
  s3Key: string
}

interface PhotoData {
  photo: PhotoDetail
  prevId: string | null
  nextId: string | null
}

export default function PhotoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()

  const [data, setData] = useState<PhotoData | null>(null)
  const [loading, setLoading] = useState(true)
  const [panelOpen, setPanelOpen] = useState(true)
  const [albumPickerOpen, setAlbumPickerOpen] = useState(false)

  async function loadPhoto(photoId: string) {
    setLoading(true)
    try {
      const res = await fetch(`/api/photos/${photoId}`)
      if (!res.ok) throw new Error('Not found')
      const json = await res.json()
      setData(json)
    } catch {
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { loadPhoto(id) }, [id])

  const goTo = useCallback((targetId: string | null) => {
    if (targetId) router.push(`/photo/${targetId}`)
  }, [router])

  // Keyboard navigation
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowLeft')  goTo(data?.prevId ?? null)
      if (e.key === 'ArrowRight') goTo(data?.nextId ?? null)
      if (e.key === 'Escape')     router.push('/')
      if (e.key === 'i' || e.key === 'I') setPanelOpen((p) => !p)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [data, goTo, router])

  const photo = data?.photo
  const imgSrc = photo?.lgUrl ?? photo?.mdUrl ?? null

  return (
    <div className={styles.page}>
      {/* Top bar */}
      <div className={styles.topbar}>
        <Link href="/" className={styles.back}><BackArrowIcon size={14} /> Library</Link>
        <span className={styles.filename}>{photo?.filename ?? ''}</span>
        <div className={styles.actions}>
          {/* Open original in new tab */}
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
          {/* Add to album */}
          {photo && (
            <div className={styles.pickerWrap}>
              <button
                className={`${styles.iconBtn} ${albumPickerOpen ? styles.active : ''}`}
                onClick={() => setAlbumPickerOpen((p) => !p)}
                title="Add to album"
              >
                <AlbumAddIcon size={15} />
              </button>
              {albumPickerOpen && (
                <AlbumPicker
                  photoId={photo._id}
                  onClose={() => setAlbumPickerOpen(false)}
                />
              )}
            </div>
          )}
          {/* Toggle EXIF panel */}
          <button
            className={`${styles.iconBtn} ${panelOpen ? styles.active : ''}`}
            onClick={() => setPanelOpen((p) => !p)}
            title="Toggle info panel (I)"
            aria-pressed={panelOpen}
          >
            <InfoIcon size={15} />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className={styles.body}>
        <div className={styles.imageArea}>
          {loading && <span className={styles.placeholder}>Loading…</span>}
          {!loading && !photo && <span className={styles.placeholder}>Photo not found.</span>}
          {imgSrc && (
            <img
              key={imgSrc}
              className={styles.image}
              src={imgSrc}
              alt={photo?.filename ?? ''}
              draggable={false}
            />
          )}

          <button
            className={`${styles.navBtn} ${styles.prev}`}
            onClick={() => goTo(data?.prevId ?? null)}
            disabled={!data?.prevId}
            aria-label="Previous photo"
          >
            <ChevronLeftIcon size={20} />
          </button>
          <button
            className={`${styles.navBtn} ${styles.next}`}
            onClick={() => goTo(data?.nextId ?? null)}
            disabled={!data?.nextId}
            aria-label="Next photo"
          >
            <ChevronRightIcon size={20} />
          </button>
        </div>

        {photo && (
          <ExifPanel
            photo={photo}
            collapsed={!panelOpen}
            onTagsChange={(tags) => setData((d) => d ? { ...d, photo: { ...d.photo, tags } } : d)}
          />
        )}
      </div>
    </div>
  )
}
