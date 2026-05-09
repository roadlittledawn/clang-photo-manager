'use client'

import { useEffect, useState } from 'react'
import styles from './DuplicateWarning.module.css'

export interface ExistingPhotoInfo {
  id: string
  filename: string
  sizeBytes: number
  takenAt: string | null
  thumbnailUrl: string | null
}

interface Props {
  incomingFile: File
  existingPhoto: ExistingPhotoInfo
  onSkip: () => void
  onKeepBoth: () => void
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric',
  })
}

export default function DuplicateWarning({ incomingFile, existingPhoto, onSkip, onKeepBoth }: Props) {
  const [incomingUrl, setIncomingUrl] = useState<string | null>(null)

  useEffect(() => {
    const url = URL.createObjectURL(incomingFile)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIncomingUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [incomingFile])

  // Trap focus — close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onSkip])

  return (
    <div className={styles.overlay} role="dialog" aria-modal="true" aria-label="Duplicate photo">
      <div className={styles.modal}>
        <h2 className={styles.title}>Duplicate photo found</h2>
        <p className={styles.subtitle}>
          This file matches one already in your library. What would you like to do?
        </p>

        <div className={styles.comparison}>
          <div className={styles.side}>
            <div className={styles.sideLabel}>Already in library</div>
            <div className={styles.thumb}>
              {existingPhoto.thumbnailUrl ? (
                <img src={existingPhoto.thumbnailUrl} alt="Existing photo" />
              ) : (
                <span className={styles.thumbPlaceholder}>No preview</span>
              )}
            </div>
            <div className={styles.meta}>
              <div className={styles.metaRow}>
                File: <span>{existingPhoto.filename}</span>
              </div>
              <div className={styles.metaRow}>
                Size: <span>{formatBytes(existingPhoto.sizeBytes)}</span>
              </div>
              <div className={styles.metaRow}>
                Taken: <span>{formatDate(existingPhoto.takenAt)}</span>
              </div>
            </div>
          </div>

          <div className={styles.side}>
            <div className={styles.sideLabel}>Incoming file</div>
            <div className={styles.thumb}>
              {incomingUrl && <img src={incomingUrl} alt="Incoming photo" />}
            </div>
            <div className={styles.meta}>
              <div className={styles.metaRow}>
                File: <span>{incomingFile.name}</span>
              </div>
              <div className={styles.metaRow}>
                Size: <span>{formatBytes(incomingFile.size)}</span>
              </div>
              <div className={styles.metaRow}>
                Taken: <span>—</span>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.actions}>
          <button className={styles.btnSkip} onClick={onSkip}>
            Skip
          </button>
          <button className={styles.btnKeep} onClick={onKeepBoth}>
            Keep Both
          </button>
        </div>
      </div>
    </div>
  )
}
