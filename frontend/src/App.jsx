import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'

const Analytics = lazy(() => import('./pages/Analytics'))
const Approvals = lazy(() => import('./pages/Approvals'))
const IncidentDetails = lazy(() => import('./pages/IncidentDetails'))
const Incidents = lazy(() => import('./pages/Incidents'))
const Overview = lazy(() => import('./pages/Overview'))

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="route-fallback">Loading operations view…</div>}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Overview />} />
            <Route path="incidents" element={<Incidents />} />
            <Route path="incidents/:threadId" element={<IncidentDetails />} />
            <Route path="approvals" element={<Approvals />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
