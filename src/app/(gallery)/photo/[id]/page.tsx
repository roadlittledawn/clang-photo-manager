'use client'

import React, { use, useCallback, useEffect, useRef, useState, useLayoutEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import ExifPanel from '@/components/viewer/ExifPanel'
import AlbumPicker from '@/components/albums/AlbumPicker'
import { BackArrowIcon, ExternalLinkIcon, AlbumAddIcon, InfoIcon, ChevronLeftIcon, ChevronRightIcon, RotateCWIcon, RotateCCWIcon, TrashIcon } from '@/components/ui/icons'
import styles from './page.module.css'
import { authFetch } from '@/lib/auth/client'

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
  rotation?: number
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
  const imageAreaRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState<{ w: number; h: number } | null>(null)
  const [panelOpen, setPanelOpen] = useState(true)
  useLayoutEffect(() => {
    const stored = localStorage.getItem('exifPanelOpen')
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (stored !== null) setPanelOpen(stored === 'true')
  }, [])
  const [albumPickerOpen, setAlbumPickerOpen] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteError, setDeleteError] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const deleteAbortRef = useRef<AbortController | null>(null)

  async function loadPhoto(photoId: string) {
    setLoading(true)
    try {
      const res = await authFetch(`/api/photos/${photoId}`)
      if (!res.ok) throw new Error('Not found')
      const json = await res.json()
      setData(json)
      setRotation(json.photo?.rotation ?? 0)
    } catch {
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  async function handleRotate(dir: 'cw' | 'ccw') {
    if (!photo) return
    const delta = dir === 'cw' ? 90 : -90
    const next = ((rotation + delta) + 360) % 360
    setRotation(next)
    await authFetch(`/api/photos/${photo._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rotation: next }),
    })
  }

  async function handleDelete() {
    if (!photo) return
    setDeleteError(false)
    setDeleting(true)
    deleteAbortRef.current = new AbortController()
    try {
      const res = await authFetch(`/api/photos/${photo._id}`, { method: 'DELETE', signal: deleteAbortRef.current.signal })
      setDeleting(false)
      if (!res.ok) { setDeleteError(true); return }
      if (data?.nextId) router.push(`/photo/${data.nextId}`)
      else if (data?.prevId) router.push(`/photo/${data.prevId}`)
      else router.push('/')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') { setDeleting(false); setDeleteError(true) }
    }
  }

  function handleCancelDelete() {
    deleteAbortRef.current?.abort()
    setDeleting(false)
    setConfirmDelete(false)
    setDeleteError(false)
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
  useEffect(() => { loadPhoto(id) }, [id])

  useEffect(() => { localStorage.setItem('exifPanelOpen', String(panelOpen)) }, [panelOpen])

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

  const is90or270 = rotation === 90 || rotation === 270
  // For 90/270° rotations, CSS transform doesn't affect layout — the image box stays
  // at its original orientation, so max-width constrains what visually becomes height
  // and max-height constrains what visually becomes width. Swap them using actual
  // container dimensions so the image fills as much of the area as possible.
  const imgStyle: React.CSSProperties = {
    transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
    ...(is90or270 && containerSize
      ? { maxWidth: `${containerSize.h}px`, maxHeight: `${containerSize.w}px` }
      : {}),
  }

  return (
    <div className={styles.page}>
      {/* Top bar */}
      <div className={styles.topbar}>
        <Link href="/" className={styles.back}><BackArrowIcon size={14} /> Library</Link>
        <span className={styles.filename}>{photo?.filename ?? ''}</span>
        <div className={styles.actions}>
          {/* Rotate */}
          {photo && (
            <>
              <button className={styles.iconBtn} onClick={() => handleRotate('ccw')} title="Rotate left">
                <RotateCCWIcon size={15} />
              </button>
              <button className={styles.iconBtn} onClick={() => handleRotate('cw')} title="Rotate right">
                <RotateCWIcon size={15} />
              </button>
            </>
          )}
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
          {/* Delete photo */}
          {photo && (
            confirmDelete ? (
              <div className={styles.confirmGroup}>
                <span className={styles.confirmMsg}>
                  {deleteError ? 'Delete failed.' : 'Delete photo?'}
                </span>
                {!deleteError && (
                  <button className={styles.confirmDangerBtn} onClick={handleDelete} disabled={deleting}>
                    {deleting ? 'Deleting…' : 'Yes, delete'}
                  </button>
                )}
                <button className={styles.confirmCancelBtn} onClick={handleCancelDelete}>Cancel</button>
              </div>
            ) : (
              <button
                className={`${styles.iconBtn} ${styles.danger}`}
                onClick={() => setConfirmDelete(true)}
                title="Delete photo"
              >
                <TrashIcon size={15} />
              </button>
            )
          )}
        </div>
      </div>

      {/* Body */}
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
