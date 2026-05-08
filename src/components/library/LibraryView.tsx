'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Toolbar, { ViewMode } from './Toolbar'
import PhotoGrid, { Density } from './PhotoGrid'
import TimelineView from './TimelineView'
import { PhotoSummary } from './PhotoCard'
import styles from './LibraryView.module.css'

const PAGE_SIZE = 50

interface FetchParams {
  cursor?: string
  tags?: string
  dateFrom?: string
  dateTo?: string
  camera?: string
}

export default function LibraryView() {
  const [photos, setPhotos] = useState<PhotoSummary[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [view, setView] = useState<ViewMode>('grid')
  const [density, setDensity] = useState<Density>('default')
  const fetchingRef = useRef(false)

  async function fetchPhotos(params: FetchParams, replace = false) {
    if (fetchingRef.current) return
    fetchingRef.current = true
    setLoading(true)

    try {
      const qs = new URLSearchParams({ limit: String(PAGE_SIZE) })
      if (params.cursor)   qs.set('cursor', params.cursor)
      if (params.tags)     qs.set('tags', params.tags)
      if (params.dateFrom) qs.set('dateFrom', params.dateFrom)
      if (params.dateTo)   qs.set('dateTo', params.dateTo)
      if (params.camera)   qs.set('camera', params.camera)

      const res = await fetch(`/api/photos?${qs}`)
      if (!res.ok) throw new Error('Fetch failed')
      const data = await res.json()

      setPhotos((prev) => replace ? data.photos : [...prev, ...data.photos])
      setNextCursor(data.nextCursor)
    } catch (err) {
      console.error('[LibraryView] fetch error:', err)
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }

  // Initial load
  useEffect(() => {
    fetchPhotos({}, true)
  }, [])

  const loadMore = useCallback(() => {
    if (nextCursor) fetchPhotos({ cursor: nextCursor })
  }, [nextCursor])

  return (
    <div className={styles.layout}>
      {/* Filter sidebar — populated in the Filter section */}
      <aside className={styles.sidebar}>Filters coming soon</aside>

      <main className={styles.main}>
        <Toolbar
          view={view}
          density={density}
          photoCount={photos.length}
          onViewChange={setView}
          onDensityChange={setDensity}
        />

        {view === 'grid' ? (
          <PhotoGrid
            photos={photos}
            density={density}
            hasMore={!!nextCursor}
            loading={loading}
            onLoadMore={loadMore}
          />
        ) : (
          <TimelineView
            photos={photos}
            density={density}
            hasMore={!!nextCursor}
            loading={loading}
            onLoadMore={loadMore}
          />
        )}
      </main>
    </div>
  )
}
