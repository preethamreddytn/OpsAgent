export const STATUSES = [
  'investigating',
  'awaiting_approval',
  'resolved',
  'rejected',
  'safety_blocked',
  'manual_intervention',
  'unresolved',
  'no_action_required',
]

export const HISTORICAL_NO_ACTION_FILTER = 'historical_no_action_recommended'

const completedStatuses = new Set([
  'resolved',
  'rejected',
  'safety_blocked',
  'manual_intervention',
  'unresolved',
  'no_action_required',
])

const incidentStatusLabels = {
  manual_intervention: 'Requires Human Attention',
}

export function formatIncidentStatus(status) {
  return incidentStatusLabels[status] || formatLabel(status)
}

export function formatLabel(value) {
  if (value === null || value === undefined || value === '') return '—'
  return String(value)
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatRelative(value) {
  if (!value) return '—'
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return '—'
  const minutes = Math.round((time - Date.now()) / 60000)
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute')
  if (Math.abs(minutes) < 1440) return formatter.format(Math.round(minutes / 60), 'hour')
  return formatter.format(Math.round(minutes / 1440), 'day')
}

export function confidencePercent(value) {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return Math.round((number <= 1 ? number : number / 100) * 100)
}

export function isRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

export function objectOrEmpty(value) {
  return isRecord(value) ? value : {}
}

export function arrayOrEmpty(value) {
  return Array.isArray(value) ? value : []
}

export function isResolved(incident) {
  return incident?.incident_status === 'resolved'
}

export function isUnresolved(incident) {
  return incident?.incident_status === 'unresolved'
}

export function isNoActionRequired(incident) {
  return incident?.incident_status === 'no_action_required'
}

export function isRequiresHumanAttention(incident) {
  return incident?.incident_status === 'manual_intervention'
}

export function isHistoricalNoActionRecommended(incident) {
  return incident?.incident_status === 'unresolved'
    && objectOrEmpty(incident?.remediation_plan).action === 'no_action'
}

export function isInvestigationComplete(incident) {
  return completedStatuses.has(incident?.incident_status) || isResolved(incident)
}

export function incidentStatusCategory(incident) {
  return incident?.incident_status || 'unknown'
}

export function severityColor(severity) {
  const value = String(severity || '').toLowerCase()
  if (value === 'critical' || value === 'page') return 'critical'
  if (value === 'warning' || value === 'warn') return 'warning'
  if (value === 'info' || value === 'informational') return 'info'
  return 'neutral'
}
