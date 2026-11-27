// One-off: set the STARTING target weight of a user's exercises (from their original notes),
// dated at the day each exercise was created. Current targets are left untouched.
//
//   node scripts/set-start-targets.js <username>          # preview only
//   node scripts/set-start-targets.js <username> --apply  # write changes
//
// Safe to run more than once.
import { db } from '../src/db.js';

// Exercise name (as in the app) -> first weight from the original notes (kg).
const START_WEIGHTS = {
  // Push
  'Smith Machine Incline Bench Press (30°)': 6.25,
  'Incline Smith Machine Shoulder Press (60°)': 6.25,
  'Tricep Cable V-Bar Pushdown': 8.75,
  'Pec Dec Flys / Chest Press Machine': 18.75,
  'Dumbbell Lateral Raises': 2,
  // Pull
  'Mag Lat Pulldown (Wide Grip)': 15,
  'Machine Row (Stand 5)': 7.5,
  'SA Cable Lat Pulldown (90°)': 7.5,
  'EZ Bar Preacher Curl (Stand 4)': 0,
  'Close Grip Machine Row / Wide Grip Seated Cable Row': 7.5,
  'Seated Supported DB Bicep Curl (60°)': 6,
  'Smith Machine T-Bar Row (45°) / Close Grip Machine Row': 7.5,
  'DB Hammer Curl Variations': 8,
  'Reverse Pec Deck / Rear Delt Fly': 7.5,
  'Cable Straight Bar Forearm Curl': 10,
  // Leg Day A
  'Barbell RDL (slow)': 0,
  'Squat': 8,
  'Single Leg Calf Raises (Stand 8)': 20,
  'Seated Hamstring Curl': 15,
  'Leg Extension': 15,
  'Seated Adductors': 30,
  'Seated Abductors': 30,
};

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const lookup = new Map(Object.entries(START_WEIGHTS).map(([k, v]) => [norm(k), v]));

const [username, flag] = process.argv.slice(2);
const apply = flag === '--apply';
if (!username) {
  console.error('Usage: node scripts/set-start-targets.js <username> [--apply]');
  process.exit(1);
}
const user = db.prepare('SELECT id, username FROM users WHERE username = ? COLLATE NOCASE').get(username);
if (!user) {
  console.error(`No user "${username}". Users: ${db.prepare('SELECT username FROM users').all().map((u) => u.username).join(', ')}`);
  process.exit(1);
}

const exercises = db
  .prepare(
    `SELECT e.* FROM exercises e JOIN days d ON d.id = e.day_id
     WHERE d.user_id = ? ORDER BY d.day_order, d.id, e.exercise_order, e.id`
  )
  .all(user.id);

const history = db.prepare('SELECT * FROM exercise_target_history WHERE exercise_id = ? ORDER BY recorded_at, id');
const setFirst = db.prepare('UPDATE exercise_target_history SET weight = ?, recorded_at = ? WHERE id = ?');
const insert = db.prepare(
  'INSERT INTO exercise_target_history (exercise_id, weight, weight_unit, recorded_at) VALUES (?, ?, ?, ?)'
);

const unmatched = [];
const run = db.transaction(() => {
  for (const ex of exercises) {
    const start = lookup.get(norm(ex.name));
    if (start === undefined) {
      unmatched.push(ex.name);
      continue;
    }
    const rows = history.all(ex.id);
    const date = ex.created_at.slice(0, 10);
    console.log(`${ex.name}: start ${start}${ex.weight_unit} (${date}) -> now ${ex.default_weight ?? '—'}${ex.weight_unit}`);
    if (!apply) continue;
    if (rows.length === 0) {
      insert.run(ex.id, start, ex.weight_unit, ex.created_at);
    } else {
      setFirst.run(start, ex.created_at, rows[0].id);
    }
    // If the only history row was the starting point, the current target still needs its own row.
    if (rows.length <= 1 && ex.default_weight != null && ex.default_weight !== start) {
      insert.run(ex.id, ex.default_weight, ex.weight_unit, rows[0]?.recorded_at > ex.created_at ? rows[0].recorded_at : new Date().toISOString().slice(0, 19).replace('T', ' '));
    }
  }
});
run();

if (unmatched.length) console.log(`\nNo starting weight in the notes for: ${unmatched.join(', ')}`);
console.log(apply ? '\nDone. Restart not needed.' : '\nPreview only. Re-run with --apply to save.');
