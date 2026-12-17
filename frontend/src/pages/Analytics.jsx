import { useCallback, useMemo } from 'react'
import { Activity, CheckCircle2, ClipboardCheck, Gauge, RotateCcw, Server, ShieldCheck, Siren, UserRound } from 'lucide-react'
import { getIncidents } from '../lib/api'
import { usePolling } from '../hooks/usePolling'
import { BreakdownBars, BreakdownChart, ResolutionTrendChart } from '../components/Charts'
import { ErrorState, LoadingState, StatCard } from '../components/Common'
import { arrayOrEmpty, incidentStatusCategory, isInvestigationComplete, isNoActionRequired, isResolved, isRequiresHumanAttention } from '../lib/utils'

function aggregate(incidents, keyFn) {
  const values = new Map()
  incidents.forEach((incident) => {
    const key = keyFn(incident) || 'unknown'
    values.set(key, (values.get(key) || 0) + 1)
  })
  return [...values.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
}

function resolutionTrend(incidents) {
  const buckets = new Map()
  incidents.forEach((incident) => {
    if (!incident.created_at) return
    const date = new Date(String(incident.created_at).replace(' ', 'T') + (String(incident.created_at).endsWith('Z') ? '' : 'Z'))
    if (Number.isNaN(date.getTime())) return
    const monday = new Date(date)
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7))
    const key = monday.toISOString().slice(0, 10)
    const record = buckets.get(key) || { week: monday.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }) }
    const status = incidentStatusCategory(incident)
    record[status] = (record[status] || 0) + 1
    buckets.set(key, record)
  })
  return [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-10).map(([, value]) => value)
}

function executionMetrics(incidents) {
  const outcomes = []
  incidents.forEach((incident) => {
    if (
      incident.incident_status !== 'no_action_required'
      && incident.remediation_plan?.action !== 'no_action'
      && incident.execution_result
      && Object.keys(incident.execution_result).length
    ) outcomes.push(incident.execution_result.success === true)
    if (Array.isArray(incident.attempt_history)) {
      incident.attempt_history.forEach((attempt) => {
        if (
          attempt?.remediation_plan?.action !== 'no_action'
          && attempt?.execution_result
          && Object.keys(attempt.execution_result).length
        ) outcomes.push(attempt.execution_result.success === true)
      })
    }
  })
  return outcomes
}

export default function Analytics() {
  const load = useCallback(() => getIncidents(), [])
  const { data, loading, error, refresh } = usePolling(load, 7000)
  const incidents = arrayOrEmpty(data)
  const resolutionRate = incidents.length ? Math.round((incidents.filter(isResolved).length / incidents.length) * 100) : null
  const completedInvestigations = incidents.filter(isInvestigationComplete).length
  const completionRate = incidents.length ? Math.round((completedInvestigations / incidents.length) * 100) : null
  const noActionRequired = incidents.filter(isNoActionRequired).length
  const humanAttention = incidents.filter(isRequiresHumanAttention).length
  const confidenceValues = incidents
    .map((incident) => incident.confidence)
    .filter((value) => value !== null && value !== undefined && value !== '')
    .map(Number)
    .filter(Number.isFinite)
  const avgConfidence = confidenceValues.length ? Math.round(confidenceValues.reduce((sum, value) => sum + (value <= 1 ? value * 100 : value), 0) / confidenceValues.length) : null
  const avgRetries = incidents.length ? (incidents.reduce((sum, incident) => sum + (Number(incident.retry_count) || 0), 0) / incidents.length).toFixed(1) : null
  const executions = useMemo(() => executionMetrics(incidents), [incidents])
  const successRate = executions.length ? `${Math.round((executions.filter(Boolean).length / executions.length) * 100)}%` : '—'
  const severity = useMemo(() => aggregate(incidents, (incident) => String(incident.severity || 'unknown').toLowerCase()), [incidents])
  const statuses = useMemo(() => aggregate(incidents, incidentStatusCategory), [incidents])
  const services = useMemo(() => aggregate(incidents, (incident) => incident.service).slice(0, 8), [incidents])
  const alertTypes = useMemo(() => aggregate(incidents, (incident) => incident.alert_name).slice(0, 8), [incidents])
  const trend = useMemo(() => resolutionTrend(incidents), [incidents])
  if (loading && !data) return <LoadingState label="Calculating analytics from stored incidents…" />
  if (error && !data) return <ErrorState message={error.message || 'Unable to load incident analytics.'} onRetry={refresh} />

  return (
    <div className="page-content">
      {error && <div className="stale-banner">Analytics use the last successfully loaded incident records.</div>}
      <div className="stats-grid analytics-stats">
        <StatCard label="Verified resolution rate" value={resolutionRate == null ? '—' : `${resolutionRate}%`} note="Resolved incidents / all stored incidents" icon={CheckCircle2} accent="green" />
        <StatCard label="Investigation completion rate" value={completionRate == null ? '—' : `${completionRate}%`} note={`${completedInvestigations} of ${incidents.length} investigations complete`} icon={ClipboardCheck} accent="blue" />
        <StatCard label="No Action Required" value={noActionRequired} note="Completed investigations without remediation" icon={ClipboardCheck} accent="cyan" />
        <StatCard label="Requires Human Attention" value={humanAttention} note="Manual intervention status" icon={UserRound} accent="amber" />
        <StatCard label="Remediation success rate" value={successRate} note={`Successful / recorded execution outcomes (${executions.length})`} icon={ShieldCheck} accent="blue" />
        <StatCard label="Avg. diagnosis confidence" value={avgConfidence == null ? '—' : `${avgConfidence}%`} note={`Across ${confidenceValues.length} incidents with confidence data`} icon={Gauge} accent="violet" />
        <StatCard label="Average retry count" value={avgRetries ?? '—'} note="Mean retries per stored incident" icon={RotateCcw} accent="amber" />
      </div>
      <div className="metric-disclaimer"><Activity size={15} /><span>Verified resolution, investigation completion and remediation execution success are separate metrics. No-action-required outcomes count as completed investigations, not resolved incidents or successful remediation executions.</span></div>
      <div className="section-row"><h2>Incident patterns</h2><span className="data-source"><span className="presence-dot online" />Calculated from stored records</span></div>
      <div className="chart-grid analytics-charts">
        <ResolutionTrendChart data={trend} />
        <BreakdownChart title="Incident status distribution" subtitle="Historical no-action recommendations are classified separately" data={statuses} colorByName />
        <BreakdownChart title="Severity distribution" subtitle="Actual incident counts" data={severity} />
        <BreakdownBars title="Most affected services" subtitle="Services ordered by incident count" data={services} />
        <BreakdownBars title="Most frequent alert types" subtitle="Alert names from stored incidents" data={alertTypes} />
      </div>
      {!incidents.length && <div className="analytics-empty"><Siren size={16} /> No stored incident records are available to calculate analytics.</div>}
      {incidents.length > 0 && !severity.some((item) => item.name !== 'unknown') && <div className="analytics-empty"><Server size={16} /> Severity information is not available in the stored incident records.</div>}
    </div>
  )
}
