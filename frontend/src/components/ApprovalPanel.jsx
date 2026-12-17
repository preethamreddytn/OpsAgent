import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, Clock3, RefreshCw, X } from 'lucide-react'
import { getErrorMessage, getIncident, getPendingApproval, submitApproval } from '../lib/api'
import { formatDate, formatLabel, formatRelative, isRecord } from '../lib/utils'
import { KeyValue } from './Common'

export default function ApprovalPanel({ incident, onIncidentUpdate, onSubmitted }) {
  const [approval, setApproval] = useState(null)
  const [loadingApproval, setLoadingApproval] = useState(false)
  const [approvalError, setApprovalError] = useState('')
  const [decision, setDecision] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [notice, setNotice] = useState('')
  const [isExpired, setIsExpired] = useState(false)
  const [reconciliationRequired, setReconciliationRequired] = useState(false)
  const expiryTimer = useRef(null)
  const threadId = incident?.thread_id
  const incidentStatus = incident?.incident_status

  const loadApproval = useCallback(async () => {
    if (!threadId || incidentStatus !== 'awaiting_approval') {
      setApproval(null)
      setApprovalError('')
      return null
    }
    setLoadingApproval(true)
    try {
      const liveApproval = await getPendingApproval(threadId)
      setApproval(isRecord(liveApproval) ? liveApproval : null)
      setIsExpired(false)
      window.clearTimeout(expiryTimer.current)
      const expiry = Number(liveApproval?.approval_expires_at) * 1000
      if (Number.isFinite(expiry) && expiry > Date.now()) {
        expiryTimer.current = window.setTimeout(() => setIsExpired(true), expiry - Date.now())
      } else if (Number.isFinite(expiry)) {
        setIsExpired(true)
      }
      setApprovalError(liveApproval?.approval_id
        ? ''
        : 'The running backend approval endpoint did not return a current approval ID. Reload the backend with the updated approval API before taking action.')
      return liveApproval
    } catch (error) {
      setApproval(null)
      setIsExpired(false)
      setApprovalError(getErrorMessage(error))
      return null
    } finally {
      setLoadingApproval(false)
    }
  }, [incidentStatus, threadId])

  useEffect(() => {
    const timer = window.setTimeout(loadApproval, 0)
    return () => window.clearTimeout(timer)
  }, [loadApproval, incident?.updated_at])

  useEffect(() => {
    return () => window.clearTimeout(expiryTimer.current)
  }, [])

  const expiredAt = Number(approval?.approval_expires_at)
  const canDecide = Boolean(approval?.approval_id) && !isExpired && !loadingApproval && !submitting && !reconciliationRequired
  const plan = isRecord(approval?.remediation_plan) ? approval.remediation_plan : (isRecord(incident?.remediation_plan) ? incident.remediation_plan : {})
  const rootCause = approval?.root_cause ?? incident?.root_cause
  const confidence = approval?.confidence ?? incident?.confidence

  async function refreshIncidentAndApproval() {
    if (threadId) {
      const current = await getIncident(threadId)
      onIncidentUpdate?.(current)
      if (current.incident_status !== 'awaiting_approval') {
        setApproval(null)
        setApprovalError('')
      } else {
        await loadApproval()
      }
    }
    await onSubmitted?.()
    setReconciliationRequired(false)
  }

  async function handleRefresh() {
    setSubmitting(true)
    setSubmitError('')
    try {
      await refreshIncidentAndApproval()
    } catch (error) {
      setReconciliationRequired(true)
      setSubmitError(`Unable to refresh the incident state: ${getErrorMessage(error)}`)
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDecision(approved) {
    setSubmitting(true)
    setSubmitError('')
    setNotice('')
    try {
      const live = await getPendingApproval(threadId)
      if (!live?.approval_id) {
        setApproval(live || null)
        setApprovalError('The running backend approval endpoint did not return an approval ID. Reload the backend with the updated approval API before taking action.')
        return
      }
      setApproval(live)
      await submitApproval(threadId, live.approval_id, approved)
      setNotice(approved ? 'Approval submitted.' : 'Rejection submitted.')
      await refreshIncidentAndApproval()
    } catch (error) {
      setSubmitError(getErrorMessage(error))
      if (error?.code === 'ECONNABORTED') {
        setReconciliationRequired(true)
        try {
          await refreshIncidentAndApproval()
        } catch (refreshError) {
          setSubmitError(`${getErrorMessage(error)} Incident refresh also failed: ${getErrorMessage(refreshError)}`)
        }
      } else if (error?.response?.status === 409 || error?.response?.status === 404) {
        setReconciliationRequired(true)
        try {
          await refreshIncidentAndApproval()
        } catch (refreshError) {
          setSubmitError(`${getErrorMessage(error)} Refresh failed: ${getErrorMessage(refreshError)}`)
        }
      }
    } finally {
      setSubmitting(false)
      setDecision(null)
    }
  }

  const awaiting = incident?.incident_status === 'awaiting_approval'
  return (
    <section className="panel approval-panel">
      <div className="panel-heading">
        <div><h2>Human approval</h2><p>Remediation runs only after a current approval is accepted.</p></div>
        {awaiting && <button className="icon-button" aria-label="Refresh approval" onClick={handleRefresh} disabled={loadingApproval || submitting}><RefreshCw size={15} className={loadingApproval || submitting ? 'spin' : ''} /></button>}
      </div>
      {!awaiting ? (
        <div className="approval-state"><span className="approval-state-icon"><Check size={17} /></span><div><strong>{incident?.approved === true ? 'Approved' : incident?.approved === false ? 'Rejected' : 'No approval pending'}</strong><p>{incident?.approved == null ? 'This incident is not currently waiting for a human decision.' : 'The stored incident records the decision.'}</p></div></div>
      ) : (
        <>
          <div className="approval-state awaiting"><span className="approval-state-icon"><Clock3 size={17} /></span><div><strong>Awaiting approval</strong><p>{approval?.approval_expires_at ? `Expires ${formatDate(new Date(expiredAt * 1000).toISOString())} (${formatRelative(new Date(expiredAt * 1000).toISOString())})` : approval ? 'Backend response omitted approval expiration metadata.' : 'Approval expiration is not available.'}</p></div></div>
          {loadingApproval && <div className="inline-status">Checking the live approval checkpoint…</div>}
          {approvalError && <div className="inline-alert"><AlertTriangle size={16} /><span>{approvalError} The stored awaiting-approval status can remain after an in-memory checkpoint has expired or disappeared.</span></div>}
          {!loadingApproval && !approvalError && !approval?.approval_id && <div className="inline-alert"><AlertTriangle size={16} /><span>The current approval ID is missing. Decisions are disabled to prevent a stale submission.</span></div>}
          <div className="approval-plan">
            <KeyValue label="Root cause" value={rootCause || 'Not available'} />
            <KeyValue label="Confidence" value={confidence == null ? '—' : `${Math.round((confidence <= 1 ? confidence : confidence / 100) * 100)}%`} />
            <KeyValue label="Recommended action" value={formatLabel(plan.action)} />
            <KeyValue label="Target container" value={plan.target_container || '—'} monospace />
            <KeyValue label="Risk level" value={formatLabel(plan.risk_level)} />
            <KeyValue label="Expected outcome" value={plan.expected_outcome || '—'} />
          </div>
          {isExpired && <div className="inline-alert"><AlertTriangle size={16} /><span>This approval has expired. Refresh the live checkpoint before taking action.</span></div>}
          {submitError && <div className="inline-alert error-inline"><AlertTriangle size={16} /><span>{submitError}</span></div>}
          {notice && <div className="inline-success"><Check size={15} />{notice}</div>}
          <div className="approval-actions">
            <button className="button button-danger" disabled={!canDecide} onClick={() => setDecision(false)}><X size={15} /> Reject</button>
            <button className="button button-primary" disabled={!canDecide} onClick={() => setDecision(true)}><Check size={15} /> Approve</button>
          </div>
        </>
      )}
      {decision !== null && (
        <div className="dialog-backdrop" role="presentation" onClick={() => !submitting && setDecision(null)}>
          <div className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(event) => event.stopPropagation()}>
            <div className="confirm-icon"><AlertTriangle size={20} /></div>
            <h3 id="confirm-title">{decision ? 'Approve remediation?' : 'Reject remediation?'}</h3>
            <p>{decision ? 'The agent may execute the recommended action after approval.' : 'The remediation will be rejected and will not be executed.'} The current approval ID will be fetched again before submission.</p>
            <div className="dialog-actions">
              <button className="button button-secondary" disabled={submitting} onClick={() => setDecision(null)}>Cancel</button>
              <button className={`button ${decision ? 'button-primary' : 'button-danger'}`} disabled={submitting} onClick={() => handleDecision(decision)}>{submitting ? 'Submitting…' : decision ? 'Confirm approval' : 'Confirm rejection'}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
