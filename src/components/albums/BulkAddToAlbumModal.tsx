'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './BulkAddToAlbumModal.module.css'
import { authFetch } from '@/lib/auth/client'

interface AlbumOption {
  _id: string
  name: string
  photoCount: number
}

interface Props {
  photoIds: string[]
  onClose: () => void
  onDone: () => void
}

export default function BulkAddToAlbumModal({ photoIds, onClose, onDone }: Props) {
  const [albums, setAlbums] = useState<AlbumOption[]>([])
  const [loadingAlbums, setLoadingAlbums] = useState(true)
  const [query, setQuery] = useState('')
  const [selectedAlbumId, setSelectedAlbumId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creatingAlbum, setCreatingAlbum] = useState(false)
  const [newAlbumName, setNewAlbumName] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const newAlbumRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    searchRef.current?.focus()
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  useEffect(() => {
    authFetch('/api/albums')
      .then((r) => r.json())
      .then((d) => setAlbums(d.albums ?? []))
      .finally(() => setLoadingAlbums(false))
  }, [])

  function openCreateMode() {
    setNewAlbumName(query)
    setCreatingAlbum(true)
    setError(null)
    setTimeout(() => newAlbumRef.current?.focus(), 0)
  }

  function closeCreateMode() {
    setCreatingAlbum(false)
    setError(null)
    setTimeout(() => searchRef.current?.focus(), 0)
  }

  const filtered = albums.filter((a) =>
    a.name.toLowerCase().includes(query.toLowerCase())
  )

  async function handleConfirm() {
    if (!selectedAlbumId) return
    setSaving(true)
    setError(null)
    try {
      const res = await authFetch(`/api/albums/${selectedAlbumId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addPhotoIds: photoIds }),
      })
      if (!res.ok) throw new Error('Failed to add photos')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setSaving(false)
    }
  }

  async function handleCreateAndAdd() {
    const name = newAlbumName.trim()
    if (!name) return
    setSaving(true)
    setError(null)
    try {
      const createRes = await authFetch('/api/albums', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      })
      const createData = await createRes.json()
      if (!createRes.ok) throw new Error(createData?.error ?? `Failed to create album (${createRes.status})`)
      const { album } = createData

      const addRes = await authFetch(`/api/albums/${album._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ addPhotoIds: photoIds }),
      })
      if (!addRes.ok) {
        const addData = await addRes.json().catch(() => ({}))
        throw new Error(addData?.error ?? `Album created but failed to add photos (${addRes.status})`)
      }
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setSaving(false)
    }
  }

  if (creatingAlbum) {
    return (
      <div className={styles.overlay} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
        <div className={styles.modal}>
          <h2 className={styles.title}>
            Add {photoIds.length} photo{photoIds.length !== 1 ? 's' : ''} to new album
          </h2>

          <div className={styles.createForm}>
            <label className={styles.createLabel}>Album name</label>
            <input
              ref={newAlbumRef}
              className={styles.search}
              placeholder="e.g. Summer 2025"
              value={newAlbumName}
              onChange={(e) => setNewAlbumName(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && newAlbumName.trim()) handleCreateAndAdd() }}
            />
          </div>

          {error && <p className={styles.error}>{error}</p>}

          <div className={styles.actions}>
            <button type="button" className={styles.backBtn} onClick={closeCreateMode} disabled={saving}>
              ← Back
            </button>
            <button type="button" className={styles.cancel} onClick={onClose} disabled={saving}>Cancel</button>
            <button
              type="button"
              className={styles.confirm}
              disabled={!newAlbumName.trim() || saving}
              onClick={handleCreateAndAdd}
            >
              {saving ? 'Creating…' : 'Create & Add'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={styles.overlay} onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={styles.modal}>
        <h2 className={styles.title}>
          Add {photoIds.length} photo{photoIds.length !== 1 ? 's' : ''} to album
        </h2>

        <input
          ref={searchRef}
          className={styles.search}
          placeholder="Search albums…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className={styles.list}>
          {loadingAlbums ? (
            <div className={styles.empty}>Loading…</div>
          ) : filtered.length === 0 ? (
            <div className={styles.empty}>{query ? 'No albums match' : 'No albums yet'}</div>
          ) : (
            filtered.map((album) => (
              <button
                key={album._id}
                className={`${styles.item} ${selectedAlbumId === album._id ? styles.itemSelected : ''}`}
                onClick={() => setSelectedAlbumId(album._id)}
              >
                <span className={styles.albumName}>{album.name}</span>
                <span className={styles.albumCount}>{album.photoCount} photo{album.photoCount !== 1 ? 's' : ''}</span>
              </button>
            ))
          )}
        </div>

        <button type="button" className={styles.newAlbumBtn} onClick={openCreateMode}>
          + New Album
        </button>

        {error && <p className={styles.error}>{error}</p>}

        <div className={styles.actions}>
          <button type="button" className={styles.cancel} onClick={onClose}>Cancel</button>
          <button
            type="button"
            className={styles.confirm}
            disabled={!selectedAlbumId || saving}
            onClick={handleConfirm}
          >
            {saving ? 'Adding…' : 'Add to Album'}
          </button>
        </div>
      </div>
    </div>
  )
}
