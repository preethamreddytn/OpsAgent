import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EmptyState } from './Common'
import { formatIncidentStatus, formatLabel } from '../lib/utils'

const palette = ['#60a5fa', '#fbbf24', '#34d399', '#f87171', '#a78bfa', '#22d3ee', '#fb923c']
const statusColors = {
  resolved: '#34d399',
  investigating: '#60a5fa',
  awaiting_approval: '#fbbf24',
  rejected: '#f87171',
  safety_blocked: '#fb7185',
  manual_intervention: '#fbbf24',
  unresolved: '#a78bfa',
  no_action_required: '#60a5fa',
  historical_no_action_recommended: '#7c91ad',
  unknown: '#718096',
}
const statusOrder = ['resolved', 'unresolved', 'manual_intervention', 'no_action_required', 'safety_blocked', 'rejected', 'investigating', 'awaiting_approval', 'unknown']
const tooltipStyle = { background: '#111b2b', border: '1px solid #29364a', borderRadius: 8, color: '#e5edf8' }

function chartLabel(name) {
  if (name === 'historical_no_action_recommended') return 'Historical No Action Recommended'
  return formatIncidentStatus(name)
}

function ChartFrame({ title, subtitle, children, className = '' }) {
  return <section className={`panel chart-panel ${className}`}><div className="panel-heading"><div><h2>{title}</h2><p>{subtitle}</p></div></div>{children}</section>
}

function EmptyChart() {
  return <div className="chart-empty"><EmptyState title="No chart data" message="Recorded incidents will populate this chart." /></div>
}

export function ActivityChart({ data }) {
  return (
    <ChartFrame title="Incident activity" subtitle="New incidents by day · last 14 days">
      {!data.length ? <EmptyChart /> : <div className="chart-body"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}><CartesianGrid stroke="#202c3d" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: '#8190a6', fontSize: 11 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#8190a6', fontSize: 11 }} /><Tooltip contentStyle={tooltipStyle} /><Line type="monotone" dataKey="count" name="Incidents" stroke="#60a5fa" strokeWidth={2} dot={{ r: 3, fill: '#60a5fa', strokeWidth: 0 }} activeDot={{ r: 5 }} /></LineChart></ResponsiveContainer></div>}
    </ChartFrame>
  )
}

export function ResolutionTrendChart({ data }) {
  const statuses = statusOrder.filter((status) => data.some((item) => item[status] > 0))
  return (
    <ChartFrame title="Incident status by week" subtitle="Each incident is grouped by its stored incident_status">
      {!data.length ? <EmptyChart /> : <div className="chart-body"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}><CartesianGrid stroke="#202c3d" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="week" tickLine={false} axisLine={false} tick={{ fill: '#8190a6', fontSize: 11 }} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#8190a6', fontSize: 11 }} /><Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [value, chartLabel(name)]} /><Legend formatter={(value) => <span style={{ color: '#9aa9bc' }}>{chartLabel(value)}</span>} wrapperStyle={{ fontSize: 10 }} /><Bar dataKey="resolved" name="resolved" stackId="status" fill={statusColors.resolved} /><Bar dataKey="unresolved" name="unresolved" stackId="status" fill={statusColors.unresolved} />{statuses.filter((status) => !['resolved', 'unresolved'].includes(status)).map((status) => <Bar key={status} dataKey={status} name={status} stackId="status" fill={statusColors[status]} />)}</BarChart></ResponsiveContainer></div>}
    </ChartFrame>
  )
}

export function BreakdownChart({ title, subtitle, data, colorByName = false }) {
  const chartData = data.filter((item) => item.value > 0)
  return (
    <ChartFrame title={title} subtitle={subtitle}>
      {!chartData.length ? <EmptyChart /> : <div className="chart-body"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={chartData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={86} paddingAngle={3} stroke="none">{chartData.map((item, index) => <Cell key={item.name} fill={colorByName ? (statusColors[item.name] || palette[index % palette.length]) : palette[index % palette.length]} />)}</Pie><Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [value, colorByName ? chartLabel(name) : formatLabel(name)]} /></PieChart></ResponsiveContainer><div className="chart-legend">{chartData.map((item, index) => <div key={item.name}><span style={{ backgroundColor: colorByName ? (statusColors[item.name] || palette[index % palette.length]) : palette[index % palette.length] }} /><span>{colorByName ? chartLabel(item.name) : formatLabel(item.name)}</span><strong>{item.value}</strong></div>)}</div></div>}
    </ChartFrame>
  )
}

export function BreakdownBars({ title, subtitle, data }) {
  return (
    <ChartFrame title={title} subtitle={subtitle}>
      {!data.length ? <EmptyChart /> : <div className="chart-body"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 12, bottom: 0 }}><CartesianGrid stroke="#202c3d" strokeDasharray="3 5" horizontal={false} /><XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#8190a6', fontSize: 11 }} /><YAxis type="category" dataKey="name" width={104} tickLine={false} axisLine={false} tick={{ fill: '#a8b4c6', fontSize: 11 }} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="value" name="Incidents" fill="#60a5fa" radius={[0, 4, 4, 0]} barSize={14} /></BarChart></ResponsiveContainer></div>}
    </ChartFrame>
  )
}
