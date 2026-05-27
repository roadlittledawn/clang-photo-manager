'use client'

import { type Density } from './PhotoGrid'
import styles from './Toolbar.module.css'

export type ViewMode = 'grid' | 'timeline'

interface Props {
  view: ViewMode
  density: Density
  photoCount: number
  onViewChange: (v: ViewMode) => void
  onDensityChange: (d: Density) => void
  onFilterToggle?: () => void
  activeFilterCount?: number
  selectMode?: boolean
  selectedCount?: number
  onSelectModeToggle?: () => void
  onAddToAlbum?: () => void
  onBulkDelete?: () => void
  bulkDeleteConfirm?: boolean
  onConfirmBulkDelete?: () => void
  onCancelBulkDelete?: () => void
  deleting?: boolean
}

export default function Toolbar({
  view, density, photoCount, onViewChange, onDensityChange,
  onFilterToggle, activeFilterCount = 0,
  selectMode, selectedCount = 0, onSelectModeToggle, onAddToAlbum,
  onBulkDelete, bulkDeleteConfirm, onConfirmBulkDelete, onCancelBulkDelete, deleting,
}: Props) {
  if (selectMode) {
    if (bulkDeleteConfirm) {
      return (
        <div className={styles.toolbar}>
          <span className={styles.selectCount}>
            Delete {selectedCount} photo{selectedCount !== 1 ? 's' : ''}?
          </span>
          <button
            className={styles.confirmDangerBtn}
            onClick={onConfirmBulkDelete}
            disabled={deleting}
          >
            {deleting ? 'Deleting…' : 'Yes, delete'}
          </button>
          <button className={styles.cancelBtn} onClick={onCancelBulkDelete} disabled={deleting}>
            Cancel
          </button>
        </div>
      )
    }
    return (
      <div className={styles.toolbar}>
        <span className={styles.selectCount}>
          {selectedCount} selected
        </span>
        <button
          className={styles.addToAlbumBtn}
          onClick={onAddToAlbum}
          disabled={selectedCount === 0}
        >
          Add to Album
        </button>
        <button
          className={styles.deleteBtn}
          onClick={onBulkDelete}
          disabled={selectedCount === 0}
        >
          Delete
        </button>
        <button className={styles.cancelBtn} onClick={onSelectModeToggle}>
          Cancel
        </button>
      </div>
    )
  }

  return (
    <div className={styles.toolbar}>
      {/* View toggle — button group on desktop, select on mobile */}
      <div className={styles.group} role="group" aria-label="View mode">
        {(['grid', 'timeline'] as ViewMode[]).map((v) => (
          <button
            key={v}
            className={`${styles.groupBtn} ${view === v ? styles.active : ''}`}
            onClick={() => onViewChange(v)}
            aria-pressed={view === v}
          >
            {v === 'grid' ? '⊞ Grid' : '≡ Timeline'}
          </button>
        ))}
      </div>
      <select
        className={styles.mobileSelect}
        value={view}
        onChange={(e) => onViewChange(e.target.value as ViewMode)}
        aria-label="View mode"
      >
        <option value="grid">⊞ Grid</option>
        <option value="timeline">≡ Timeline</option>
      </select>

      {/* Density toggle — button group on desktop, select on mobile */}
      <div className={styles.group} role="group" aria-label="Grid density">
        {(['compact', 'default', 'large'] as Density[]).map((d) => (
          <button
            key={d}
            className={`${styles.groupBtn} ${density === d ? styles.active : ''}`}
            onClick={() => onDensityChange(d)}
            aria-pressed={density === d}
          >
            {d === 'compact' ? '···' : d === 'default' ? '··' : '·'}
          </button>
        ))}
      </div>
      <select
        className={styles.mobileSelect}
        value={density}
        onChange={(e) => onDensityChange(e.target.value as Density)}
        aria-label="Grid density"
      >
        <option value="compact">Compact</option>
        <option value="default">Default</option>
        <option value="large">Large</option>
      </select>

      <span className={styles.count}>
        {photoCount > 0 ? `${photoCount.toLocaleString()} photo${photoCount !== 1 ? 's' : ''}` : ''}
      </span>

      {onFilterToggle && (
        <button className={styles.filterBtn} onClick={onFilterToggle} aria-label="Toggle filters">
          Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
        </button>
      )}

      {onSelectModeToggle && (
        <button className={styles.selectBtn} onClick={onSelectModeToggle}>
          Select
        </button>
      )}
    </div>
  )
}
