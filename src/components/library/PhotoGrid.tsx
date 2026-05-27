'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import PhotoCard, { PhotoSummary } from './PhotoCard'
import PhotoCardSkeleton from './PhotoCardSkeleton'
import styles from './PhotoGrid.module.css'

export type Density = 'compact' | 'default' | 'large'

// [≥1280, ≥1024, ≥768, ≥480, <480]
// These breakpoints apply to the actual grid container width, not the window width.
export const COLUMNS: Record<Density, [number, number, number, number, number]> = {
  compact: [8, 6, 5, 3, 2],
  default: [5, 4, 3, 2, 2],
  large:   [3, 3, 2, 2, 1],
}
export const GAP = 12
const SKELETON_COUNT = 20

export function getColumns(density: Density, containerWidth: number): number {
  const [c1280, c1024, c768, c480, c0] = COLUMNS[density]
  if (containerWidth >= 1280) return c1280
  if (containerWidth >= 1024) return c1024
  if (containerWidth >= 768)  return c768
  if (containerWidth >= 480)  return c480
  return c0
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
  const [containerWidth, setContainerWidth] = useState(0)

  // Measure the actual grid container — columns and card size derive from this,
  // not from window width (which is wider than the container due to sidebar + padding).
  // useLayoutEffect reads the width synchronously before the first paint so there's
  // no flash of the wrong column count on initial render.
  useLayoutEffect(() => {
    const el = listRef.current
    if (!el) return
    setContainerWidth(el.getBoundingClientRect().width)
    const ro = new ResizeObserver(([entry]) => {
      setContainerWidth(entry.contentRect.width)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const columns = containerWidth > 0 ? getColumns(density, containerWidth) : 1
  const cardSize = containerWidth > 0
    ? Math.floor((containerWidth - GAP * (columns - 1)) / columns)
    : 200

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

  // Always render the root div so listRef is attached on mount and
  // useLayoutEffect can measure the container width immediately.
  return (
    <div ref={listRef} className={styles.root}>
      {!loading && photos.length === 0 ? (
        <div className={styles.empty}>
          No photos yet.{' '}
          <a href="/upload">Upload some →</a>
        </div>
      ) : (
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
      )}
      {loading && photos.length > 0 && <div className={styles.loader}>Loading…</div>}
    </div>
  )
}
