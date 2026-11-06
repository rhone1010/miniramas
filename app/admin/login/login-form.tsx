'use client'

import { useState, FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ADMIN_HOME } from '@/lib/admin/paths'

const GOOGLE_ERRORS: Record<string, string> = {
  not_authorized: 'That Google account is not authorized for the Admin.',
  google_cancelled: 'Google sign-in was cancelled.',
  too_many_attempts: 'Too many attempts. Try again in 15 minutes.',
  google_unavailable: 'Google sign-in is not available right now.',
}
const GENERIC_GOOGLE_ERROR = 'Google sign-in could not be completed. Try again.'

export default function AdminLoginForm({ google, password: passwordEnabled, initialError }: { google: boolean; password: boolean; initialError: string | null }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(initialError ? (GOOGLE_ERRORS[initialError] ?? GENERIC_GOOGLE_ERROR) : null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/auth/login', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ password }),
      })
      if (!res.ok) {
        setError(res.status === 401 ? 'Incorrect password.' : res.status === 403 ? 'Password sign-in is turned off.' : 'Login failed.')
        return
      }
      router.push(ADMIN_HOME)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;1,400&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400&display=swap"
      />
      <div className="login-shell">
        <form className="login-card" onSubmit={onSubmit}>
          <div className="login-logo">
            Liten <em>&amp; Co</em>
            <span className="login-suffix">Admin</span>
          </div>
          <p className="login-sub">Sign in to open the control panel.</p>

          {google && (
            <a className="login-google" href="/api/admin/auth/google/start">
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
                <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/>
                <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/>
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.8 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
              </svg>
              Sign in with Google
            </a>
          )}

          {google && passwordEnabled && <div className="login-or">Emergency password sign-in</div>}

          {passwordEnabled && (
            <>
              <label className="login-label" htmlFor="pw">Password</label>
              <input
                id="pw"
                className="login-input"
                type="password"
                autoComplete="current-password"
                autoFocus={!google}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
              />
            </>
          )}

          {error && <div className="login-error">{error}</div>}

          {passwordEnabled && (
            <button className="login-btn" type="submit" disabled={submitting || !password}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>
          )}
        </form>
      </div>
      <style jsx global>{`
        /* Dark values for the site tokens this page uses: the Admin theme choice (or the system setting) decides. */
        @media (prefers-color-scheme: dark) {
          :root:not([data-theme="light"]) { --bg:#141210; --surface:#1c1917; --surface-2:#221f1b; --border:#322d28; --border-strong:#4a423a; --ink:#f1ebe2; --ink-2:#c6bdb0; --ink-3:#a0968a; --accent:#c46a6a; --danger:#ff8f87; --danger-soft:#3a1815; color-scheme: dark; }
        }
        :root[data-theme="dark"] { --bg:#141210; --surface:#1c1917; --surface-2:#221f1b; --border:#322d28; --border-strong:#4a423a; --ink:#f1ebe2; --ink-2:#c6bdb0; --ink-3:#a0968a; --accent:#c46a6a; --danger:#ff8f87; --danger-soft:#3a1815; color-scheme: dark; }
        body {
          background: var(--bg);
          font-family: var(--sans);
          color: var(--ink);
        }
        .login-shell {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
        }
        .login-card {
          width: 100%;
          max-width: 380px;
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 8px;
          padding: 32px;
          box-shadow: 0 4px 14px -6px rgba(26, 24, 20, 0.1);
        }
        .login-logo {
          font-family: var(--serif);
          font-size: 28px;
          color: var(--ink);
          margin-bottom: 4px;
          display: flex;
          align-items: baseline;
          gap: 12px;
        }
        .login-logo em {
          font-style: italic;
          color: var(--accent);
        }
        .login-suffix {
          font-family: var(--sans);
          font-size: 11px;
          color: var(--ink-3);
          letter-spacing: 0.08em;
          text-transform: uppercase;
          padding-left: 12px;
          border-left: 1px solid var(--border);
        }
        .login-sub {
          font-size: 13px;
          color: var(--ink-2);
          margin-bottom: 20px;
        }
        .login-label {
          display: block;
          font-size: 10px;
          font-weight: 600;
          color: var(--ink-3);
          letter-spacing: 0.1em;
          text-transform: uppercase;
          margin-bottom: 6px;
        }
        .login-input {
          width: 100%;
          padding: 10px 12px;
          background: var(--surface);
          border: 1px solid var(--border-strong);
          border-radius: 4px;
          color: var(--ink);
          font-size: 14px;
          font-family: var(--sans);
          transition: border-color 0.15s;
        }
        .login-input:focus {
          outline: none;
          border-color: var(--accent);
        }
        .login-input:disabled {
          background: var(--surface-2);
          cursor: not-allowed;
        }
        .login-error {
          margin-top: 12px;
          padding: 8px 10px;
          background: var(--danger-soft);
          border: 1px solid var(--danger);
          border-radius: 4px;
          color: var(--danger);
          font-size: 12px;
        }
        .login-btn {
          width: 100%;
          margin-top: 18px;
          padding: 11px;
          background: var(--ink);
          color: var(--bg);
          border: none;
          border-radius: 6px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          font-family: var(--sans);
          letter-spacing: 0.02em;
          transition: background 0.15s;
        }
        .login-btn:hover:not(:disabled) {
          background: var(--ink-2);
        }
        .login-google {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          width: 100%;
          padding: 12px;
          background: #fff;
          color: #1f1f1f;
          border: 1px solid var(--border-strong);
          border-radius: 6px;
          font-size: 14px;
          font-weight: 600;
          text-decoration: none;
          font-family: var(--sans);
        }
        .login-google:hover { background: var(--surface-2); }
        .login-or {
          margin: 18px 0 12px;
          font-size: 10px;
          font-weight: 600;
          color: var(--ink-3);
          letter-spacing: 0.1em;
          text-transform: uppercase;
          text-align: center;
        }
        .login-btn:disabled {
          background: var(--surface-2);
          color: var(--ink-3);
          cursor: not-allowed;
        }
      `}</style>
    </>
  )
}
