import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '..', 'data', 'gymtracker.db');

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#6ee7b7',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- user_id NULL means this is a global template day, not owned by anyone:
-- visible/copyable by everyone, but not directly editable or loggable.
CREATE TABLE IF NOT EXISTS days (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  subtitle TEXT,
  emoji TEXT DEFAULT '\u{1F3CB}',
  weekday TEXT,
  day_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS exercises (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day_id INTEGER NOT NULL REFERENCES days(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  target_sets INTEGER,
  target_reps TEXT,
  default_weight REAL,
  weight_unit TEXT NOT NULL DEFAULT 'kg',
  cue TEXT,
  exercise_order INTEGER NOT NULL DEFAULT 0,
  video_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS exercise_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL DEFAULT (date('now')),
  weight REAL,
  weight_unit TEXT NOT NULL DEFAULT 'kg',
  sets INTEGER,
  reps TEXT,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_id INTEGER REFERENCES days(id) ON DELETE SET NULL,
  date TEXT NOT NULL DEFAULT (date('now')),
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quotes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  author TEXT
);

CREATE INDEX IF NOT EXISTS idx_exercises_day ON exercises(day_id);
CREATE INDEX IF NOT EXISTS idx_logs_exercise ON exercise_logs(exercise_id);
CREATE INDEX IF NOT EXISTS idx_logs_user ON exercise_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(date);
`);

// --- Migrations for databases created before per-user ownership existed ---
const dayColumns = db.prepare("PRAGMA table_info(days)").all().map((c) => c.name);
if (!dayColumns.includes('user_id')) {
  db.exec('ALTER TABLE days ADD COLUMN user_id INTEGER REFERENCES users(id) ON DELETE CASCADE');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_days_user ON days(user_id)');
// exercise_notes (per-viewer notes) is obsolete now that each exercise has a single
// owner: the owner's note just lives in exercises.cue instead.
db.exec('DROP TABLE IF EXISTS exercise_notes');

// Lets seeding use INSERT OR IGNORE to stay idempotent as the quote list grows over time.
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_quotes_text ON quotes(text)');

// --- Target weight history: lets the Progress page compare the initial target with the
// current one. Triggers record every insert and every change of default_weight, so all
// code paths (create, edit, copy, seed) are covered without touching each route.
db.exec(`
CREATE TABLE IF NOT EXISTS exercise_target_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exercise_id INTEGER NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  weight REAL,
  weight_unit TEXT NOT NULL DEFAULT 'kg',
  recorded_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_target_history_exercise ON exercise_target_history(exercise_id, recorded_at);

CREATE TRIGGER IF NOT EXISTS trg_exercise_target_insert AFTER INSERT ON exercises
WHEN NEW.default_weight IS NOT NULL
BEGIN
  INSERT INTO exercise_target_history (exercise_id, weight, weight_unit, recorded_at)
  VALUES (NEW.id, NEW.default_weight, NEW.weight_unit, COALESCE(NEW.created_at, datetime('now')));
END;

CREATE TRIGGER IF NOT EXISTS trg_exercise_target_update AFTER UPDATE OF default_weight ON exercises
WHEN NEW.default_weight IS NOT NULL AND (OLD.default_weight IS NULL OR NEW.default_weight <> OLD.default_weight)
BEGIN
  INSERT INTO exercise_target_history (exercise_id, weight, weight_unit, recorded_at)
  VALUES (NEW.id, NEW.default_weight, NEW.weight_unit, datetime('now'));
END;
`);

// Backfill exercises that existed before history tracking: their current target becomes
// their starting point (dated at creation), so improvement is measured from here on.
db.exec(`
INSERT INTO exercise_target_history (exercise_id, weight, weight_unit, recorded_at)
SELECT e.id, e.default_weight, e.weight_unit, e.created_at
FROM exercises e
WHERE e.default_weight IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM exercise_target_history h WHERE h.exercise_id = e.id)
`);
