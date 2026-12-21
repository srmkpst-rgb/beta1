import { useState, type FormEvent, type ReactNode, useEffect } from 'react'
import { ArrowRight, LockKeyhole, Globe2 } from 'lucide-react'
import { RULES } from '../shared/config'
import type { Command } from '../shared/validation'
import { Flag } from './ui'
import MapBoard from './Map'
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Sovereign': '1' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error || 'Request failed')
  return data
}
function Gate({ children }: { children: ReactNode }) {
  return (
    <div className="gate">
      <MapBoard />
      <div className="splash">
        <div className="brand">
          <img src="/crest.svg" alt="" />
          <h1>Sovereign</h1>
        </div>
        <div className="eyebrow">
          <span />
          The Meridian Atlas
          <span />
        </div>
      </div>
      <div className="scroll">
        <div className="gatePanel">{children}</div>
      </div>
    </div>
  )
}
export function Auth({ refresh }: { refresh: () => void }) {
  const [register, set] = useState(location.pathname === '/register')
  const [setup, config] = useState({ open: true, invite: false })
  const [error, fail] = useState(''),
    [busy, wait] = useState(false)
  useEffect(() => {
    api<typeof setup>('setup')
      .then(config)
      .catch(() => fail('Server unavailable. Reload to retry.'))
  }, [])
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    wait(true)
    fail('')
    try {
      const data = Object.fromEntries([...new FormData(e.currentTarget)].filter(([, v]) => v))
      await api(register ? 'register' : 'login', data)
      refresh()
    } catch (e) {
      fail((e as Error).message)
    } finally {
      wait(false)
    }
  }
  return (
    <Gate>
      <div className="eyebrow">
        <Globe2 size={16} /> Persistent world
      </div>
      <h2>{register ? 'Create account' : 'Welcome back'}</h2>
      <p>
        {register
          ? 'One player, one country. Your choices persist while you’re away.'
          : 'Sign in to govern your country.'}
      </p>
      <form onSubmit={submit} key={String(register)}>
        <label>
          Username
          <input
            autoComplete="username"
            name="username"
            pattern="[A-Za-z0-9_\-]{3,24}"
            title="3–24 letters, numbers, hyphens or underscores"
            required
            placeholder="Your username"
          />
        </label>
        {register && (
          <label>
            Display name · optional
            <input name="display" minLength={2} maxLength={24} placeholder="Shown in your account" />
          </label>
        )}
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={register ? 'new-password' : 'current-password'}
            required
            minLength={8}
            maxLength={128}
            placeholder="At least 8 characters"
          />
        </label>
        {register && setup.invite && (
          <label>
            Invitation code
            <input name="invite" type="password" required autoComplete="off" />
          </label>
        )}
        {register && (
          <details>
            <summary>
              <LockKeyhole size={13} /> World administrator setup
            </summary>
            <label>
              Setup code
              <input name="adminCode" type="password" autoComplete="off" />
            </label>
          </details>
        )}
        {error && (
          <p role="alert" className="bad">
            {error}
          </p>
        )}
        <button className="primary wide" disabled={busy || (register && !setup.open)}>
          {register ? 'Register' : 'Enter world'} <ArrowRight size={18} />
        </button>
      </form>
      <button
        className="link wide"
        onClick={() => {
          set(!register)
          fail('')
        }}
        disabled={!register && !setup.open}
      >
        {register
          ? 'Already registered? Sign in'
          : setup.open
            ? 'New here? Create account'
            : 'Registration closed'}
      </button>
    </Gate>
  )
}
export function Found({
  send,
  pending,
  logout,
}: {
  send: (a: Command) => Promise<boolean>
  pending: boolean
  logout: () => void
}) {
  const [color, choose] = useState(RULES.colors[0]),
    [flag, select] = useState(0)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    void send({
      type: 'create',
      color,
      flag,
      name: String(d.get('name')),
      tag: String(d.get('tag')).toUpperCase(),
      capital: String(d.get('capital')),
    })
  }
  return (
    <Gate>
      <Flag n={{ flag, color }} big />
      <h2>Create your country</h2>
      <p>Receive three connected provinces, a capital and 12 hours of protection.</p>
      <form onSubmit={submit}>
        <div className="line">
          <label style={{ flex: 3 }}>
            Country name
            <input name="name" placeholder="Aurelian League" required minLength={3} maxLength={24} />
          </label>
          <label style={{ flex: 1 }}>
            Tag
            <input
              name="tag"
              placeholder="AUR"
              pattern="[a-zA-Z]{2,4}"
              maxLength={4}
              style={{ textTransform: 'uppercase' }}
              required
            />
          </label>
        </div>
        <label>
          Capital name
          <input name="capital" placeholder="Highmere" required minLength={2} maxLength={24} />
        </label>
        <small>National color</small>
        <div className="swatches">
          {RULES.colors.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={'Color ' + c}
              className={color === c ? 'chosen' : ''}
              onClick={() => choose(c)}
            >
              <span style={{ background: c }} />
            </button>
          ))}
        </div>
        <small>Emblem</small>
        <div className="swatches">
          {RULES.flags.map((f, i) => (
            <button
              type="button"
              key={f}
              aria-label={f}
              className={i === flag ? 'chosen' : ''}
              onClick={() => select(i)}
            >
              <Flag n={{ flag: i, color }} />
            </button>
          ))}
        </div>
        <button className="primary wide" disabled={pending}>
          Create country <ArrowRight size={18} />
        </button>
      </form>
      <button className="link wide" onClick={logout}>
        Sign out
      </button>
    </Gate>
  )
}
