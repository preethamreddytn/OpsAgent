import { useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Activity, AlertOctagon, CheckCircle2, ClipboardCheck, Clock3, RotateCcw, ShieldAlert, UserRound } from 'lucide-react'
import { getIncidents } from '../lib/api'
import { usePolling } from '../hooks/usePolling'
import { ActivityChart, BreakdownBars, BreakdownChart } from '../components/Charts'
import { ErrorState, IncidentTable, LoadingState, StatCard } from '../components/Common'
import { arrayOrEmpty, incidentStatusCategory, isInvestigationComplete, isNoActionRequired, isResolved, isRequiresHumanAttention, isUnresolved } from '../lib/utils'

function chartData(incidents) {
  const counts = new Map()
  incidents.forEach((incident) => {
    if (!incident.created_at) return
    const date = new Date(String(incident.created_at).replace(' ', 'T') + (String(incident.created_at).endsWith('Z') ? '' : 'Z'))
    if (!Number.isNaN(date.getTime())) {
      const key = date.toISOString().slice(0, 10)
      counts.set(key, (counts.get(key) || 0) + 1)
    }
  })
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-14).map(([key, count]) => ({
    day: new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    count,
  }))
}

function countBy(incidents, getValue) {
  const counts = new Map()
  incidents.forEach((incident) => {
    const key = getValue(incident) || 'unknown'
    counts.set(key, (counts.get(key) || 0) + 1)
  })
  return [...counts.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
}

export default function Overview() {
  const load = useCallback(() => getIncidents(), [])
  const { data, loading, error, lastUpdated, refresh } = usePolling(load, 7000)
  const incidents = arrayOrEmpty(data)
  const resolved = incidents.filter(isResolved).length
  const noActionRequired = incidents.filter(isNoActionRequired).length
  const unresolved = incidents.filter(isUnresolved).length
  const humanAttention = incidents.filter(isRequiresHumanAttention).length
  const investigating = incidents.filter((incident) => incident.incident_status === 'investigating').length
  const awaitingApproval = incidents.filter((incident) => incident.incident_status === 'awaiting_approval').length
  const safetyBlocked = incidents.filter((incident) => incident.incident_status === 'safety_blocked').length
  const rejected = incidents.filter((incident) => incident.incident_status === 'rejected').length
  const completedInvestigations = incidents.filter(isInvestigationComplete).length
  const retries = incidents.reduce((sum, incident) => sum + (Number(incident.retry_count) || 0), 0)
  const resolutionRate = incidents.length ? `${Math.round((resolved / incidents.length) * 100)}%` : '—'
  const completionRate = incidents.length ? `${Math.round((completedInvestigations / incidents.length) * 100)}%` : '—'
  const recent = incidents.slice(0, 7)
  const services = useMemo(() => countBy(incidents, (incident) => incident.service).slice(0, 6), [incidents])
  const statusData = useMemo(() => countBy(incidents, incidentStatusCategory), [incidents])
  const severityData = useMemo(() => countBy(incidents, (incident) => String(incident.severity || 'unknown').toLowerCase()), [incidents])
  const activity = useMemo(() => chartData(incidents), [incidents])

  if (loading && !data) return <LoadingState label="Connecting to OpsAgent and loading incidents…" />
  if (error && !data) return <ErrorState message={error.message || 'The incidents endpoint is unavailable.'} onRetry={refresh} />

  return (
    <div className="page-content">
      {error && <div className="stale-banner">Showing the last successful data refresh. The API could not be reached.</div>}
      <div className="stats-grid">
        <StatCard label="Total incidents" value={incidents.length} note="Stored incident records" icon={Activity} />
        <StatCard label="Resolved" value={resolved} note="Incidents marked resolved" icon={CheckCircle2} accent="green" />
        <StatCard label="Awaiting Approval" value={awaitingApproval} note="Stored awaiting-approval status" icon={Clock3} accent="amber" />
        <StatCard label="Unresolved" value={unresolved} note={'incident_status = "unresolved"'} icon={AlertOctagon} accent="red" />
        <StatCard label="Requires Human Attention" value={humanAttention} note="Manual intervention status" icon={UserRound} accent="amber" />
        <StatCard label="No Action Required" value={noActionRequired} note="Completed without remediation" icon={ClipboardCheck} accent="blue" />
        <StatCard label="Safety Blocked" value={safetyBlocked} note="Remediation stopped by safety validation" icon={ShieldAlert} accent="red" />
        <StatCard label="Rejected" value={rejected} note="Human approval was rejected" icon={AlertOctagon} accent="red" />
        <StatCard label="Investigating" value={investigating} note="Investigation is still active" icon={Activity} accent="blue" />
        <StatCard label="Verified resolution rate" value={resolutionRate} note="Resolved / all incidents" icon={ShieldAlert} accent="violet" />
        <StatCard label="Investigation completion" value={completionRate} note={`${completedInvestigations} of ${incidents.length} investigations complete`} icon={CheckCircle2} accent="cyan" />
        <StatCard label="Total retries" value={retries} note="Retry count across incidents" icon={RotateCcw} accent="cyan" />
      </div>
      <div className="section-row"><h2>Incident signals</h2><span className="refresh-label">{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : 'Updating'}</span></div>
      <div className="chart-grid overview-charts">
        <ActivityChart data={activity} />
        <BreakdownChart title="Status distribution" subtitle="Stored incident statuses" data={statusData} colorByName />
        <BreakdownChart title="Severity distribution" subtitle="Incidents grouped by severity" data={severityData} />
        <BreakdownBars title="Affected services" subtitle="Incident count by service" data={services} />
      </div>
      <section className="panel table-panel">
        <div className="panel-heading"><div><h2>Recent incidents</h2><p>Latest records from the incident store</p></div><Link to="/incidents" className="text-link">View all incidents</Link></div>
        <IncidentTable incidents={recent} compact />
      </section>
    </div>
  )
}
