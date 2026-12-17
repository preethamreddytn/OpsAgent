import { Activity, BarChart3, ClipboardCheck, LayoutDashboard, ListChecks, ShieldCheck } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const links = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/incidents', label: 'Incidents', icon: ListChecks },
  { to: '/approvals', label: 'Approvals', icon: ClipboardCheck },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
]

export default function Sidebar({ online }) {
  return (
    <aside className="sidebar">
      <NavLink to="/" className="brand">
        <span className="brand-mark"><ShieldCheck size={19} /></span>
        <span><strong>OpsAgent</strong><small>OPERATIONS</small></span>
      </NavLink>
      <div className="nav-label">WORKSPACE</div>
      <nav className="nav-list" aria-label="Main navigation">
        {links.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            <Icon size={17} strokeWidth={1.8} /><span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="agent-state">
          <span className={`presence-dot ${online ? 'online' : 'offline'}`} />
          <span className="agent-state-copy"><strong>Agent {online ? 'online' : 'offline'}</strong><small>{online ? 'API connected' : 'API unavailable'}</small></span>
          <Activity size={16} className={online ? 'online-icon' : 'muted-icon'} />
        </div>
        <div className="sidebar-footnote">Local development environment</div>
      </div>
    </aside>
  )
}
