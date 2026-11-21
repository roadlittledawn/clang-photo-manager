'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './NewAlbumModal.module.css'
import { authFetch } from '@/lib/auth/client'

interface Props {
  onCreated: (album: { _id: string; name: string }) => void
  onClose: () => void
}

export default function NewAlbumModal({ onCreated, onClose }: Props) {
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    setSaving(true)
    try {
      const res = await authFetch('/api/albums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      const data = await res.json()
      if (res.ok) onCreated(data.album)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className={styles.overlay} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={styles.modal}>
        <h2 className={styles.title}>New album</h2>
        <form onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            className={styles.input}
            placeholder="Album name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
          />
          <div className={styles.actions}>
            <button type="button" className={styles.cancel} onClick={onClose}>Cancel</button>
            <button type="submit" className={styles.create} disabled={!name.trim() || saving}>
              {saving ? 'Creating…' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
