'use client'

import dynamic from 'next/dynamic'
import TagEditor from './TagEditor'
import styles from './ExifPanel.module.css'

// Leaflet requires client-only rendering
const GpsMap = dynamic(() => import('./GpsMap'), { ssr: false })

interface Tag { name: string; slug: string; source: 'ai' | 'manual'; confidence?: number }

interface PhotoDetail {
  _id: string
  filename: string
  sizeBytes: number
  takenAt: string | null
  exif: Record<string, unknown> | null
  gpsLat: number | null
  gpsLng: number | null
  tags: Tag[]
}

interface Props {
  photo: PhotoDetail
  collapsed: boolean
  readOnly?: boolean
  onTagsChange?: (tags: Tag[]) => void
}

// --- EXIF formatting helpers ---

function fNumber(val: unknown): string | null {
  const n = Number(val)
  return isNaN(n) ? null : `f/${n}`
}

function exposureTime(val: unknown): string | null {
  const n = Number(val)
  if (isNaN(n) || n === 0) return null
  if (n >= 1) return `${n}s`
  return `1/${Math.round(1 / n)}s`
}

function focalLength(val: unknown): string | null {
  const n = Number(val)
  return isNaN(n) ? null : `${n}mm`
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / 1024).toFixed(0)} KB`
}

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

export default function ExifPanel({ photo, collapsed, readOnly, onTagsChange }: Props) {
  const exif = photo.exif ?? {}

  const make  = exif.Make  as string | undefined
  const model = exif.Model as string | undefined
  const lens  = (exif.LensModel ?? exif.Lens) as string | undefined
  const iso   = exif.ISO ?? exif.ISOSpeedRatings

  const rows: Array<{ label: string; value: string | null }> = [
    { label: 'Camera',   value: [make, model].filter(Boolean).join(' ') || null },
    { label: 'Lens',     value: lens as string ?? null },
    { label: 'Aperture', value: fNumber(exif.FNumber ?? exif.ApertureValue) },
    { label: 'Shutter',  value: exposureTime(exif.ExposureTime) },
    { label: 'ISO',      value: iso != null ? `ISO ${iso}` : null },
    { label: 'Focal',    value: focalLength(exif.FocalLength) },
  ].filter((r) => r.value !== null)

  return (
    <aside className={`${styles.panel} ${collapsed ? styles.collapsed : ''}`}>
      <div className={styles.inner}>

        {/* File info */}
        <div className={styles.section}>
          <div className={styles.sectionTitle}>File</div>
          <div className={styles.filename}>{photo.filename}</div>
          <div className={styles.metaLine}>{formatDate(photo.takenAt)}</div>
          <div className={styles.metaLine}>{formatBytes(photo.sizeBytes)}</div>
        </div>

        {/* Camera settings */}
        {rows.length > 0 && (
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Camera</div>
            <div className={styles.exifTable}>
              {rows.map(({ label, value }) => (
                <div key={label} className={styles.exifRow}>
                  <span className={styles.exifKey}>{label}</span>
                  <span className={styles.exifVal}>{value}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* GPS map */}
        {photo.gpsLat != null && photo.gpsLng != null && (
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Location</div>
            <GpsMap lat={photo.gpsLat} lng={photo.gpsLng} />
          </div>
        )}

        {/* Tags — hidden in read-only share view */}
        {!readOnly && onTagsChange && (
          <div className={styles.section}>
            <div className={styles.sectionTitle}>Tags</div>
            <TagEditor
              photoId={photo._id}
              tags={photo.tags}
              onTagsChange={onTagsChange}
            />
          </div>
        )}

      </div>
    </aside>
  )
}
