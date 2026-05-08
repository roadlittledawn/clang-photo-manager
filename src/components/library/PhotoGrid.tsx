'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import PhotoCard, { PhotoSummary } from './PhotoCard'
import styles from './PhotoGrid.module.css'

export type Density = 'compact' | 'default' | 'large'

const COLUMNS: Record<Density, number> = { compact: 8, default: 5, large: 3 }
const GAP = 8

interface Props {
  photos: PhotoSummary[]
  density: Density
  hasMore: boolean
  loading: boolean
  onLoadMore: () => void
}

export default function PhotoGrid({ photos, density, hasMore, loading, onLoadMore }: Props) {
  const listRef = useRef<HTMLDivElement>(null)
  const [cardSize, setCardSize] = useState(200)
  const columns = COLUMNS[density]

  // Measure container width to calculate square card size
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
    const result: PhotoSummary[][] = []
    for (let i = 0; i < photos.length; i += columns) {
      result.push(photos.slice(i, i + columns))
    }
    return result
  }, [photos, columns])

  const rowHeight = cardSize + GAP

  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => rowHeight,
    overscan: 4,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  })

  // Trigger load more when we're within 3 rows of the end
  useEffect(() => {
    const items = virtualizer.getVirtualItems()
    const last = items.at(-1)
    if (!last || !hasMore || loading) return
    if (last.index >= rows.length - 4) onLoadMore()
  }, [virtualizer.getVirtualItems(), hasMore, loading, rows.length, onLoadMore])

  if (!loading && photos.length === 0) {
    return <div className={styles.empty}>No photos yet. <a href="/upload">Upload some →</a></div>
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
                height: cardSize,
              }}
            >
              {row.map((photo) => (
                <PhotoCard key={photo._id} photo={photo} />
              ))}
            </div>
          )
        })}
      </div>
      {loading && <div className={styles.loader}>Loading…</div>}
    </div>
  )
}
