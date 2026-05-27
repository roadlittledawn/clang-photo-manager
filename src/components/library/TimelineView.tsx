'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import PhotoCard, { PhotoSummary } from './PhotoCard'
import { type Density, getColumns, GAP } from './PhotoGrid'
import styles from './TimelineView.module.css'

interface Props {
  photos: PhotoSummary[]
  density: Density
  hasMore: boolean
  loading: boolean
  onLoadMore: () => void
  selectMode?: boolean
  selectedIds?: Set<string>
  onToggleSelect?: (id: string, shiftKey: boolean) => void
}

interface TimelineSection {
  label: string
  photos: PhotoSummary[]
}

function groupByMonth(photos: PhotoSummary[]): TimelineSection[] {
  const map = new Map<string, PhotoSummary[]>()

  for (const photo of photos) {
    const key = photo.takenAt
      ? new Date(photo.takenAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long' })
      : 'Unknown date'
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(photo)
  }

  return Array.from(map.entries()).map(([label, photos]) => ({ label, photos }))
}

export default function TimelineView({ photos, density, hasMore, loading, onLoadMore, selectMode, selectedIds, onToggleSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState(0)
  const sections = useMemo(() => groupByMonth(photos), [photos])

  // Measure the actual container width so columns respond to sidebar + padding,
  // not just the raw window width. useLayoutEffect reads width synchronously
  // before the first paint — no flash of wrong column count on initial render.
  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    setContainerWidth(el.getBoundingClientRect().width)
    const ro = new ResizeObserver(([entry]) => {
      setContainerWidth(entry.contentRect.width)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const columns = containerWidth > 0 ? getColumns(density, containerWidth) : 1
  const cellSize = containerWidth > 0
    ? Math.floor((containerWidth - GAP * (columns - 1)) / columns)
    : 200

  useEffect(() => {
    const el = sentinelRef.current
    if (!el || !hasMore || loading) return
    const io = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) onLoadMore() },
      { rootMargin: '300px' }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, loading, onLoadMore])

  return (
    <div ref={containerRef}>
      {sections.map((section) => (
        <div key={section.label} className={styles.section}>
          <h2 className={styles.heading}>{section.label}</h2>
          <div
            className={styles.grid}
            style={{
              gridTemplateColumns: `repeat(${columns}, 1fr)`,
              gridAutoRows: `${cellSize}px`,
            }}
          >
            {section.photos.map((photo) => (
              <PhotoCard
                key={photo._id}
                photo={photo}
                selectMode={selectMode}
                selected={selectedIds?.has(photo._id)}
                onToggleSelect={onToggleSelect}
              />
            ))}
          </div>
        </div>
      ))}
      {loading && <div className={styles.loader}>Loading…</div>}
      <div ref={sentinelRef} className={styles.sentinel} />
    </div>
  )
}
