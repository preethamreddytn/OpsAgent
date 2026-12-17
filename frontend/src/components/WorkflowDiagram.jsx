const stages = [
  ['alert_name', 'Alert detection'],
  ['evidence', 'Evidence collection'],
  ['root_cause', 'Diagnosis'],
  ['remediation_plan', 'Remediation planning'],
  ['safety_reason', 'Safety validation'],
  ['approval', 'Human approval'],
  ['execution_result', 'Execution'],
  ['verification_result', 'Verification'],
  ['finalization', 'Finalization'],
]

function populated(value) {
  if (value === null || value === undefined) return false
  if (typeof value === 'object') return Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0
  return value !== ''
}

export default function WorkflowDiagram({ incident }) {
  const reachedApproval = incident.approved !== null && incident.approved !== undefined
    || incident.incident_status === 'awaiting_approval'
  const values = {
    alert_name: incident.alert_name,
    evidence: null,
    root_cause: incident.root_cause,
    remediation_plan: incident.remediation_plan,
    safety_reason: incident.safety_reason || incident.approved === true || incident.incident_status === 'awaiting_approval',
    approval: reachedApproval ? true : null,
    execution_result: incident.execution_result,
    verification_result: incident.verification_result,
    finalization: ['resolved', 'rejected', 'safety_blocked', 'manual_intervention', 'unresolved', 'no_action_required'].includes(incident.incident_status) ? true : null,
  }
  const historyCount = Array.isArray(incident.attempt_history) ? incident.attempt_history.length : 0
  return (
    <div className="workflow">
      {stages.map(([key, label], index) => {
        const done = populated(values[key])
        const current = !done && incident.incident_status === 'awaiting_approval' && key === 'approval'
        return (
          <div className="workflow-stage-wrap" key={key}>
            <div className={`workflow-stage${done ? ' done' : ''}${current ? ' current' : ''}${key === 'evidence' ? ' unavailable' : ''}`}>
              <span className="workflow-index">{done ? '✓' : index + 1}</span><span>{label}</span>
            </div>
            {index < stages.length - 1 && <span className="workflow-connector" />}
          </div>
        )
      })}
      <p className="workflow-note">
        Evidence collection details and live node progress are not stored in the incident API and are intentionally not marked as completed.
        {historyCount > 0 && <span> Retry loop recorded: {historyCount} prior {historyCount === 1 ? 'attempt' : 'attempts'}.</span>}
      </p>
    </div>
  )
}
