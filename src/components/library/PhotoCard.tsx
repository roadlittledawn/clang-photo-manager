'use client'

import React from 'react'
import Link from 'next/link'
import styles from './PhotoCard.module.css'

export interface PhotoSummary {
  _id: string
  filename: string
  takenAt: string | null
  thumbnailUrl: string | null
  rotation?: number
  tags: Array<{ name: string; source: string }>
}

interface Props {
  photo: PhotoSummary
  selectMode?: boolean
  selected?: boolean
  onToggleSelect?: (id: string, shiftKey: boolean) => void
}

function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function PhotoCard({ photo, selectMode, selected, onToggleSelect }: Props) {
  const tagCount = photo.tags?.length ?? 0

  const inner = (
    <>
      {photo.thumbnailUrl ? (
        <img
          className={styles.img}
          src={photo.thumbnailUrl}
          alt={photo.filename}
          loading="lazy"
          decoding="async"
        />
      ) : (
        <div className={styles.placeholder}>▣</div>
      )}
      <div className={styles.overlay}>
        <span className={styles.date}>{formatDate(photo.takenAt)}</span>
        {tagCount > 0 && (
          <span className={styles.tagCount}>{tagCount} tag{tagCount !== 1 ? 's' : ''}</span>
        )}
      </div>
      {selectMode && (
        <div className={`${styles.checkbox} ${selected ? styles.checkboxSelected : ''}`}>
          {selected && <span className={styles.checkmark}>✓</span>}
        </div>
      )}
    </>
  )

  const rotationStyle = { '--img-rotation': `${photo.rotation ?? 0}deg` } as React.CSSProperties

  if (selectMode) {
    return (
      <div
        className={`${styles.card} ${selected ? styles.cardSelected : ''}`}
        style={rotationStyle}
        title={photo.filename}
        onClick={(e) => onToggleSelect?.(photo._id, e.shiftKey)}
        role="checkbox"
        aria-checked={selected}
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') onToggleSelect?.(photo._id, false) }}
      >
        {inner}
      </div>
    )
  }

  return (
    <Link href={`/photo/${photo._id}`} className={styles.card} style={rotationStyle} title={photo.filename}>
      {inner}
    </Link>
  )
}
