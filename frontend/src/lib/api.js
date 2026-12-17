import axios from 'axios'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8001',
  timeout: 60000,
})

export async function getIncidents() {
  const { data } = await api.get('/incidents')
  return Array.isArray(data?.incidents) ? data.incidents : []
}

export async function getIncident(threadId) {
  const { data } = await api.get(`/incidents/${encodeURIComponent(threadId)}`)
  return data
}

export async function getPendingApproval(threadId) {
  const { data } = await api.get(
    `/incidents/${encodeURIComponent(threadId)}/approval`,
  )
  return data
}

export async function submitApproval(threadId, approvalId, approved) {
  const { data } = await api.post('/incident/approval', {
    thread_id: threadId,
    approval_id: approvalId,
    approved,
  })
  return data
}

export async function getAgentHealth() {
  const { data } = await api.get('/healthy')
  return data
}

export function getErrorMessage(error) {
  if (error?.response?.status === 409) {
    return error.response.data?.detail || 'This approval is expired or no longer current.'
  }
  if (error?.response?.status === 404) {
    return error.response.data?.detail || 'No live approval is available for this incident.'
  }
  if (error?.code === 'ECONNABORTED') {
    return 'The request timed out. Incident state was refreshed; verify the current approval before trying again.'
  }
  if (!error?.response) {
    return 'Unable to reach the OpsAgent API. Check that the backend is running and VITE_API_URL is correct.'
  }
  return error.response.data?.detail || error.message || 'The API request failed.'
}
