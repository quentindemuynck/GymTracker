export interface User {
  id: number
  username: string
  displayName: string
  color: string
}

export interface ExerciseLog {
  id: number
  exercise_id: number
  user_id: number
  date: string
  weight: number | null
  weight_unit: string
  sets: number | null
  reps: string | null
  note: string | null
  display_name?: string
  color?: string
}

export interface Exercise {
  id: number
  day_id: number
  name: string
  target_sets: number | null
  target_reps: string | null
  default_weight: number | null
  weight_unit: string
  cue: string | null
  exercise_order: number
  video_url: string | null
}

export interface Day {
  id: number
  user_id: number | null
  owner_display_name?: string | null
  owner_color?: string | null
  name: string
  subtitle: string | null
  emoji: string
  weekday: string | null
  day_order: number
  exercises: Exercise[]
}

export interface Session {
  id: number
  user_id: number
  day_id: number | null
  date: string
  note: string | null
  display_name?: string
  color?: string
  day_name?: string
  day_emoji?: string
}

export interface Quote {
  id: number
  text: string
  author: string | null
}

export interface Stats {
  streak: number
  totalSessions: number
  thisWeek: number
}

export interface ProgressPoint {
  date: string
  weight: number
}

export interface ExerciseProgress {
  id: number
  name: string
  day_name: string
  day_emoji: string
  weight_unit: string
  current_target: number | null
  /** Target in effect just before the range started (null for all-time or if none). */
  target_at_start: number | null
  targets: ProgressPoint[]
  /** Heaviest logged weight per day. */
  logs: ProgressPoint[]
}

export interface ProgressResponse {
  since: string | null
  today: string
  exercises: ExerciseProgress[]
}
