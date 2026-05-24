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

const PAGE_SIZE = 50
const EMPTY_FILTERS: Filters = { tags: [], dateFrom: '', dateTo: '', camera: '' }
const CACHE_KEY = 'library_state'
const CACHE_TTL = 30 * 60 * 1000 // 30 minutes

interface SavedLibraryState {
  photos: PhotoSummary[]
  nextCursor: string | null
  filters: Filters
  view: ViewMode
  density: Density
  scrollY: number
  savedAt: number
}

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
  const scrollYRef = useRef(0)
  // Holds scroll position to restore after photos are rendered; null = no restore pending
  const pendingScrollY = useRef<number | null>(null)

  // Keep scrollYRef current so the unmount cleanup can write the final position
  useEffect(() => {
    const onScroll = () => { scrollYRef.current = window.scrollY }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Eagerly persist state to sessionStorage whenever photos or key UI state changes.
  // This avoids relying on the unmount cleanup (which is unreliable during SPA navigation).
  // photos.length === 0 guard prevents writing during loading/filter-change transitions.
  useEffect(() => {
    if (photos.length === 0) return
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({
        photos, nextCursor, filters, view, density,
        scrollY: scrollYRef.current,
        savedAt: Date.now(),
      } satisfies SavedLibraryState))
    } catch { /* quota errors ignored */ }
  }, [photos, nextCursor, filters, view, density])

  // On unmount, update only scrollY in the already-saved entry so the final
  // scroll position (captured just before navigation) is as accurate as possible.
  useEffect(() => {
    return () => {
      try {
        const raw = sessionStorage.getItem(CACHE_KEY)
        if (!raw) return
        const state = JSON.parse(raw)
        state.scrollY = scrollYRef.current
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(state))
      } catch { /* ignore */ }
    }
  }, [])

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) { next.delete(id) } else { next.add(id) }
      return next
    })
  }

  function exitSelectMode() {
    setSelectMode(false)
    setSelectedIds(new Set())
    setBulkDeleteConfirm(false)
  }

  async function handleBulkDelete() {
    setDeleting(true)
    const ids = Array.from(selectedIds)
    const results = await Promise.all(
      ids.map((id) => fetch(`/api/photos/${id}`, { method: 'DELETE' }).then((r) => ({ id, ok: r.ok })))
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

      const res = await fetch(`/api/photos?${qs}`)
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

  // On mount: restore from sessionStorage cache if fresh, otherwise fetch fresh
  useEffect(() => {
    const raw = sessionStorage.getItem(CACHE_KEY)
    if (raw) {
      try {
        const saved: SavedLibraryState = JSON.parse(raw)
        if (Date.now() - saved.savedAt < CACHE_TTL && saved.photos.length > 0) {
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setPhotos(saved.photos)
          setNextCursor(saved.nextCursor)
          setFilters(saved.filters ?? EMPTY_FILTERS)
          filtersRef.current = saved.filters ?? EMPTY_FILTERS
          setView(saved.view ?? 'grid')
          setDensity(saved.density ?? 'default')
          pendingScrollY.current = saved.scrollY ?? 0
          return
        }
      } catch { /* fall through */ }
    }
    fetchPhotos(null, EMPTY_FILTERS, true)
  }, [])

  // After cached photos render, scroll back to where the user was.
  // Double-rAF runs after the virtualizer has laid out. A 300ms timeout fires
  // as a failsafe in case Next.js's scroll-to-top runs asynchronously after our rAFs.
  useEffect(() => {
    if (pendingScrollY.current === null || photos.length === 0) return
    const target = pendingScrollY.current
    pendingScrollY.current = null
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.scrollTo({ top: target, behavior: 'instant' })
      })
    })
    const timer = setTimeout(() => {
      window.scrollTo({ top: target, behavior: 'instant' })
    }, 300)
    return () => clearTimeout(timer)
  }, [photos])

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
