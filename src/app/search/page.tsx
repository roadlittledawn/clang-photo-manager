'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import TopBar from '@/components/layout/TopBar'
import PhotoCard, { PhotoSummary } from '@/components/library/PhotoCard'
import { SearchIcon } from '@/components/ui/icons'
import styles from './page.module.css'
import { authFetch } from '@/lib/auth/client'

export default function SearchPage() {
  return (
    <>
      <TopBar />
      <Suspense>
        <SearchContent />
      </Suspense>
    </>
  )
}

function SearchContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const qParam = searchParams.get('q') ?? ''

  const [query, setQuery] = useState(qParam)
  const [submitted, setSubmitted] = useState(qParam)
  const [photos, setPhotos] = useState<PhotoSummary[]>([])
  const [interpretation, setInterpretation] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const search = useCallback(async (q: string, cursor?: string, append = false) => {
    if (!q.trim()) return
    if (!cursor) setLoading(true)
    else setLoadingMore(true)

    try {
      const params = new URLSearchParams({ q, limit: '48' })
      if (cursor) params.set('cursor', cursor)
      const res = await authFetch(`/api/search?${params}`)
      const data = await res.json()

      setPhotos((prev) => append ? [...prev, ...(data.photos ?? [])] : (data.photos ?? []))
      setInterpretation(data.interpretation ?? null)
      setHasMore(!!data.nextCursor)
      setNextCursor(data.nextCursor ?? null)
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [])

  // Run search when ?q param changes (e.g. navigating from TopBar)
  useEffect(() => {
    if (qParam) {
      /* eslint-disable react-hooks/set-state-in-effect */
      setQuery(qParam)
      setSubmitted(qParam)
      setPhotos([])
      setInterpretation(null)
      /* eslint-enable react-hooks/set-state-in-effect */
      search(qParam)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qParam])

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const q = query.trim()
    if (!q) return
    setSubmitted(q)
    setPhotos([])
    setInterpretation(null)
    router.replace(`/search?q=${encodeURIComponent(q)}`)
    search(q)
  }

  // Infinite scroll sentinel
  const sentinelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!sentinelRef.current || !hasMore) return
    const obs = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && nextCursor && !loadingMore) {
        search(submitted, nextCursor, true)
      }
    }, { rootMargin: '400px' })
    obs.observe(sentinelRef.current)
    return () => obs.disconnect()
  }, [hasMore, nextCursor, loadingMore, submitted, search])

  // Focus input on mount
  useEffect(() => { if (!qParam) inputRef.current?.focus() }, [qParam])

  const showResults = !loading && submitted
  const noResults = showResults && photos.length === 0

  return (
    <div className={styles.page}>
        {/* Search bar */}
        <form className={styles.searchForm} onSubmit={handleSubmit}>
          <div className={styles.inputWrap}>
            <span className={styles.searchIcon}><SearchIcon size={18} /></span>
            <input
              ref={inputRef}
              className={styles.input}
              type="search"
              placeholder={'Search your photos… try "sunset beach 2023" or "photos from Tokyo"'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search photos"
            />
            <button type="submit" className={styles.searchBtn} disabled={!query.trim() || loading}>
              {loading ? '…' : 'Search'}
            </button>
          </div>

          {/* Interpretation chip */}
          {interpretation && submitted && !loading && (
            <div className={styles.interpretation}>
              <span className={styles.interpretLabel}>Interpreted as</span>
              {interpretation}
            </div>
          )}
        </form>

        {/* Loading state */}
        {loading && (
          <div className={styles.loadingState}>
            <div className={styles.spinner} />
            <span>Searching…</span>
          </div>
        )}

        {/* No results */}
        {noResults && (
          <div className={styles.empty}>
            No photos found for <strong>&ldquo;{submitted}&rdquo;</strong>
          </div>
        )}

        {/* Results grid */}
        {!loading && photos.length > 0 && (
          <>
            <div className={styles.resultCount}>
              {photos.length} result{photos.length !== 1 ? 's' : ''}
              {hasMore ? '+' : ''}
            </div>
            <div className={styles.grid}>
              {photos.map((photo) => (
                <PhotoCard key={photo._id} photo={photo} />
              ))}
            </div>
          </>
        )}

        {hasMore && <div ref={sentinelRef} className={styles.sentinel} />}
        {loadingMore && <div className={styles.loadingMore}>Loading more…</div>}

        {/* Empty state before any search */}
        {!submitted && !loading && (
          <div className={styles.emptyState}>
            <div className={styles.emptyIcon}><SearchIcon size={48} /></div>
            <p className={styles.emptyHint}>
              Search by subject, location, date, or describe what you&apos;re looking for in plain English.
            </p>
            <ul className={styles.examples}>
              <li>golden gate bridge sunset</li>
              <li>family photos from summer 2022</li>
              <li>portraits with bokeh</li>
              <li>Tokyo street food</li>
            </ul>
          </div>
        )}
    </div>
  )
}
