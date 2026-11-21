'use client'

import { useEffect, useState } from 'react'
import styles from './AlbumSettingsModal.module.css'
import { authFetch } from '@/lib/auth/client'

interface Props {
  albumId: string
  initialName: string
  initialShareMetadata: boolean
  onSave: (updated: { name: string; shareMetadata: boolean }) => void
  onClose: () => void
}

export default function AlbumSettingsModal({
  albumId,
  initialName,
  initialShareMetadata,
  onSave,
  onClose,
}: Props) {
  const [name, setName] = useState(initialName)
  const [shareMetadata, setShareMetadata] = useState(initialShareMetadata)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    setError(null)
    try {
      const res = await authFetch(`/api/albums/${albumId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), shareMetadata }),
      })
      if (!res.ok) { setError('Failed to save. Please try again.'); return }
      onSave({ name: name.trim(), shareMetadata })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={styles.overlay} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <h2 className={styles.title}>Album settings</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">✕</button>
        </div>

        <form onSubmit={handleSave}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="album-name">Name</label>
            <input
              id="album-name"
              className={styles.input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              autoFocus
            />
          </div>

          <div className={styles.section}>
            <div className={styles.sectionTitle}>Sharing</div>
            <label className={styles.toggleRow}>
              <div className={styles.toggleText}>
                <span className={styles.toggleLabel}>Include photo metadata</span>
                <span className={styles.toggleDesc}>
                  Show GPS location, camera settings, and date taken in shared views
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={shareMetadata}
                className={`${styles.toggle} ${shareMetadata ? styles.toggleOn : ''}`}
                onClick={() => setShareMetadata((v) => !v)}
              >
                <span className={styles.toggleThumb} />
              </button>
            </label>
          </div>

          {error && <p className={styles.error}>{error}</p>}

          <div className={styles.footer}>
            <button type="button" className={styles.cancelBtn} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.saveBtn} disabled={saving || !name.trim()}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
