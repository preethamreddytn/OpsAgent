import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Activity, ArrowLeft, CheckCircle2, ClipboardList, FileSearch, RotateCcw, Shield, TerminalSquare } from 'lucide-react'
import { getIncident } from '../lib/api'
import { usePolling } from '../hooks/usePolling'
import ApprovalPanel from '../components/ApprovalPanel'
import { ErrorState, IncidentStatusBadges, KeyValue, LoadingState, ResultIcon, SeverityBadge } from '../components/Common'
import WorkflowDiagram from '../components/WorkflowDiagram'
import { arrayOrEmpty, formatDate, formatLabel, isRecord, isResolved } from '../lib/utils'

function Confidence({ value }) {
  const number = value == null ? null : Math.max(0, Math.min(100, Math.round((Number(value) <= 1 ? Number(value) : Number(value) / 100) * 100)))
  return <div className="confidence-block"><div className="confidence-title"><span>Diagnosis confidence</span><strong>{number == null || !Number.isFinite(number) ? '—' : `${number}%`}</strong></div><div className="progress-track"><span style={{ width: `${number || 0}%` }} /></div></div>
}

function ObjectDetails({ title, icon: Icon, children }) {
  return <section className="panel detail-panel"><div className="detail-panel-title"><span><Icon size={16} /></span><h2>{title}</h2></div>{children}</section>
}

function safeText(value) {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'string') return value
  return String(value)
}

export default function IncidentDetails() {
  const { threadId = '' } = useParams()
  const load = useCallback(() => getIncident(threadId), [threadId])
  const { data, loading, error, refresh } = usePolling(load, 7000)
  const [freshIncident, setFreshIncident] = useState(null)
  const incident = freshIncident?.threadId === threadId && freshIncident.updatedAt === data?.updated_at
    ? freshIncident.value
    : data

  const setUpdatedIncident = useCallback((value) => setFreshIncident({
    threadId,
    updatedAt: value.updated_at,
    value,
  }), [threadId])
  const refreshIncident = useCallback(async () => {
    const value = await getIncident(threadId)
    setUpdatedIncident(value)
  }, [setUpdatedIncident, threadId])

  if (loading && !data) return <LoadingState label="Loading incident details…" />
  if ((error && !data) || !incident) return <ErrorState message={error?.response?.status === 404 ? 'This incident was not found in the incident store.' : error?.message || 'Unable to load this incident.'} onRetry={refresh} />

  const plan = isRecord(incident.remediation_plan) ? incident.remediation_plan : {}
  const execution = isRecord(incident.execution_result) ? incident.execution_result : {}
  const verification = isRecord(incident.verification_result) ? incident.verification_result : {}
  const attempts = arrayOrEmpty(incident.attempt_history)
  const safetyState = incident.incident_status === 'safety_blocked'
    ? 'Blocked'
    : incident.incident_status === 'awaiting_approval' || incident.approved === true || incident.execution_result?.success === true
      ? 'Permitted'
      : incident.safety_reason ? 'Evaluated' : 'Not available'

  return (
    <div className="page-content">
      <Link to="/incidents" className="back-link"><ArrowLeft size={15} /> Incident history</Link>
      {error && <div className="stale-banner">Showing the last stored incident detail; background refresh failed.</div>}
      <section className="panel incident-hero">
        <div className="incident-hero-title"><div><span className="eyebrow">INCIDENT</span><h2>{incident.alert_name || 'Unnamed alert'}</h2><p>{incident.service || 'Unknown service'} <span className="inline-dot">·</span> <code>{incident.thread_id || threadId}</code></p></div><div className="hero-badges"><SeverityBadge severity={incident.severity} /><IncidentStatusBadges incident={incident} /></div></div>
        {incident.incident_status === 'no_action_required' && <div className="no-action-note">Investigation completed; no remediation action was required.</div>}
        <div className="summary-grid"><KeyValue label="Thread ID" value={incident.thread_id || threadId} monospace /><KeyValue label="Created" value={formatDate(incident.created_at)} /><KeyValue label="Last updated" value={formatDate(incident.updated_at)} /><KeyValue label="Retry count" value={incident.retry_count ?? 0} /></div>
      </section>
      <ObjectDetails title="Agent workflow" icon={Activity}><WorkflowDiagram incident={incident} /></ObjectDetails>
      <div className="detail-grid">
        <ObjectDetails title="AI diagnosis" icon={FileSearch}>
          <div className="field-block"><span>Root cause analysis</span><p>{safeText(incident.root_cause)}</p></div><Confidence value={incident.confidence} />
        </ObjectDetails>
        <ObjectDetails title="Remediation plan" icon={ClipboardList}>
          <div className="field-block"><span>Recommended action</span><p className="plan-action">{formatLabel(plan.action)}</p></div>
          <div className="summary-grid two-col"><KeyValue label="Target container" value={plan.target_container} monospace /><KeyValue label="Risk level" value={formatLabel(plan.risk_level)} /></div>
          <div className="field-block"><span>Reason</span><p>{safeText(plan.reason)}</p></div><div className="field-block"><span>Expected outcome</span><p>{safeText(plan.expected_outcome)}</p></div>
        </ObjectDetails>
        <ObjectDetails title="Safety validation" icon={Shield}>
          <div className={`safety-result ${safetyState.toLowerCase()}`}><span className="safety-indicator" /><strong>{safetyState}</strong></div>
          <div className="field-block"><span>Safety reason</span><p>{safeText(incident.safety_reason)}</p></div>
          <p className="muted-copy">Detailed safety flags are not included in the persisted incident record.</p>
        </ObjectDetails>
        <ObjectDetails title="Execution results" icon={TerminalSquare}>
          {Object.keys(execution).length ? <><div className="execution-status"><ResultIcon success={execution.success} /><strong>{execution.success === true ? 'Execution succeeded' : execution.success === false ? 'Execution failed or was skipped' : 'Execution status unavailable'}</strong></div><div className="summary-grid two-col"><KeyValue label="Action performed" value={formatLabel(execution.action)} /><KeyValue label="Target container" value={execution.container} monospace /></div><div className="field-block"><span>Execution message</span><p>{safeText(execution.message)}</p></div></> : <p className="muted-copy">No execution result is recorded for this incident.</p>}
        </ObjectDetails>
        <ObjectDetails title="Recovery verification" icon={CheckCircle2}>
          {Object.keys(verification).length ? <><div className="summary-grid two-col"><KeyValue label="Health status" value={verification.healthy === true ? 'Healthy' : verification.healthy === false ? 'Unhealthy' : 'Not verified'} /><KeyValue label="Verification attempts" value={verification.attempts ?? '—'} /></div><div className="field-block"><span>Recovery message</span><p>{safeText(verification.message)}</p></div><KeyValue label="Verified recovery" value={isResolved(incident) ? 'Yes' : 'No'} /></> : <p className="muted-copy">No recovery verification result is recorded.</p>}
        </ObjectDetails>
        <ApprovalPanel incident={incident} onIncidentUpdate={setUpdatedIncident} onSubmitted={refreshIncident} />
      </div>
      <ObjectDetails title={`Retry history · ${attempts.length}`} icon={RotateCcw}>
        {!attempts.length ? <p className="muted-copy">No previous remediation attempts are recorded.</p> : <div className="attempt-list">{attempts.map((attempt, index) => {
          const previousPlan = isRecord(attempt?.remediation_plan) ? attempt.remediation_plan : {}
          const previousExecution = isRecord(attempt?.execution_result) ? attempt.execution_result : {}
          const previousVerification = isRecord(attempt?.verification_result) ? attempt.verification_result : {}
          return <details className="attempt-card" key={`${index}-${previousPlan.action || 'attempt'}`}><summary><span>Attempt {index + 1}</span><span>{formatLabel(previousPlan.action)}</span><span className="attempt-expand">View details</span></summary><div className="attempt-content"><div className="field-block"><span>Previous diagnosis</span><p>{safeText(attempt?.root_cause)}</p></div><div className="summary-grid two-col"><KeyValue label="Action" value={formatLabel(previousPlan.action)} /><KeyValue label="Target container" value={previousPlan.target_container} monospace /><KeyValue label="Risk level" value={formatLabel(previousPlan.risk_level)} /><KeyValue label="Execution" value={previousExecution.success === true ? 'Succeeded' : previousExecution.success === false ? 'Failed' : '—'} /></div><div className="field-block"><span>Plan reason</span><p>{safeText(previousPlan.reason)}</p></div><div className="field-block"><span>Execution result</span><p>{safeText(previousExecution.message)}</p></div><div className="field-block"><span>Verification result</span><p>{safeText(previousVerification.message)}</p></div></div></details>
        })}</div>}
      </ObjectDetails>
    </div>
  )
}

