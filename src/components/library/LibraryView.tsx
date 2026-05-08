'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Toolbar, { ViewMode } from './Toolbar'
import PhotoGrid, { Density } from './PhotoGrid'
import TimelineView from './TimelineView'
import FilterSidebar, { Filters } from './FilterSidebar'
import FilterChips from './FilterChips'
import { PhotoSummary } from './PhotoCard'
import styles from './LibraryView.module.css'

const PAGE_SIZE = 50
const EMPTY_FILTERS: Filters = { tags: [], dateFrom: '', dateTo: '', camera: '' }

export default function LibraryView() {
  const [photos, setPhotos] = useState<PhotoSummary[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [view, setView] = useState<ViewMode>('grid')
  const [density, setDensity] = useState<Density>('default')
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const fetchingRef = useRef(false)
  // Track current filters in a ref so loadMore always uses the latest values
  const filtersRef = useRef<Filters>(EMPTY_FILTERS)

  async function fetchPhotos(cursor: string | null, currentFilters: Filters, replace: boolean) {
    if (fetchingRef.current) return
    fetchingRef.current = true
    setLoading(true)

    try {
      const qs = new URLSearchParams({ limit: String(PAGE_SIZE) })
      if (cursor)                          qs.set('cursor', cursor)
      if (currentFilters.tags.length)      qs.set('tags', currentFilters.tags.join(','))
      if (currentFilters.dateFrom)         qs.set('dateFrom', currentFilters.dateFrom)
      if (currentFilters.dateTo)           qs.set('dateTo', currentFilters.dateTo)
      if (currentFilters.camera)           qs.set('camera', currentFilters.camera)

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
    fetchPhotos(null, EMPTY_FILTERS, true)
  }, [])

  // Re-fetch from top when filters change
  function handleFilterChange(newFilters: Filters) {
    setFilters(newFilters)
    filtersRef.current = newFilters
    setPhotos([])
    setNextCursor(null)
    fetchPhotos(null, newFilters, true)
  }

  const loadMore = useCallback(() => {
    setNextCursor((cursor) => {
      if (cursor) fetchPhotos(cursor, filtersRef.current, false)
      return cursor
    })
  }, [])

  return (
    <div className={styles.layout}>
      <FilterSidebar filters={filters} onChange={handleFilterChange} />

      <main className={styles.main}>
        <Toolbar
          view={view}
          density={density}
          photoCount={photos.length}
          onViewChange={setView}
          onDensityChange={setDensity}
        />

        <FilterChips filters={filters} onChange={handleFilterChange} />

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
