import { useCallback } from 'react'
import { ClipboardCheck } from 'lucide-react'
import { getIncidents } from '../lib/api'
import { usePolling } from '../hooks/usePolling'
import ApprovalPanel from '../components/ApprovalPanel'
import { EmptyState, ErrorState, LoadingState, SeverityBadge } from '../components/Common'
import { arrayOrEmpty } from '../lib/utils'

export default function Approvals() {
  const load = useCallback(() => getIncidents(), [])
  const { data, loading, error, refresh } = usePolling(load, 7000)
  const pending = arrayOrEmpty(data).filter((incident) => incident.incident_status === 'awaiting_approval')

  if (loading && !data) return <LoadingState label="Checking for pending approvals…" />
  if (error && !data) return <ErrorState message={error.message || 'Unable to load pending approvals.'} onRetry={refresh} />

  return (
    <div className="page-content">
      {error && <div className="stale-banner">Approval list could not be refreshed. Existing records are shown.</div>}
      <div className="approval-summary"><span className="approval-summary-icon"><ClipboardCheck size={18} /></span><div><strong>{pending.length} awaiting decision</strong><p>Only incidents with a live backend approval checkpoint can be acted on.</p></div></div>
      {!pending.length ? <section className="panel empty-panel"><EmptyState title="No pending approvals" message="Incidents that pass safety validation will appear here for review." icon={ClipboardCheck} /></section> : (
        <div className="approval-list">{pending.map((incident) => <article className="panel approval-card" key={incident.thread_id}>
          <div className="approval-card-head"><div><h2>{incident.alert_name || 'Unnamed alert'}</h2><p>{incident.service || 'Unknown service'} <span className="inline-dot">·</span> <code>{incident.thread_id || 'No thread ID'}</code></p></div><SeverityBadge severity={incident.severity} /></div>
          <ApprovalPanel incident={incident} onSubmitted={refresh} />
        </article>)}</div>
      )}
    </div>
  )
}
