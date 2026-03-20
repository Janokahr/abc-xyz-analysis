import { useEffect } from 'react'
import {
  useIsAuthenticated,
  useMsal,
  AuthenticatedTemplate,
  UnauthenticatedTemplate,
} from '@azure/msal-react'
import { InteractionStatus } from '@azure/msal-browser'
import { loginRequest } from '../lib/authConfig'
import { saveUserName } from '../lib/forecastVersions'

// ── Sync AD display name → localStorage so ForecastEditor picks it up ─────────
function useAutoSaveUserName() {
  const { accounts } = useMsal()
  useEffect(() => {
    const name = accounts[0]?.name ?? accounts[0]?.username ?? ''
    if (name) saveUserName(name)
  }, [accounts])
}

// ── Login screen ──────────────────────────────────────────────────────────────
function LoginPage() {
  const { instance, inProgress } = useMsal()
  const loading = inProgress !== InteractionStatus.None

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      height: '100vh', gap: 24, background: 'var(--bg)',
    }}>
      {/* Logo / title */}
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 40, marginBottom: 8 }}>📦</div>
        <div style={{ fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>ABC×XYZ</div>
        <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 4 }}>
          Inventory Classification &amp; Demand Planning
        </div>
      </div>

      {/* Sign-in card */}
      <div style={{
        background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12,
        padding: '32px 40px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20,
        minWidth: 320, boxShadow: '0 4px 24px rgba(0,0,0,0.08)',
      }}>
        <div style={{ fontSize: 14, color: 'var(--text)', fontWeight: 600 }}>
          Sign in to continue
        </div>
        <div style={{ fontSize: 12, color: 'var(--muted)', textAlign: 'center', lineHeight: 1.6 }}>
          Use your Wolf Group Microsoft account.<br />
          No data is sent to external servers.
        </div>

        <button
          onClick={() => instance.loginRedirect(loginRequest)}
          disabled={loading}
          style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 24px', borderRadius: 7, border: '1px solid var(--border)',
            background: loading ? 'var(--surface2)' : '#0078d4',
            color: loading ? 'var(--muted)' : '#fff',
            fontSize: 13, fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer',
            fontFamily: 'inherit', transition: 'background 0.15s',
            width: '100%', justifyContent: 'center',
          }}
        >
          {/* Microsoft "flag" icon */}
          <svg width="18" height="18" viewBox="0 0 21 21" fill="none">
            <rect x="1"  y="1"  width="9" height="9" fill="#f25022"/>
            <rect x="11" y="1"  width="9" height="9" fill="#7fba00"/>
            <rect x="1"  y="11" width="9" height="9" fill="#00a4ef"/>
            <rect x="11" y="11" width="9" height="9" fill="#ffb900"/>
          </svg>
          {loading ? 'Redirecting…' : 'Sign in with Microsoft'}
        </button>
      </div>

      <div style={{ fontSize: 11, color: 'var(--muted)' }}>Wolf Group internal use only</div>
    </div>
  )
}

// ── AuthGuard — wraps the whole app ──────────────────────────────────────────
export function AuthGuard({ children }: { children: React.ReactNode }) {
  useAutoSaveUserName()
  useIsAuthenticated() // triggers re-render on auth state change

  return (
    <>
      <AuthenticatedTemplate>{children}</AuthenticatedTemplate>
      <UnauthenticatedTemplate><LoginPage /></UnauthenticatedTemplate>
    </>
  )
}

// ── Hook: current user info ───────────────────────────────────────────────────
export function useCurrentUser() {
  const { accounts } = useMsal()
  const account = accounts[0]
  return {
    name:  account?.name ?? account?.username ?? 'Unknown',
    email: account?.username ?? '',
  }
}
