import type { ExerciseProgress } from '../types'

const W = 320
const H = 140
const PAD = { top: 12, right: 10, bottom: 22, left: 34 }

function toTime(date: string) {
  return Date.parse(`${date}T00:00:00Z`)
}

function shortDate(t: number) {
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(n * 4 === Math.round(n * 4) ? 2 : 1).replace(/0$/, '')
}

/** Target weight as a dashed step line, logged weights as a solid line with dots. */
export function ProgressChart({
  ex,
  since,
  today,
  color,
}: {
  ex: ExerciseProgress
  since: string | null
  today: string
  color: string
}) {
  const end = toTime(today)
  const dataTimes = [...ex.targets, ...ex.logs].map((p) => toTime(p.date))
  const start = since ? toTime(since) : Math.min(end - 86400000, ...dataTimes)

  // Target series: carry the pre-range target in from the left edge, extend the latest to today.
  const targetPts: { t: number; w: number }[] = []
  if (ex.target_at_start != null) targetPts.push({ t: start, w: ex.target_at_start })
  ex.targets.forEach((p) => targetPts.push({ t: toTime(p.date), w: p.weight }))
  if (targetPts.length) targetPts.push({ t: end, w: targetPts[targetPts.length - 1].w })

  const logPts = ex.logs.map((p) => ({ t: toTime(p.date), w: p.weight }))

  const values = [...targetPts, ...logPts].map((p) => p.w)
  if (values.length === 0) return <p className="muted small chart-empty">No data in this range yet</p>

  let lo = Math.min(...values)
  let hi = Math.max(...values)
  if (hi - lo < 1) {
    lo -= 1
    hi += 1
  }
  const span = hi - lo
  lo -= span * 0.12
  hi += span * 0.12

  const x = (t: number) => PAD.left + ((t - start) / Math.max(end - start, 1)) * (W - PAD.left - PAD.right)
  const y = (w: number) => PAD.top + (1 - (w - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom)

  const stepPath = targetPts
    .map((p, i) => {
      const px = x(p.t).toFixed(1)
      const py = y(p.w).toFixed(1)
      if (i === 0) return `M${px},${py}`
      return `H${px} V${py}`
    })
    .join(' ')
  const logPath = logPts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.w).toFixed(1)}`).join(' ')

  const ticks = [lo + (hi - lo) * 0.12, (lo + hi) / 2, hi - (hi - lo) * 0.12]

  return (
    <svg className="progress-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${ex.name} weight over time`}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="chart-grid" />
          <text x={PAD.left - 6} y={y(v)} className="chart-label" textAnchor="end" dominantBaseline="middle">
            {fmt(Math.round(v * 4) / 4)}
          </text>
        </g>
      ))}
      <text x={PAD.left} y={H - 6} className="chart-label">
        {shortDate(start)}
      </text>
      <text x={W - PAD.right} y={H - 6} className="chart-label" textAnchor="end">
        {shortDate(end)}
      </text>
      {stepPath && <path d={stepPath} className="chart-target" />}
      {logPath && <path d={logPath} className="chart-logs" style={{ stroke: color }} />}
      {logPts.map((p) => (
        <circle key={p.t} cx={x(p.t)} cy={y(p.w)} r={3} style={{ fill: color }}>
          <title>
            {shortDate(p.t)}: {fmt(p.w)}
            {ex.weight_unit}
          </title>
        </circle>
      ))}
    </svg>
  )
}
