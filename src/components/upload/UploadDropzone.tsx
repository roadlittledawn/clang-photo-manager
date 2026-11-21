'use client'

import { useCallback, useRef, useState } from 'react'
import { sha256File } from '@/lib/hash'
import DuplicateWarning, { ExistingPhotoInfo } from './DuplicateWarning'
import styles from './UploadDropzone.module.css'
import { authFetch } from '@/lib/auth/client'

type FileStatus =
  | 'queued'
  | 'hashing'
  | 'checking'
  | 'duplicate'
  | 'uploading'
  | 'processing'
  | 'done'
  | 'skipped'
  | 'error'

interface UploadItem {
  id: string
  file: File
  status: FileStatus
  progress: number
  sha256?: string
  existingPhoto?: ExistingPhotoInfo
  error?: string
}

const STATUS_LABEL: Record<FileStatus, string> = {
  queued: 'Queued',
  hashing: 'Hashing…',
  checking: 'Checking…',
  duplicate: 'Duplicate',
  uploading: 'Uploading',
  processing: 'Processing…',
  done: 'Done',
  skipped: 'Skipped',
  error: 'Error',
}

function uid() {
  return Math.random().toString(36).slice(2)
}

export default function UploadDropzone() {
  const [items, setItems] = useState<UploadItem[]>([])
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)

  // Per-file duplicate resolvers: fileId → resolve(keepBoth: boolean)
  const dupResolvers = useRef<Map<string, (keepBoth: boolean) => void>>(new Map())

  function update(id: string, patch: Partial<UploadItem>) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    )
  }

  // Upload a file through the full pipeline
  async function processItem(item: UploadItem) {
    const { id, file } = item

    // 1. Hash
    update(id, { status: 'hashing' })
    let hash: string
    try {
      hash = await sha256File(file)
    } catch {
      update(id, { status: 'error', error: 'Hashing failed' })
      return
    }
    update(id, { sha256: hash })

    // 2. Check duplicate
    update(id, { status: 'checking' })
    let isDuplicate = false
    let existingPhoto: ExistingPhotoInfo | undefined

    try {
      const res = await authFetch('/api/photos/check-duplicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sha256: hash }),
      })
      const data = await res.json()
      if (data.exists) {
        isDuplicate = true
        existingPhoto = data.photo
      }
    } catch {
      update(id, { status: 'error', error: 'Duplicate check failed' })
      return
    }

    if (isDuplicate && existingPhoto) {
      update(id, { status: 'duplicate', existingPhoto })

      // Wait for user decision via modal
      const keepBoth = await new Promise<boolean>((resolve) => {
        dupResolvers.current.set(id, resolve)
      })

      if (!keepBoth) {
        update(id, { status: 'skipped' })
        return
      }
    }

    // 3. Get presigned URL
    let uploadUrl: string
    let s3Key: string
    try {
      const res = await authFetch('/api/photos/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          sha256: hash,
        }),
      })
      const data = await res.json()
      uploadUrl = data.uploadUrl
      s3Key = data.s3Key
    } catch {
      update(id, { status: 'error', error: 'Could not get upload URL' })
      return
    }

    // 4. PUT to S3 with XHR progress tracking
    update(id, { status: 'uploading', progress: 0 })
    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', uploadUrl)
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            update(id, { progress: Math.round((e.loaded / e.total) * 100) })
          }
        }
        xhr.onload = () => (xhr.status < 400 ? resolve() : reject(new Error(`S3 ${xhr.status}`)))
        xhr.onerror = () => reject(new Error('Network error'))
        xhr.send(file)
      })
    } catch (err) {
      update(id, { status: 'error', error: err instanceof Error ? err.message : 'Upload failed' })
      return
    }

    // 5. Register in DB (triggers background EXIF + thumbnail jobs)
    update(id, { status: 'processing', progress: 100 })
    try {
      await authFetch('/api/photos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          s3Key,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          sha256: hash,
          sizeBytes: file.size,
        }),
      })
    } catch {
      update(id, { status: 'error', error: 'Failed to save photo' })
      return
    }

    update(id, { status: 'done' })
  }

  function enqueue(files: File[]) {
    if (!files.length) return
    const newItems: UploadItem[] = files.map((file) => ({
      id: uid(),
      file,
      status: 'queued',
      progress: 0,
    }))
    setItems((prev) => [...prev, ...newItems])
    // Process sequentially
    newItems.reduce(
      (chain, item) => chain.then(() => processItem(item)),
      Promise.resolve()
    )
  }

  function filesFromEvent(e: React.DragEvent): File[] {
    const files: File[] = []
    if (e.dataTransfer.items) {
      for (const item of Array.from(e.dataTransfer.items)) {
        if (item.kind === 'file') {
          const f = item.getAsFile()
          if (f) files.push(f)
        }
      }
    } else {
      files.push(...Array.from(e.dataTransfer.files))
    }
    return files
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    enqueue(filesFromEvent(e))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setDragging(true) }
  const onDragLeave = () => setDragging(false)

  function onInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (e.target.files) enqueue(Array.from(e.target.files))
    e.target.value = ''
  }

  // The first item currently waiting for a duplicate decision
  const pendingDup = items.find((i) => i.status === 'duplicate')

  return (
    <>
      {pendingDup?.existingPhoto && (
        <DuplicateWarning
          incomingFile={pendingDup.file}
          existingPhoto={pendingDup.existingPhoto}
          onSkip={() => {
            dupResolvers.current.get(pendingDup.id)?.(false)
            dupResolvers.current.delete(pendingDup.id)
          }}
          onKeepBoth={() => {
            dupResolvers.current.get(pendingDup.id)?.(true)
            dupResolvers.current.delete(pendingDup.id)
          }}
        />
      )}

      <div
        className={`${styles.dropzone} ${dragging ? styles.dragging : ''}`}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
      >
        <div className={styles.dropzoneIcon}>⬆</div>
        <div className={styles.dropzoneText}>Drop photos or folders here</div>
        <div className={styles.dropzoneHint}>JPEG, HEIC, RAW (CR2 / CR3 / NEF / ARW)</div>
        <div className={styles.pickerRow}>
          <button className={styles.pickerBtn} onClick={() => fileInputRef.current?.click()}>
            Choose Files
          </button>
          <button className={styles.pickerBtn} onClick={() => folderInputRef.current?.click()}>
            Choose Folder
          </button>
        </div>
      </div>

      {/* Hidden file inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/heic,image/heif,image/x-canon-cr2,image/x-canon-cr3,image/x-nikon-nef,image/x-sony-arw,image/tiff"
        style={{ display: 'none' }}
        onChange={onInputChange}
      />
      <input
        ref={folderInputRef}
        type="file"
        // @ts-expect-error — webkitdirectory is not in standard TS types
        webkitdirectory=""
        multiple
        style={{ display: 'none' }}
        onChange={onInputChange}
      />

      {items.length > 0 && (
        <div className={styles.fileList}>
          {items.map((item) => (
            <div key={item.id} className={styles.fileRow}>
              <div className={styles.fileInfo}>
                <div className={styles.fileName}>{item.file.name}</div>
                {item.status === 'uploading' && (
                  <div className={styles.progressBar}>
                    <div
                      className={styles.progressFill}
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                )}
              </div>
              <div className={`${styles.statusBadge} ${styles[item.status]}`}>
                {item.status === 'uploading'
                  ? `${item.progress}%`
                  : STATUS_LABEL[item.status]}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
