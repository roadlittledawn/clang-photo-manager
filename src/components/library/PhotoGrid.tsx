'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import PhotoCard, { PhotoSummary } from './PhotoCard'
import PhotoCardSkeleton from './PhotoCardSkeleton'
import styles from './PhotoGrid.module.css'

export type Density = 'compact' | 'default' | 'large'

// [≥1280, ≥1024, ≥768, ≥480, <480]
const COLUMNS: Record<Density, [number, number, number, number, number]> = {
  compact: [8, 6, 5, 3, 2],
  default: [5, 4, 3, 2, 2],
  large:   [3, 3, 2, 2, 1],
}
const GAP = 12
const SKELETON_COUNT = 20

function getColumns(density: Density, width: number): number {
  const [c1280, c1024, c768, c480, c0] = COLUMNS[density]
  if (width >= 1280) return c1280
  if (width >= 1024) return c1024
  if (width >= 768)  return c768
  if (width >= 480)  return c480
  return c0
}

function useWindowWidth() {
  const [width, setWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  )
  useEffect(() => {
    const handler = () => setWidth(window.innerWidth)
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])
  return width
}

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

export default function PhotoGrid({ photos, density, hasMore, loading, onLoadMore, selectMode, selectedIds, onToggleSelect }: Props) {
  const listRef = useRef<HTMLDivElement>(null)
  const [cardSize, setCardSize] = useState(200)
  const windowWidth = useWindowWidth()
  const columns = getColumns(density, windowWidth)

  useEffect(() => {
    const el = listRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width
      setCardSize(Math.floor((w - GAP * (columns - 1)) / columns))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [columns])

  const rows = useMemo(() => {
    const source = loading && photos.length === 0
      ? Array.from({ length: SKELETON_COUNT }, (_, i) => ({ _id: `sk-${i}`, isSkeleton: true } as PhotoSummary & { isSkeleton?: boolean }))
      : photos
    const result: (PhotoSummary & { isSkeleton?: boolean })[][] = []
    for (let i = 0; i < source.length; i += columns) {
      result.push(source.slice(i, i + columns))
    }
    return result
  }, [photos, columns, loading])

  const rowHeight = cardSize + GAP

  /* eslint-disable react-hooks/refs */
  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => rowHeight,
    overscan: 4,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  })
  /* eslint-enable react-hooks/refs */

  useEffect(() => {
    const items = virtualizer.getVirtualItems()
    const last = items.at(-1)
    if (!last || !hasMore || loading) return
    if (last.index >= rows.length - 4) onLoadMore()
  }, [virtualizer.getVirtualItems(), hasMore, loading, rows.length, onLoadMore])

  if (!loading && photos.length === 0) {
    return (
      <div className={styles.empty}>
        No photos yet.{' '}
        <a href="/upload">Upload some →</a>
      </div>
    )
  }

  return (
    <div ref={listRef} className={styles.root}>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const row = rows[virtualRow.index]
          if (!row) return null
          return (
            <div
              key={virtualRow.key}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              className={styles.row}
              style={{
                top: virtualRow.start - (virtualizer.options.scrollMargin ?? 0),
                gridTemplateColumns: `repeat(${columns}, 1fr)`,
                height: rowHeight,
                paddingBottom: GAP,
              }}
            >
              {row.map((photo) =>
                (photo as { isSkeleton?: boolean }).isSkeleton
                  ? <PhotoCardSkeleton key={photo._id} />
                  : <PhotoCard
                      key={photo._id}
                      photo={photo}
                      selectMode={selectMode}
                      selected={selectedIds?.has(photo._id)}
                      onToggleSelect={onToggleSelect}
                    />
              )}
            </div>
          )
        })}
      </div>
      {loading && photos.length > 0 && <div className={styles.loader}>Loading…</div>}
    </div>
  )
}
