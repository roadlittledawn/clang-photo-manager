'use client'

import Link from 'next/link'
import styles from './PhotoCard.module.css'

export interface PhotoSummary {
  _id: string
  filename: string
  takenAt: string | null
  thumbnailUrl: string | null
  tags: Array<{ name: string; source: string }>
}

interface Props {
  photo: PhotoSummary
}

function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function PhotoCard({ photo }: Props) {
  const tagCount = photo.tags?.length ?? 0

  return (
    <Link href={`/photo/${photo._id}`} className={styles.card} title={photo.filename}>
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
    </Link>
  )
}
