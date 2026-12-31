'use client'

// app/auth/page.tsx
// Minimal sign-in page for local development.
// Uses Supabase magic-link OTP directly (the API route is Vercel-only).

import { useState } from 'react'
import { createClient } from '@supabase/supabase-js'

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
}

export default function AuthPage() {
  const [email, setEmail]   = useState('')
  const [state, setState]   = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [message, setMessage] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setState('sending')
    const redirectTo = `${window.location.origin}/auth/callback?next=/create`
    const { error } = await getSupabase().auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo },
    })
    if (error) {
      setMessage(error.message)
      setState('error')
    } else {
      setState('sent')
    }
  }

  return (
    <main style={{ maxWidth: 400, margin: '8rem auto', padding: '0 1.5rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '1.5rem', fontWeight: 400, marginBottom: '2rem' }}>Sign in</h1>

      {state === 'sent' ? (
        <p style={{ color: '#1A1814' }}>
          Check your email — a magic link is on its way to <strong>{email}</strong>.
        </p>
      ) : (
        <form onSubmit={handleSubmit}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
            Email address
          </label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            autoFocus
            style={{
              display: 'block', width: '100%', padding: '0.6rem 0.75rem',
              fontSize: '1rem', border: '1px solid #D4CEC0', borderRadius: 4,
              marginBottom: '1rem', boxSizing: 'border-box',
            }}
          />
          <button
            type="submit"
            disabled={state === 'sending'}
            style={{
              background: '#1A1814', color: '#fff', border: 'none',
              padding: '0.6rem 1.5rem', fontSize: '0.875rem', borderRadius: 4,
              cursor: state === 'sending' ? 'not-allowed' : 'pointer',
              opacity: state === 'sending' ? 0.7 : 1,
            }}
          >
            {state === 'sending' ? 'Sending…' : 'Send magic link'}
          </button>
          {state === 'error' && (
            <p style={{ color: '#A85050', marginTop: '0.75rem', fontSize: '0.875rem' }}>{message}</p>
          )}
        </form>
      )}
    </main>
  )
}
