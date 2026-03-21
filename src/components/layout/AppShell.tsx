import { useState } from 'react'
import { useMsal } from '@azure/msal-react'
import { useStore } from '../../store/useStore'
import { useCurrentUser } from '../AuthGuard'
import { KPIStrip } from './KPIStrip'
import { FilterBar } from '../FilterBar'
import { MatrixView } from '../MatrixView'
import { ScatterChart } from '../charts/ScatterChart'
import { ParetoChart } from '../charts/ParetoChart'
import { StockCoverageChart } from '../charts/StockCoverageChart'
import { SKUTable } from '../table/SKUTable'
import { DemandPlanning } from '../DemandPlanning'
import { AlertDashboard } from '../AlertDashboard'
import { ActualsRetro } from '../ActualsRetro'
import { WhatIfPanel } from '../WhatIfPanel'
import { PLImpactView } from '../PLImpactView'
import { ImportModal } from '../ImportModal'
import { ThresholdControls } from '../ThresholdControls'
import { SKUDetailPanel } from '../table/SKUDetailPanel'

const DEV_BYPASS = import.meta.env.DEV && !import.meta.env.VITE_AAD_CLIENT_ID

const TABS = [
  { id: 'matrix',   label: '⊞ Matrix' },
  { id: 'scatter',  label: '⊕ Scatter' },
  { id: 'pareto',   label: '▲ Pareto' },
  { id: 'coverage', label: '▬ Coverage' },
  { id: 'table',    label: '☰ Table' },
  { id: 'demand',   label: '📈 Demand Plan' },
  { id: 'retro',    label: '📊 Actuals' },
  { id: 'alerts',   label: '⚠ Alerts' },
  { id: 'whatif',   label: '🔬 What-if' },
  { id: 'pnl',      label: '💰 P&L Impact' },
] as const

// Extracted so useMsal is only called inside MsalProvider
function UserBar() {
  const { instance } = useMsal()
  const currentUser = useCurrentUser()
  return (
    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{ fontSize: 11, color: 'var(--muted)' }} title={currentUser.email}>
        👤 {currentUser.name}
      </span>
      <button
        onClick={() => instance.logoutRedirect({ postLogoutRedirectUri: window.location.href })}
        style={{ fontSize: 11, border: '1px solid var(--border)', borderRadius: 5, padding: '3px 9px', background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontFamily: 'inherit' }}>
        Sign out
      </button>
    </div>
  )
}

export function AppShell() {
  const activeTab = useStore(s => s.activeTab)
  const setActiveTab = useStore(s => s.setActiveTab)
  const isDemoMode = useStore(s => s.isDemoMode)
  const selectedSKU = useStore(s => s.selectedSKU)
  const theme = useStore(s => s.theme)
  const toggleTheme = useStore(s => s.toggleTheme)
  const [showImport, setShowImport] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  const isDark = theme === 'dark'
  const sidebarText = isDark ? '#e2e8f0' : '#0f172a'

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--bg)' }}>
      {/* Sidebar */}
      {sidebarOpen && (
        <div style={{ width: 240, background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: sidebarText, letterSpacing: 0.5 }}>📦 ABC×XYZ</div>
              <div style={{ fontSize: 10, color: 'var(--muted)', marginTop: 2 }}>Inventory Classification</div>
            </div>
            <button onClick={toggleTheme} title={isDark ? 'Switch to light' : 'Switch to dark'}
              style={{ padding: '4px 7px', borderRadius: 5, border: '1px solid var(--border)', background: 'var(--surface2)', color: 'var(--muted)', cursor: 'pointer', fontSize: 13, lineHeight: 1 }}>
              {isDark ? '☀' : '🌙'}
            </button>
          </div>

          {isDemoMode && (
            <div style={{ margin: 12, padding: '6px 10px', background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: 6, fontSize: 10, color: '#d97706' }}>
              Demo mode — sample data
            </div>
          )}

          <nav style={{ padding: '8px 0' }}>
            {TABS.map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                style={{ width: '100%', textAlign: 'left', padding: '8px 20px', border: 'none',
                  background: activeTab === tab.id ? 'var(--accent-muted)' : 'transparent',
                  color: activeTab === tab.id ? 'var(--accent)' : 'var(--muted)',
                  fontSize: 12, cursor: 'pointer',
                  borderLeft: activeTab === tab.id ? '2px solid var(--accent)' : '2px solid transparent',
                  fontFamily: 'inherit' }}>
                {tab.label}
              </button>
            ))}
          </nav>

          <div style={{ padding: '0 12px 12px' }}>
            <button onClick={() => setShowImport(true)}
              style={{ width: '100%', padding: '8px 12px', background: 'var(--accent-muted)', border: '1px solid var(--accent)', borderRadius: 7, color: 'var(--accent)', fontSize: 11, cursor: 'pointer', fontFamily: 'inherit', opacity: 0.9 }}>
              ⬆ Import Data
            </button>
          </div>

          <div style={{ flex: 1, overflowY: 'auto' }}>
            <ThresholdControls />
          </div>
        </div>
      )}

      {/* Main */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {/* Top bar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderBottom: '1px solid var(--border)', background: 'var(--surface)' }}>
          <button onClick={() => setSidebarOpen(o => !o)}
            style={{ padding: '4px 8px', background: 'transparent', border: '1px solid var(--border)', borderRadius: 5, color: 'var(--muted)', cursor: 'pointer', fontSize: 12, fontFamily: 'inherit' }}>
            ☰
          </button>
          <span style={{ fontSize: 12, color: 'var(--muted)' }}>
            {TABS.find(t => t.id === activeTab)?.label}
          </span>
          {DEV_BYPASS
            ? <span style={{ marginLeft: 'auto', fontSize: 10, color: '#d97706', padding: '2px 8px', borderRadius: 4, background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)' }}>Dev mode</span>
            : <UserBar />
          }
        </div>

        <KPIStrip />
        <FilterBar />

        <div style={{ flex: 1, overflow: 'auto', padding: 20, position: 'relative' }}>
          {activeTab === 'matrix'   && <MatrixView />}
          {activeTab === 'scatter'  && <ScatterChart />}
          {activeTab === 'pareto'   && <ParetoChart />}
          {activeTab === 'coverage' && <StockCoverageChart />}
          {activeTab === 'table'    && <SKUTable />}
          {activeTab === 'demand'   && <DemandPlanning />}
          {activeTab === 'retro'    && <ActualsRetro />}
          {activeTab === 'alerts'   && <AlertDashboard />}
          {activeTab === 'whatif'   && <WhatIfPanel />}
          {activeTab === 'pnl'      && <PLImpactView />}
        </div>
      </div>

      {showImport && <ImportModal onClose={() => setShowImport(false)} />}
      {selectedSKU && <SKUDetailPanel />}
    </div>
  )
}
