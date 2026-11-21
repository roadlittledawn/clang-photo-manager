'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './TagEditor.module.css'
import { authFetch } from '@/lib/auth/client'

interface Tag {
  name: string
  slug: string
  source: 'ai' | 'manual'
  confidence?: number
}

interface AllTag { slug: string; name: string }

interface Props {
  photoId: string
  tags: Tag[]
  onTagsChange: (tags: Tag[]) => void
}

export default function TagEditor({ photoId, tags, onTagsChange }: Props) {
  const [input, setInput] = useState('')
  const [allTags, setAllTags] = useState<AllTag[]>([])
  const [focusedIdx, setFocusedIdx] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    authFetch('/api/tags')
      .then((r) => r.json())
      .then((d) => setAllTags(d.tags ?? []))
  }, [])

  const suggestions = input.trim()
    ? allTags.filter(
        (t) =>
          t.name.toLowerCase().includes(input.toLowerCase()) &&
          !tags.some((existing) => existing.slug === t.slug)
      ).slice(0, 8)
    : []

  async function addTag(name: string) {
    const trimmed = name.trim()
    if (!trimmed) return
    const slug = trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (tags.some((t) => t.slug === slug)) return

    const res = await authFetch(`/api/photos/${photoId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addTag: trimmed }),
    })
    if (res.ok) {
      const data = await res.json()
      onTagsChange(data.tags)
    }
    setInput('')
    setFocusedIdx(-1)
  }

  async function removeTag(slug: string) {
    const res = await authFetch(`/api/photos/${photoId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ removeTagSlug: slug }),
    })
    if (res.ok) {
      const data = await res.json()
      onTagsChange(data.tags)
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setFocusedIdx((i) => Math.min(i + 1, suggestions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setFocusedIdx((i) => Math.max(i - 1, -1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (focusedIdx >= 0 && suggestions[focusedIdx]) {
        addTag(suggestions[focusedIdx].name)
      } else {
        addTag(input)
      }
    } else if (e.key === 'Escape') {
      setInput('')
      setFocusedIdx(-1)
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.pills}>
        {tags.map((tag) => (
          <span key={tag.slug} className={`${styles.pill} ${styles[tag.source]}`}>
            {tag.name}
            <button
              className={styles.removeBtn}
              onClick={() => removeTag(tag.slug)}
              aria-label={`Remove tag ${tag.name}`}
            >
              ✕
            </button>
          </span>
        ))}
      </div>

      <div className={styles.inputWrap}>
        <input
          ref={inputRef}
          className={styles.input}
          placeholder="Add tag…"
          value={input}
          onChange={(e) => { setInput(e.target.value); setFocusedIdx(-1) }}
          onKeyDown={onKeyDown}
          onBlur={() => setTimeout(() => { setInput(''); setFocusedIdx(-1) }, 150)}
        />
        {suggestions.length > 0 && (
          <div className={styles.suggestions}>
            {suggestions.map((s, i) => (
              <button
                key={s.slug}
                className={`${styles.suggestion} ${i === focusedIdx ? styles.focused : ''}`}
                onMouseDown={() => addTag(s.name)}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
