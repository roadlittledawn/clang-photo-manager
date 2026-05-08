'use client'

import { useEffect, useState } from 'react'
import TopBar from '@/components/layout/TopBar'
import styles from './page.module.css'

interface SettingsData {
  s3: { region: string | null; bucket: string | null; hasKey: boolean; hasSecret: boolean }
  ai: { hasKey: boolean }
  db: { uri: string | null }
  account: { email: string | null; passwordFromDb: boolean }
}

function StatusBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className={ok ? styles.badgeOk : styles.badgeMissing}>
      {ok ? '✓' : '✗'} {label}
    </span>
  )
}

export default function SettingsPage() {
  const [data, setData] = useState<SettingsData | null>(null)
  const [loading, setLoading] = useState(true)

  // Password form
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw]         = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwSaving, setPwSaving]   = useState(false)
  const [pwError, setPwError]     = useState<string | null>(null)
  const [pwSuccess, setPwSuccess] = useState(false)

  useEffect(() => {
    fetch('/api/settings')
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false))
  }, [])

  async function handlePasswordChange(e: React.FormEvent) {
    e.preventDefault()
    setPwError(null)
    setPwSuccess(false)

    if (newPw !== confirmPw) { setPwError('New passwords do not match'); return }
    if (newPw.length < 8)    { setPwError('Password must be at least 8 characters'); return }

    setPwSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: currentPw, newPassword: newPw }),
      })
      const json = await res.json()
      if (!res.ok) { setPwError(json.error ?? 'Failed to update password'); return }
      setPwSuccess(true)
      setCurrentPw(''); setNewPw(''); setConfirmPw('')
      // Refresh to show "password from DB" status
      fetch('/api/settings').then((r) => r.json()).then(setData)
    } finally {
      setPwSaving(false)
    }
  }

  return (
    <>
      <TopBar />
      <div className={styles.page}>
        <h1 className={styles.pageTitle}>Settings</h1>

        {loading ? (
          <div className={styles.loading}>Loading…</div>
        ) : !data ? (
          <div className={styles.loading}>Failed to load settings.</div>
        ) : (
          <div className={styles.sections}>

            {/* AWS S3 */}
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>AWS S3</h2>
              <div className={styles.grid}>
                <div className={styles.row}>
                  <span className={styles.label}>Region</span>
                  <span className={styles.value}>{data.s3.region ?? <em>not set</em>}</span>
                </div>
                <div className={styles.row}>
                  <span className={styles.label}>Bucket</span>
                  <span className={styles.value}>{data.s3.bucket ?? <em>not set</em>}</span>
                </div>
                <div className={styles.row}>
                  <span className={styles.label}>Access Key</span>
                  <StatusBadge ok={data.s3.hasKey} label={data.s3.hasKey ? 'Set' : 'Missing'} />
                </div>
                <div className={styles.row}>
                  <span className={styles.label}>Secret Key</span>
                  <StatusBadge ok={data.s3.hasSecret} label={data.s3.hasSecret ? 'Set' : 'Missing'} />
                </div>
              </div>
              <p className={styles.hint}>Configure via environment variables: <code>AWS_REGION</code>, <code>AWS_S3_BUCKET</code>, <code>AWS_ACCESS_KEY_ID</code>, <code>AWS_SECRET_ACCESS_KEY</code></p>
            </section>

            {/* AI */}
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>AI (Claude)</h2>
              <div className={styles.grid}>
                <div className={styles.row}>
                  <span className={styles.label}>Anthropic API Key</span>
                  <StatusBadge ok={data.ai.hasKey} label={data.ai.hasKey ? 'Set' : 'Missing'} />
                </div>
              </div>
              <p className={styles.hint}>Configure via <code>ANTHROPIC_API_KEY</code> environment variable. Used for auto-tagging on upload and natural language search.</p>
            </section>

            {/* Database */}
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Database</h2>
              <div className={styles.grid}>
                <div className={styles.row}>
                  <span className={styles.label}>MongoDB URI</span>
                  <span className={styles.value}>{data.db.uri ?? <em>not set</em>}</span>
                </div>
              </div>
              <p className={styles.hint}>Configure via <code>MONGODB_URI</code> environment variable.</p>
            </section>

            {/* Account */}
            <section className={styles.section}>
              <h2 className={styles.sectionTitle}>Account</h2>
              <div className={styles.grid}>
                <div className={styles.row}>
                  <span className={styles.label}>Email</span>
                  <span className={styles.value}>{data.account.email ?? <em>not set</em>}</span>
                </div>
                <div className={styles.row}>
                  <span className={styles.label}>Password source</span>
                  <span className={styles.value}>
                    {data.account.passwordFromDb ? 'Database (changed via settings)' : 'Environment variable'}
                  </span>
                </div>
              </div>

              <h3 className={styles.subTitle}>Change password</h3>
              <form className={styles.pwForm} onSubmit={handlePasswordChange}>
                <label className={styles.fieldLabel}>
                  Current password
                  <input
                    type="password"
                    className={styles.input}
                    value={currentPw}
                    onChange={(e) => setCurrentPw(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </label>
                <label className={styles.fieldLabel}>
                  New password
                  <input
                    type="password"
                    className={styles.input}
                    value={newPw}
                    onChange={(e) => setNewPw(e.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    required
                  />
                </label>
                <label className={styles.fieldLabel}>
                  Confirm new password
                  <input
                    type="password"
                    className={styles.input}
                    value={confirmPw}
                    onChange={(e) => setConfirmPw(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </label>
                {pwError   && <p className={styles.error}>{pwError}</p>}
                {pwSuccess && <p className={styles.success}>Password updated successfully.</p>}
                <button type="submit" className={styles.saveBtn} disabled={pwSaving}>
                  {pwSaving ? 'Saving…' : 'Update password'}
                </button>
              </form>
            </section>

          </div>
        )}
      </div>
    </>
  )
}
