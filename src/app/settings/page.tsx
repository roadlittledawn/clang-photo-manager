'use client'

import { useEffect, useState } from 'react'
import TopBar from '@/components/layout/TopBar'
import { authFetch } from '@/lib/auth/client'
import styles from './page.module.css'

interface SettingsData {
  s3: { region: string | null; bucket: string | null; hasKey: boolean; hasSecret: boolean }
  ai: { hasKey: boolean }
  db: { uri: string | null }
  account: { email: string; name: string; roles: string[]; authBaseUrl: string }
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

  useEffect(() => {
    authFetch('/api/settings')
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .finally(() => setLoading(false))
  }, [])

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
                  <span className={styles.value}>{data.account.email}</span>
                </div>
                <div className={styles.row}>
                  <span className={styles.label}>Name</span>
                  <span className={styles.value}>{data.account.name}</span>
                </div>
                <div className={styles.row}>
                  <span className={styles.label}>Roles</span>
                  <span className={styles.value}>
                    {data.account.roles.length ? data.account.roles.join(', ') : <em>none</em>}
                  </span>
                </div>
              </div>
              <p className={styles.hint}>
                Sign-in is handled by clang-auth at{' '}
                <a className={styles.link} href={data.account.authBaseUrl}>{data.account.authBaseUrl.replace(/^https?:\/\//, '')}</a>.
                For a new password, run <code>clang-auth user reset &lt;email&gt;</code>. Sign out from the menu under your name in the top bar.
              </p>
            </section>

          </div>
        )}
      </div>
    </>
  )
}
