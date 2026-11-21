'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Toolbar, { ViewMode } from './Toolbar'
import PhotoGrid, { Density } from './PhotoGrid'
import TimelineView from './TimelineView'
import FilterSidebar, { Filters } from './FilterSidebar'
import FilterChips from './FilterChips'
import { PhotoSummary } from './PhotoCard'
import BulkAddToAlbumModal from '../albums/BulkAddToAlbumModal'
import styles from './LibraryView.module.css'
import { authFetch } from '@/lib/auth/client'

const PAGE_SIZE = 50
const EMPTY_FILTERS: Filters = { tags: [], dateFrom: '', dateTo: '', camera: '' }

export default function LibraryView() {
  const router = useRouter()
  const [photos, setPhotos] = useState<PhotoSummary[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [view, setView] = useState<ViewMode>('grid')
  const [density, setDensity] = useState<Density>('default')
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false)
  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkAlbumOpen, setBulkAlbumOpen] = useState(false)
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const fetchingRef = useRef(false)
  const filtersRef = useRef<Filters>(EMPTY_FILTERS)
  const lastSelectedIdRef = useRef<string | null>(null)

  function toggleSelect(id: string, shiftKey?: boolean) {
    if (shiftKey && lastSelectedIdRef.current) {
      const anchorIdx = photos.findIndex((p) => p._id === lastSelectedIdRef.current)
      const clickedIdx = photos.findIndex((p) => p._id === id)
      if (anchorIdx !== -1 && clickedIdx !== -1) {
        const [start, end] = anchorIdx < clickedIdx
          ? [anchorIdx, clickedIdx]
          : [clickedIdx, anchorIdx]
        const rangeIds = photos.slice(start, end + 1).map((p) => p._id)
        setSelectedIds((prev) => {
          const next = new Set(prev)
          rangeIds.forEach((rid) => next.add(rid))
          return next
        })
        return
      }
    }
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) { next.delete(id) } else { next.add(id) }
      return next
    })
    lastSelectedIdRef.current = id
  }

  function exitSelectMode() {
    setSelectMode(false)
    setSelectedIds(new Set())
    setBulkDeleteConfirm(false)
    lastSelectedIdRef.current = null
  }

  async function handleBulkDelete() {
    setDeleting(true)
    const ids = Array.from(selectedIds)
    const results = await Promise.all(
      ids.map((id) => authFetch(`/api/photos/${id}`, { method: 'DELETE' }).then((r) => ({ id, ok: r.ok })))
    )
    const deletedIds = new Set(results.filter((r) => r.ok).map((r) => r.id))
    setPhotos((prev) => prev.filter((p) => !deletedIds.has(p._id)))
    setDeleting(false)
    exitSelectMode()
  }

  const activeFilterCount =
    filters.tags.length +
    (filters.dateFrom ? 1 : 0) +
    (filters.dateTo ? 1 : 0) +
    (filters.camera ? 1 : 0)

  // Global keyboard shortcuts
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if ((e.key === 'u' || e.key === 'U') && !e.metaKey && !e.ctrlKey) {
        router.push('/upload')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [router])

  async function fetchPhotos(cursor: string | null, currentFilters: Filters, replace: boolean) {
    if (fetchingRef.current) return
    fetchingRef.current = true
    setLoading(true)
    setError(false)

    try {
      const qs = new URLSearchParams({ limit: String(PAGE_SIZE) })
      if (cursor)                          qs.set('cursor', cursor)
      if (currentFilters.tags.length)      qs.set('tags', currentFilters.tags.join(','))
      if (currentFilters.dateFrom)         qs.set('dateFrom', currentFilters.dateFrom)
      if (currentFilters.dateTo)           qs.set('dateTo', currentFilters.dateTo)
      if (currentFilters.camera)           qs.set('camera', currentFilters.camera)

      const res = await authFetch(`/api/photos?${qs}`)
      if (!res.ok) throw new Error('Fetch failed')
      const data = await res.json()

      setPhotos((prev) => replace ? data.photos : [...prev, ...data.photos])
      setNextCursor(data.nextCursor)
    } catch (err) {
      console.error('[LibraryView] fetch error:', err)
      setError(true)
    } finally {
      setLoading(false)
      fetchingRef.current = false
    }
  }

  // On mount: fetch initial photos
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { fetchPhotos(null, EMPTY_FILTERS, true) }, [])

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
      <FilterSidebar
        filters={filters}
        onChange={(f) => { handleFilterChange(f); setMobileFilterOpen(false) }}
        mobileOpen={mobileFilterOpen}
        onMobileClose={() => setMobileFilterOpen(false)}
      />

      <main className={styles.main}>
        {error && (
          <div className={styles.errorBanner}>
            Failed to load photos.{' '}
            <button
              className={styles.retryBtn}
              onClick={() => fetchPhotos(null, filtersRef.current, true)}
            >
              Retry
            </button>
          </div>
        )}

        <Toolbar
          view={view}
          density={density}
          photoCount={photos.length}
          onViewChange={setView}
          onDensityChange={setDensity}
          onFilterToggle={() => setMobileFilterOpen(true)}
          activeFilterCount={activeFilterCount}
          selectMode={selectMode}
          selectedCount={selectedIds.size}
          onSelectModeToggle={selectMode ? exitSelectMode : () => setSelectMode(true)}
          onAddToAlbum={() => setBulkAlbumOpen(true)}
          onBulkDelete={() => setBulkDeleteConfirm(true)}
          bulkDeleteConfirm={bulkDeleteConfirm}
          onConfirmBulkDelete={handleBulkDelete}
          onCancelBulkDelete={() => setBulkDeleteConfirm(false)}
          deleting={deleting}
        />

        <FilterChips filters={filters} onChange={handleFilterChange} />

        {view === 'grid' ? (
          <PhotoGrid
            photos={photos}
            density={density}
            hasMore={!!nextCursor}
            loading={loading}
            onLoadMore={loadMore}
            selectMode={selectMode}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
          />
        ) : (
          <TimelineView
            photos={photos}
            density={density}
            hasMore={!!nextCursor}
            loading={loading}
            onLoadMore={loadMore}
            selectMode={selectMode}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
          />
        )}

        {bulkAlbumOpen && (
          <BulkAddToAlbumModal
            photoIds={Array.from(selectedIds)}
            onClose={() => setBulkAlbumOpen(false)}
            onDone={() => { setBulkAlbumOpen(false); exitSelectMode() }}
          />
        )}
      </main>
    </div>
  )
}
