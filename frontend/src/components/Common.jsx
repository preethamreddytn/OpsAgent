import { AlertCircle, Check, ChevronRight, Clock3, LoaderCircle, Minus, ShieldAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatDate, formatIncidentStatus, formatLabel, isHistoricalNoActionRecommended, severityColor } from '../lib/utils'

const statusStyles = {
  resolved: 'success',
  investigating: 'active',
  awaiting_approval: 'pending',
  rejected: 'danger',
  safety_blocked: 'danger',
  manual_intervention: 'warning',
  unresolved: 'warning',
  no_action_required: 'no-action',
  historical_no_action_recommended: 'neutral',
}

export function StatusBadge({ status }) {
  const value = status || 'unknown'
  const label = value === 'historical_no_action_recommended' ? 'Historical No Action Recommended' : formatIncidentStatus(value)
  return <span className={`badge ${statusStyles[value] || 'neutral'}`}><span className="badge-dot" />{label}</span>
}

export function IncidentStatusBadges({ incident }) {
  const historicalNoAction = isHistoricalNoActionRecommended(incident)
  return (
    <span className="status-badges">
      <StatusBadge status={incident?.incident_status} />
      {historicalNoAction && <StatusBadge status="historical_no_action_recommended" />}
    </span>
  )
}

export function SeverityBadge({ severity }) {
  const value = severityColor(severity)
  return <span className={`severity ${value}`}><span className="severity-dot" />{formatLabel(severity)}</span>
}

export function StatCard({ label, value, note, icon: Icon, accent = 'blue' }) {
  return (
    <section className="stat-card">
      <div className="stat-top"><span>{label}</span><span className={`stat-icon ${accent}`}><Icon size={17} /></span></div>
      <div className="stat-value">{value ?? '—'}</div>
      {note && <div className="stat-note">{note}</div>}
    </section>
  )
}

export function LoadingState({ label = 'Loading incident data…' }) {
  return <div className="state-card"><LoaderCircle className="spin" size={21} /><span>{label}</span></div>
}

export function ErrorState({ message, onRetry }) {
  return <div className="state-card error-state"><AlertCircle size={20} /><div><strong>Could not load data</strong><p>{message}</p>{onRetry && <button className="button button-secondary button-small" onClick={onRetry}>Try again</button>}</div></div>
}

export function EmptyState({ title = 'No incidents yet', message = 'Incidents will appear here when the backend records an alert.', icon: Icon = Clock3 }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={20} /></span><strong>{title}</strong><p>{message}</p></div>
}

export function IncidentTable({ incidents = [], compact = false }) {
  if (!incidents.length) return <EmptyState />
  return (
    <div className="table-scroll">
      <table className={`data-table${compact ? ' compact-table' : ''}`}>
        <thead><tr><th>Alert</th><th>Service</th><th>Severity</th><th>Status</th>{!compact && <><th>Confidence</th><th>Retries</th></>}<th>Created</th><th aria-label="View" /></tr></thead>
        <tbody>
          {incidents.map((incident) => (
            <tr key={incident.thread_id}>
              <td><Link className="table-primary" to={`/incidents/${encodeURIComponent(incident.thread_id || '')}`}>{incident.alert_name || 'Unnamed alert'}<small>{incident.thread_id || 'No thread ID'}</small></Link></td>
              <td>{incident.service || '—'}</td>
              <td><SeverityBadge severity={incident.severity} /></td>
              <td><IncidentStatusBadges incident={incident} /></td>
              {!compact && <><td>{incident.confidence == null ? '—' : `${Math.round((incident.confidence <= 1 ? incident.confidence : incident.confidence / 100) * 100)}%`}</td><td>{incident.retry_count ?? 0}</td></>}
              <td className="nowrap">{formatDate(incident.created_at)}</td>
              <td><Link aria-label={`View ${incident.alert_name || 'incident'}`} className="row-arrow" to={`/incidents/${encodeURIComponent(incident.thread_id || '')}`}><ChevronRight size={16} /></Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function KeyValue({ label, value, monospace = false }) {
  return <div className="kv-item"><span>{label}</span><strong className={monospace ? 'mono' : ''}>{value ?? '—'}</strong></div>
}

export function ResultIcon({ success }) {
  if (success === true) return <Check size={16} className="result-good" />
  if (success === false) return <ShieldAlert size={16} className="result-bad" />
  return <Minus size={16} className="muted-icon" />
}
