import { useCallback, useState } from 'react'
import { Search } from 'lucide-react'
import { getIncidents } from '../lib/api'
import { usePolling } from '../hooks/usePolling'
import { ErrorState, IncidentStatusBadges, LoadingState, SeverityBadge } from '../components/Common'
import { HISTORICAL_NO_ACTION_FILTER, STATUSES, arrayOrEmpty, confidencePercent, formatDate, formatIncidentStatus, isHistoricalNoActionRecommended } from '../lib/utils'
import { Link } from 'react-router-dom'

const PAGE_SIZE = 10

export default function Incidents() {
  const load = useCallback(() => getIncidents(), [])
  const { data, loading, error, refresh } = usePolling(load, 7000)
  const incidents = arrayOrEmpty(data)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [severity, setSeverity] = useState('')
  const [service, setService] = useState('')
  const [sort, setSort] = useState({ key: 'created_at', direction: 'desc' })
  const [page, setPage] = useState(1)

  const services = [...new Set(incidents.map((incident) => incident.service).filter(Boolean))].sort()
  const severities = [...new Set(incidents.map((incident) => incident.severity).filter(Boolean))].sort()
  const filtered = (() => {
    const needle = query.trim().toLowerCase()
    return incidents.filter((incident) => {
      const matchesSearch = !needle || [incident.alert_name, incident.service, incident.thread_id, incident.root_cause]
        .some((value) => String(value || '').toLowerCase().includes(needle))
      return matchesSearch
        && (!status
          || (status === HISTORICAL_NO_ACTION_FILTER
            ? isHistoricalNoActionRecommended(incident)
            : incident.incident_status === status))
        && (!severity || incident.severity === severity)
        && (!service || incident.service === service)
    }).sort((a, b) => {
      const left = a[sort.key] ?? ''
      const right = b[sort.key] ?? ''
      const comparison = typeof left === 'number' && typeof right === 'number'
        ? left - right
        : String(left).localeCompare(String(right))
      return sort.direction === 'asc' ? comparison : -comparison
    })
  })()
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function sortBy(key) {
    setSort((current) => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }))
  }
  function updateFilter(setter) {
    return (event) => {
      setter(event.target.value)
      setPage(1)
    }
  }
  function sortLabel(label, key) {
    return <button className="sort-button" onClick={() => sortBy(key)}>{label}{sort.key === key ? (sort.direction === 'asc' ? ' ↑' : ' ↓') : ''}</button>
  }

  if (loading && !data) return <LoadingState />
  if (error && !data) return <ErrorState message={error.message || 'The incidents endpoint is unavailable.'} onRetry={refresh} />

  return (
    <div className="page-content">
      {error && <div className="stale-banner">Showing cached incident records; refresh will resume automatically when the API is available.</div>}
      <section className="panel incident-list-panel">
        <div className="filter-toolbar">
          <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} placeholder="Search alert, service, root cause…" /></label>
          <select aria-label="Filter by status" value={status} onChange={updateFilter(setStatus)}><option value="">All statuses</option>{STATUSES.map((value) => <option key={value} value={value}>{formatIncidentStatus(value)}</option>)}{incidents.some(isHistoricalNoActionRecommended) && <option value={HISTORICAL_NO_ACTION_FILTER}>Historical No Action Recommended</option>}</select>
          <select aria-label="Filter by severity" value={severity} onChange={updateFilter(setSeverity)}><option value="">All severities</option>{severities.map((value) => <option key={value} value={value}>{value}</option>)}</select>
          <select aria-label="Filter by service" value={service} onChange={updateFilter(setService)}><option value="">All services</option>{services.map((value) => <option key={value} value={value}>{value}</option>)}</select>
        </div>
        <div className="table-scroll">
          {rows.length ? <table className="data-table">
            <thead><tr><th>{sortLabel('Alert name', 'alert_name')}</th><th>{sortLabel('Service', 'service')}</th><th>{sortLabel('Severity', 'severity')}</th><th>{sortLabel('Status', 'incident_status')}</th><th>{sortLabel('Confidence', 'confidence')}</th><th>{sortLabel('Retries', 'retry_count')}</th><th>{sortLabel('Created', 'created_at')}</th><th>{sortLabel('Updated', 'updated_at')}</th><th /></tr></thead>
            <tbody>{rows.map((incident) => {
              const confidence = confidencePercent(incident.confidence)
              return <tr key={incident.thread_id}>
                <td><Link className="table-primary" to={`/incidents/${encodeURIComponent(incident.thread_id || '')}`}>{incident.alert_name || 'Unnamed alert'}<small>{incident.thread_id || 'No thread ID'}</small></Link></td>
                <td>{incident.service || '—'}</td><td><SeverityBadge severity={incident.severity} /></td>
                <td><IncidentStatusBadges incident={incident} /></td><td>{confidence == null ? '—' : `${confidence}%`}</td><td>{incident.retry_count ?? 0}</td>
                <td className="nowrap">{formatDate(incident.created_at)}</td><td className="nowrap">{formatDate(incident.updated_at)}</td>
                <td><Link className="button button-secondary button-small" to={`/incidents/${encodeURIComponent(incident.thread_id || '')}`}>Details</Link></td>
              </tr>
            })}</tbody>
          </table> : <div className="empty-state"><strong>{incidents.length ? 'No matching incidents' : 'No incidents yet'}</strong><p>{incidents.length ? 'Try adjusting the search or filters.' : 'Records will appear when the backend processes alerts.'}</p></div>}
        </div>
        <div className="table-footer"><span>{filtered.length ? `Showing ${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, filtered.length)} of ${filtered.length}` : '0 incidents'}</span><div className="pagination"><button className="button button-secondary button-small" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</button><span>Page {currentPage} of {pageCount}</span><button className="button button-secondary button-small" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></div></div>
      </section>
    </div>
  )
}
