'use client'

import { useEffect, useState } from 'react'
import styles from './FilterSidebar.module.css'
import { authFetch } from '@/lib/auth/client'

export interface Filters {
  tags: string[]    // tag slugs
  dateFrom: string  // ISO date string (YYYY-MM-DD)
  dateTo: string
  camera: string
}

interface TagOption  { slug: string; name: string; count: number }
interface CameraOption { model: string; count: number }

interface Props {
  filters: Filters
  onChange: (f: Filters) => void
  mobileOpen?: boolean
  onMobileClose?: () => void
}

export default function FilterSidebar({ filters, onChange, mobileOpen = false, onMobileClose }: Props) {
  const [collapsed, setCollapsed] = useState(false)
  const [tagSearch, setTagSearch] = useState('')
  const [tags, setTags] = useState<TagOption[]>([])
  const [cameras, setCameras] = useState<CameraOption[]>([])

  useEffect(() => {
    authFetch('/api/tags').then((r) => r.json()).then((d) => setTags(d.tags ?? []))
    authFetch('/api/cameras').then((r) => r.json()).then((d) => setCameras(d.cameras ?? []))
  }, [])

  const filteredTags = tagSearch
    ? tags.filter((t) => t.name.toLowerCase().includes(tagSearch.toLowerCase()))
    : tags

  const activeCount =
    filters.tags.length +
    (filters.dateFrom || filters.dateTo ? 1 : 0) +
    (filters.camera ? 1 : 0)

  function toggleTag(slug: string) {
    const next = filters.tags.includes(slug)
      ? filters.tags.filter((s) => s !== slug)
      : [...filters.tags, slug]
    onChange({ ...filters, tags: next })
  }

  function clearAll() {
    onChange({ tags: [], dateFrom: '', dateTo: '', camera: '' })
  }

  return (
    <>
      {mobileOpen && (
        <div className={styles.mobileOverlay} onClick={onMobileClose} aria-hidden />
      )}
    <aside className={`${styles.sidebar} ${collapsed ? styles.collapsed : ''} ${mobileOpen ? styles.mobileOpen : ''}`}>
      <button
        className={styles.toggle}
        onClick={() => setCollapsed((c) => !c)}
        aria-label={collapsed ? 'Expand filters' : 'Collapse filters'}
        title={collapsed ? 'Expand filters' : 'Collapse filters'}
      >
        ⚙
        {activeCount > 0 && <span className={styles.badge}>{activeCount}</span>}
      </button>

      <div className={styles.content}>
        {/* Tags */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>Tags</div>
          <input
            className={styles.tagSearch}
            placeholder="Search tags…"
            value={tagSearch}
            onChange={(e) => setTagSearch(e.target.value)}
          />
          <div className={styles.tagList}>
            {filteredTags.length === 0 ? (
              <span className={styles.emptyHint}>
                {tags.length === 0 ? 'No tags yet' : 'No matches'}
              </span>
            ) : (
              filteredTags.map((tag) => (
                <label key={tag.slug} className={styles.tagItem}>
                  <input
                    type="checkbox"
                    className={styles.tagCheckbox}
                    checked={filters.tags.includes(tag.slug)}
                    onChange={() => toggleTag(tag.slug)}
                  />
                  <span className={styles.tagName}>{tag.name}</span>
                  <span className={styles.tagCount}>{tag.count}</span>
                </label>
              ))
            )}
          </div>
        </div>

        {/* Date range */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>Date range</div>
          <div className={styles.dateRow}>
            <label className={styles.dateLabel}>From</label>
            <input
              type="date"
              className={styles.dateInput}
              value={filters.dateFrom}
              onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })}
              max={filters.dateTo || undefined}
            />
          </div>
          <div className={styles.dateRow}>
            <label className={styles.dateLabel}>To</label>
            <input
              type="date"
              className={styles.dateInput}
              value={filters.dateTo}
              onChange={(e) => onChange({ ...filters, dateTo: e.target.value })}
              min={filters.dateFrom || undefined}
            />
          </div>
        </div>

        {/* Camera model */}
        {cameras.length > 0 && (
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Camera</div>
            <div className={styles.cameraList}>
              {cameras.map(({ model, count }) => (
                <label key={model} className={styles.tagItem}>
                  <input
                    type="checkbox"
                    className={styles.tagCheckbox}
                    checked={filters.camera === model}
                    onChange={() =>
                      onChange({ ...filters, camera: filters.camera === model ? '' : model })
                    }
                  />
                  <span className={styles.tagName}>{model}</span>
                  <span className={styles.tagCount}>{count}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {activeCount > 0 && (
        <div className={styles.clearAll}>
          <button className={styles.clearBtn} onClick={clearAll}>
            Clear all filters
          </button>
        </div>
      )}
    </aside>
    </>
  )
}
