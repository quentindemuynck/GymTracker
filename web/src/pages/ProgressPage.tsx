import { useEffect, useMemo, useState } from 'react'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { ProgressChart } from '../components/ProgressChart'
import type { ExerciseProgress, ProgressResponse } from '../types'

const RANGES = [
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 90, label: '3 months' },
  { days: 365, label: '1 year' },
  { days: 0, label: 'All time' },
]
const STORAGE_KEY = 'progress-range'

function pct(from: number | null | undefined, to: number | null | undefined) {
  if (from == null || to == null || from <= 0) return null
  return ((to - from) / from) * 100
}

function stats(ex: ExerciseProgress) {
  const startTarget = ex.target_at_start ?? ex.targets[0]?.weight ?? null
  const firstLog = ex.logs[0]?.weight ?? null
  const lastLog = ex.logs[ex.logs.length - 1]?.weight ?? null
  return {
    startTarget,
    targetPct: pct(startTarget, ex.current_target),
    firstLog,
    lastLog,
    liftPct: ex.logs.length > 1 ? pct(firstLog, lastLog) : null,
  }
}

function PctBadge({ value, label }: { value: number | null; label: string }) {
  if (value == null) return null
  const rounded = Math.round(value * 10) / 10
  const cls = rounded > 0 ? 'up' : rounded < 0 ? 'down' : ''
  return (
    <span className={`pct-badge ${cls}`}>
      {rounded > 0 ? '+' : ''}
      {rounded}% <span className="pct-label">{label}</span>
    </span>
  )
}

function readRange() {
  try {
    const v = Number(localStorage.getItem(STORAGE_KEY))
    return RANGES.some((r) => r.days === v) && localStorage.getItem(STORAGE_KEY) !== null ? v : 30
  } catch {
    return 30
  }
}

export function ProgressPage() {
  const { user } = useAuth()
  const [range, setRange] = useState(readRange)
  const [data, setData] = useState<ProgressResponse | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, String(range))
    } catch {
      /* storage unavailable */
    }
    setError('')
    api
      .get<ProgressResponse>(`/exercises/progress?days=${range}`)
      .then(setData)
      .catch((e) => setError(e.message))
  }, [range])

  const summary = useMemo(() => {
    if (!data) return null
    const targetPcts = data.exercises.map((e) => stats(e).targetPct).filter((v): v is number => v != null)
    const improved = targetPcts.filter((v) => v > 0).length
    const avg = targetPcts.length ? targetPcts.reduce((a, b) => a + b, 0) / targetPcts.length : null
    return { avg, improved, total: targetPcts.length }
  }, [data])

  const groups = useMemo(() => {
    const out: { key: string; title: string; items: ExerciseProgress[] }[] = []
    data?.exercises.forEach((e) => {
      const key = `${e.day_emoji} ${e.day_name}`
      let g = out.find((x) => x.key === key)
      if (!g) out.push((g = { key, title: key, items: [] }))
      g.items.push(e)
    })
    return out
  }, [data])

  const color = user?.color || 'var(--accent)'

  return (
    <div className="page">
      <h1>Progress</h1>

      <div className="range-picker" role="tablist" aria-label="Time range">
        {RANGES.map((r) => (
          <button
            key={r.days}
            className={`chip-btn ${range === r.days ? 'active' : ''}`}
            onClick={() => setRange(r.days)}
            role="tab"
            aria-selected={range === r.days}
          >
            {r.label}
          </button>
        ))}
      </div>

      {error && <p className="error">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}

      {summary && (
        <div className="progress-summary">
          <div>
            <strong>
              {summary.avg == null ? '–' : `${summary.avg > 0 ? '+' : ''}${Math.round(summary.avg * 10) / 10}%`}
            </strong>
            <span>avg target change</span>
          </div>
          <div>
            <strong>
              {summary.improved}/{summary.total}
            </strong>
            <span>exercises up</span>
          </div>
        </div>
      )}

      <div className="chart-legend muted small">
        <span>
          <i className="legend-target" /> target
        </span>
        <span>
          <i className="legend-logs" style={{ background: color }} /> logged (heaviest per day)
        </span>
      </div>

      {data && data.exercises.length === 0 && (
        <p className="muted">No exercises in your split yet. Add some from Home.</p>
      )}

      {groups.map((g) => (
        <section key={g.key}>
          <h2 className="section-title">{g.title}</h2>
          <div className="progress-list">
            {g.items.map((ex) => {
              const s = stats(ex)
              return (
                <div className="progress-card" key={ex.id}>
                  <div className="progress-card-head">
                    <h4>{ex.name}</h4>
                    <div className="pct-badges">
                      <PctBadge value={s.targetPct} label="target" />
                      <PctBadge value={s.liftPct} label="lifted" />
                    </div>
                  </div>
                  <p className="muted small">
                    {s.startTarget != null && ex.current_target != null && s.startTarget !== ex.current_target
                      ? `Target ${s.startTarget} → ${ex.current_target}${ex.weight_unit}`
                      : ex.current_target != null
                        ? `Target ${ex.current_target}${ex.weight_unit}`
                        : 'No target set'}
                    {s.firstLog != null &&
                      ` · logged ${s.firstLog}${ex.logs.length > 1 ? ` → ${s.lastLog}` : ''}${ex.weight_unit}`}
                  </p>
                  <ProgressChart ex={ex} since={data!.since} today={data!.today} color={color} />
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
