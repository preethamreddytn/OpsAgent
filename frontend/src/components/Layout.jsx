import { useMemo } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { getAgentHealth } from '../lib/api'
import { usePolling } from '../hooks/usePolling'
import Sidebar from './Sidebar'

const titles = {
  '/': ['Overview', 'Monitor incident activity and agent operations.'],
  '/incidents': ['Incident history', 'Search and review incidents processed by OpsAgent.'],
  '/approvals': ['Pending approvals', 'Review remediation plans before execution.'],
  '/analytics': ['Analytics', 'Operational trends calculated from stored incidents.'],
}

export default function Layout() {
  const { pathname } = useLocation()
  const page = useMemo(() => {
    if (pathname.startsWith('/incidents/')) return ['Incident details', 'Investigation record and remediation history.']
    return titles[pathname] || titles['/']
  }, [pathname])
  const { data: health, error: healthError } = usePolling(getAgentHealth, 10000)
  const online = Boolean(health && !healthError)

  return (
    <div className="app-shell">
      <Sidebar online={online} />
      <main className="main-area">
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark"><span className="brand-glyph">O</span></span><strong>OpsAgent</strong></div>
          <div className="breadcrumb"><span>OpsAgent</span><span className="crumb-sep">/</span><strong>{page[0]}</strong></div>
          <div className="topbar-status"><span className={`presence-dot ${online ? 'online' : 'offline'}`} />{online ? 'System operational' : 'Backend disconnected'}</div>
        </header>
        <div className="page-wrap">
          {healthError && (
            <div className="connection-banner" role="status">
              Backend health check failed. Dashboard data may be unavailable; check the API at the configured VITE_API_URL.
            </div>
          )}
          <div className="page-heading"><div><h1>{page[0]}</h1><p>{page[1]}</p></div></div>
          <Outlet />
        </div>
      </main>
    </div>
  )
}
