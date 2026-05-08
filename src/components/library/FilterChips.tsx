'use client'

import { type Filters } from './FilterSidebar'
import styles from './FilterChips.module.css'

interface Props {
  filters: Filters
  onChange: (f: Filters) => void
}

export default function FilterChips({ filters, onChange }: Props) {
  const chips: Array<{ label: string; onRemove: () => void }> = []

  filters.tags.forEach((slug) => {
    chips.push({
      label: slug,
      onRemove: () =>
        onChange({ ...filters, tags: filters.tags.filter((t) => t !== slug) }),
    })
  })

  if (filters.dateFrom || filters.dateTo) {
    const label = [filters.dateFrom, filters.dateTo].filter(Boolean).join(' → ')
    chips.push({
      label,
      onRemove: () => onChange({ ...filters, dateFrom: '', dateTo: '' }),
    })
  }

  if (filters.camera) {
    chips.push({
      label: filters.camera,
      onRemove: () => onChange({ ...filters, camera: '' }),
    })
  }

  if (chips.length === 0) return null

  return (
    <div className={styles.row}>
      {chips.map((chip) => (
        <span key={chip.label} className={styles.chip}>
          {chip.label}
          <button className={styles.remove} onClick={chip.onRemove} aria-label={`Remove filter: ${chip.label}`}>
            ✕
          </button>
        </span>
      ))}
      <button
        className={styles.clearAll}
        onClick={() => onChange({ tags: [], dateFrom: '', dateTo: '', camera: '' })}
      >
        Clear all
      </button>
    </div>
  )
}
