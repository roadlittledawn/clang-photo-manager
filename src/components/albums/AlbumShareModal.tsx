'use client'

import { useEffect, useState } from 'react'
import styles from './AlbumShareModal.module.css'
import { authFetch } from '@/lib/auth/client'

interface Share {
  _id: string
  token: string
  expiresAt: string
}

interface Props {
  albumId: string
  albumName: string
  onClose: () => void
}

export default function AlbumShareModal({ albumId, albumName, onClose }: Props) {
  const [shares, setShares] = useState<Share[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [daysValid, setDaysValid] = useState(30)
  const [copiedToken, setCopiedToken] = useState<string | null>(null)

  useEffect(() => {
    authFetch(`/api/albums/${albumId}/share`)
      .then((r) => r.json())
      .then((d) => setShares(d.shares ?? []))
      .finally(() => setLoading(false))
  }, [albumId])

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

  function shareUrl(token: string) {
    return `${window.location.origin}/share/${token}`
  }

  async function createLink() {
    setCreating(true)
    try {
      const res = await authFetch(`/api/albums/${albumId}/share`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ daysValid }),
      })
      const data = await res.json()
      if (res.ok) setShares((prev) => [...prev, data.share])
    } finally {
      setCreating(false)
    }
  }

  async function revokeLink(shareId: string) {
    const res = await authFetch(`/api/albums/${albumId}/share/${shareId}`, { method: 'DELETE' })
    if (res.ok) setShares((prev) => prev.filter((s) => s._id !== shareId))
  }

  async function copyLink(token: string) {
    await navigator.clipboard.writeText(shareUrl(token))
    setCopiedToken(token)
    setTimeout(() => setCopiedToken(null), 2000)
  }

  function formatExpiry(dateStr: string) {
    const d = new Date(dateStr)
    return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  }

  return (
    <div className={styles.overlay} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={styles.modal}>
        <div className={styles.header}>
          <h2 className={styles.title}>Share &ldquo;{albumName}&rdquo;</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close">✕</button>
        </div>

        <div className={styles.createRow}>
          <label className={styles.label}>
            Expires after
            <select
              className={styles.select}
              value={daysValid}
              onChange={(e) => setDaysValid(Number(e.target.value))}
            >
              <option value={7}>7 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
              <option value={365}>1 year</option>
            </select>
          </label>
          <button
            className={styles.createBtn}
            onClick={createLink}
            disabled={creating}
          >
            {creating ? 'Creating…' : 'Create link'}
          </button>
        </div>

        {loading ? (
          <div className={styles.empty}>Loading…</div>
        ) : shares.length === 0 ? (
          <div className={styles.empty}>No active links yet.</div>
        ) : (
          <ul className={styles.list}>
            {shares.map((share) => (
              <li key={share._id} className={styles.shareRow}>
                <div className={styles.shareInfo}>
                  <span className={styles.shareToken}>{shareUrl(share.token)}</span>
                  <span className={styles.expiry}>Expires {formatExpiry(share.expiresAt)}</span>
                </div>
                <div className={styles.shareBtns}>
                  <button
                    className={`${styles.copyBtn} ${copiedToken === share.token ? styles.copied : ''}`}
                    onClick={() => copyLink(share.token)}
                  >
                    {copiedToken === share.token ? 'Copied!' : 'Copy'}
                  </button>
                  <button
                    className={styles.revokeBtn}
                    onClick={() => revokeLink(share._id)}
                  >
                    Revoke
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
