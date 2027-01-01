# Database, Domain Models & Technical Reference (v3.3 / Schema v2)

> **Target Stack**: Expo SDK 58 + `expo-sqlite` (local-first, WAL mode, FK enforced, `PRAGMA user_version = 2`) + TypeScript 6.0 (strict).
> **Status**: Living Reference — implemented in [schema.ts](../../src/db/schema.ts), [migrations.ts](../../src/db/migrations.ts), [repository.ts](../../src/db/repository.ts), and [domain.ts](../../src/types/domain.ts). (`exercises_v1.json` holds **860 exercises / 675 animated RepDB loops**.)
> **Schema v2 Addendum (Shipped)**: Added 8 columns to `user_profile` (`display_name`, `primary_goal`, `days_per_week_goal`, `equipment_access`, `use_custom_keypad`, `high_contrast_digits`, `timer_sound_preset`, `metric_goals_json`), added 3 tables (`muscle_side_cache`, `rank_history`, `body_display_prefs`), and upgraded `syncNormalizedState()` to persist **all** FKs (`routine_id`, `plan_id`, `replaces_exercise_id`, `parent_set_id`, `trigger_session_id`) plus derived rank caches with dirty-digest guards.
> **Design Goals**: Zero backend required for V1 (cloud-sync ready via UUIDs + `updated_at` + `deleted_at`), zero silent mutations, zero black-box math, immutable workout history, safe versioned updates to the system exercise catalog.

---

## 1. SQLite Configuration & Migration Strategy

On app startup (`initDatabase()`), execute before any query:

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;
```

- **Schema Migrations**: Driven by `PRAGMA user_version` inside `db.withTransactionAsync()`. Each migration step `v → v+1` is an idempotent pure function in `src/db/migrations.ts`.
- **System Catalog Seed Versioning**: Separate from schema version! Track `catalog_version` in `app_meta`.
  - **System rows** (`is_system = 1`): Upserted by stable string slug (`id = 'sys_barbell_bench_press'`), updated safely when `bundledCatalogVersion > installedCatalogVersion`.
  - **Removed/renamed system exercises**: **Never `DELETE`**. Set `deprecated_at = ISO_TIMESTAMP` and optionally `replaced_by_id = 'sys_new_slug'`. Old sessions still resolve cleanly; exercise picker hides deprecated items by default.
  - **User rows** (`is_system = 0`): UUID primary keys (`usr_<uuid>`). Catalog updates **never** touch them. Deleting a user exercise sets `deleted_at` (soft-delete tombstone), preserving all historical `logged_sets` foreign keys!
- **Canonical Units (Zero Rounding Drift)**:
  - Store all weights internally as **integer grams (`*_g`)** (e.g., `135 lb = 61235 g`, `20 kg = 20000 g`) *plus* `entry_unit ('lb' | 'kg')` and `display_weight_text` on logged sets.
  - Store durations in **integer seconds (`*_sec`)** and distances in **integer centimeters (`*_cm`)**.
  - Store timestamps as **ISO-8601 UTC strings** + local `workout_date` (`YYYY-MM-DD`) so travel/DST never scrambles weekly calendars.

---

## 2. Production SQLite Schema (DDL)

```sql
-- 1. Metadata & User Profile
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_profile (
  id TEXT PRIMARY KEY CHECK (id = 'local_user'),
  age_years INTEGER NOT NULL CHECK (age_years BETWEEN 13 AND 110),
  sex TEXT NOT NULL CHECK (sex IN ('male', 'female', 'other')),
  rank_curve_sex TEXT NOT NULL DEFAULT 'midpoint' CHECK (rank_curve_sex IN ('male', 'female', 'midpoint')),
  preferred_unit TEXT NOT NULL DEFAULT 'lb' CHECK (preferred_unit IN ('lb', 'kg')),
  theme_mode TEXT NOT NULL DEFAULT 'system' CHECK (theme_mode IN ('system', 'light', 'dark', 'oled')),
  training_age TEXT NOT NULL CHECK (training_age IN ('sedentary', 'casual', 'consistent', 'veteran')),
  tendon_mode TEXT NOT NULL DEFAULT 'ambient' CHECK (tendon_mode IN ('ambient', 'focused', 'minimal')),
  week_start_day INTEGER NOT NULL DEFAULT 1 CHECK (week_start_day BETWEEN 0 AND 6), -- 0=Sun, 1=Mon
  keep_screen_awake INTEGER NOT NULL DEFAULT 1 CHECK (keep_screen_awake IN (0, 1)),
  auto_start_rest INTEGER NOT NULL DEFAULT 1 CHECK (auto_start_rest IN (0, 1)),
  timer_feedback TEXT NOT NULL DEFAULT 'both' CHECK (timer_feedback IN ('both', 'vibrate', 'sound', 'silent')),
  default_rest_compound_sec INTEGER NOT NULL DEFAULT 150,
  default_rest_isolation_sec INTEGER NOT NULL DEFAULT 90,
  disclaimer_accepted_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bodyweight_logs (
  id TEXT PRIMARY KEY,
  weight_g INTEGER NOT NULL CHECK (weight_g > 0),
  recorded_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_bw_recorded ON bodyweight_logs(recorded_at DESC);

CREATE TABLE IF NOT EXISTS body_measurements (
  id TEXT PRIMARY KEY,
  metric TEXT NOT NULL CHECK (metric IN (
    'bodyfat_pct','neck_cm','shoulders_cm','chest_cm','waist_cm','hips_cm',
    'bicep_l_cm','bicep_r_cm','forearm_l_cm','forearm_r_cm',
    'thigh_l_cm','thigh_r_cm','calf_l_cm','calf_r_cm'
  )),
  value REAL NOT NULL,
  recorded_at TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_bm_metric ON body_measurements(metric, recorded_at DESC);

-- Background-safe active rest timer (persists across OS suspend / force-quit)
CREATE TABLE IF NOT EXISTS rest_timer_state (
  id TEXT PRIMARY KEY CHECK (id = 'active'),
  session_id TEXT,
  exercise_id TEXT,
  duration_sec INTEGER NOT NULL,
  ends_at TEXT NOT NULL,
  is_paused INTEGER NOT NULL DEFAULT 0,
  remaining_sec_if_paused INTEGER,
  notification_id TEXT
);

-- 2. Equipment Profiles (for loadable weight rounding & plate math)
CREATE TABLE IF NOT EXISTS equipment_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  bar_weight_g INTEGER NOT NULL DEFAULT 20412,       -- 45 lb
  plates_json TEXT NOT NULL,                         -- e.g. {"lb":[45,25,10,5,2.5]}
  db_increments_json TEXT NOT NULL,                  -- e.g. {"unit":"lb","steps":[{"upTo":50,"step":5},{"upTo":150,"step":10}]}
  cable_increment_g INTEGER NOT NULL DEFAULT 2268,   -- 5 lb
  updated_at TEXT NOT NULL
);

-- 3. Exercises (System + User, strictly separated)
CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,                               -- 'sys_*' or 'usr_*'
  name TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',           -- search synonyms ("RDL", "stiff leg")
  is_system INTEGER NOT NULL CHECK (is_system IN (0, 1)),
  catalog_version INTEGER,                           -- NULL for user exercises
  equipment TEXT NOT NULL CHECK (equipment IN (
    'barbell','ez_bar','trap_bar','dumbbell','kettlebell',
    'cable','machine','smith','bodyweight','band','other'
  )),
  movement_pattern TEXT NOT NULL CHECK (movement_pattern IN (
    'squat','hinge','horizontal_push','vertical_push',
    'horizontal_pull','vertical_pull','carry','isolation','core','isometric','mobility'
  )),
  load_mode TEXT NOT NULL CHECK (load_mode IN (
    'barbell_total','dumbbell_per_hand','dumbbell_total','machine_stack',
    'bodyweight_plus','bodyweight_assisted','timed','distance_load'
  )),
  volume_multiplier INTEGER NOT NULL DEFAULT 1 CHECK (volume_multiplier IN (1, 2)),
  -- 2 = double-volume (e.g. DB logged per hand, 10 reps counts 10 reps & 2x tonnage)
  is_unilateral INTEGER NOT NULL DEFAULT 0 CHECK (is_unilateral IN (0, 1)),
  bw_coefficient REAL NOT NULL DEFAULT 0.0,          -- pullup ~0.95, pushup ~0.68, dip ~0.95
  default_increment_g INTEGER NOT NULL DEFAULT 2268, -- 5 lb
  default_bar_weight_g INTEGER,                      -- override for EZ/trap/women's bar
  default_rest_sec INTEGER NOT NULL DEFAULT 90,
  is_compound INTEGER NOT NULL DEFAULT 0,
  rank_eligible INTEGER NOT NULL DEFAULT 1,
  -- Tendon mapping precision tier (transparent to UI!)
  mapping_confidence TEXT NOT NULL DEFAULT 'generic' CHECK (mapping_confidence IN ('curated', 'mapped', 'generic')),
  stress_type TEXT NOT NULL DEFAULT 'dynamic' CHECK (stress_type IN (
    'dynamic','long_length_tensile','compressive','shear','isometric','eccentric_heavy'
  )),
  tendon_multiplier REAL NOT NULL DEFAULT 1.0,
  instructions TEXT NOT NULL DEFAULT '',
  deprecated_at TEXT,
  replaced_by_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ex_name ON exercises(name);
CREATE INDEX IF NOT EXISTS idx_ex_system ON exercises(is_system, deprecated_at, deleted_at);

-- Many-to-many Muscle Weights (11 clean user-facing body areas)
CREATE TABLE IF NOT EXISTS exercise_muscle_weights (
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  body_area_id TEXT NOT NULL CHECK (body_area_id IN (
    'chest','back','shoulders','biceps','triceps','forearms',
    'core','quads','hamstrings','glutes','calves'
  )),
  weight REAL NOT NULL CHECK (weight > 0 AND weight <= 1.0),
  is_primary INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (exercise_id, body_area_id)
);

-- 4. Structural Tendon / Joint Anchors (8 clean anchors resolving overlap like Biceps!)
CREATE TABLE IF NOT EXISTS tendon_anchors (
  id TEXT PRIMARY KEY CHECK (id IN (
    'shoulder_complex','elbow_anterior_flexor','elbow_posterior_extensor','wrist_grip',
    'spine_core','hip_posterior','knee_patellar_quad','ankle_achilles'
  )),
  display_name TEXT NOT NULL,
  anatomical_note TEXT NOT NULL,                     -- e.g. "Distal biceps tendon + common flexor"
  benchmark_exercise_id TEXT REFERENCES exercises(id),
  benchmark_source_type TEXT NOT NULL CHECK (benchmark_source_type IN (
    'clinical_norm','bw_coaching_benchmark'
  )),
  default_cooldown_hours INTEGER NOT NULL DEFAULT 36
);

CREATE TABLE IF NOT EXISTS exercise_tendon_weights (
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  tendon_id TEXT NOT NULL REFERENCES tendon_anchors(id) ON DELETE CASCADE,
  weight REAL NOT NULL CHECK (weight > 0 AND weight <= 1.0),
  side_sensitivity TEXT NOT NULL DEFAULT 'symmetric' CHECK (side_sensitivity IN (
    'symmetric','mixed_grip_supinated','unilateral'
  )),
  note TEXT,                                         -- e.g. "High stretch load at bottom"
  PRIMARY KEY (exercise_id, tendon_id)
);

-- 5. Parametric Strength Standards (offline age/BW/sex percentiles!)
CREATE TABLE IF NOT EXISTS strength_standard_curves (
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  sex TEXT NOT NULL CHECK (sex IN ('male', 'female')),
  metric TEXT NOT NULL CHECK (metric IN ('e1rm_g', 'bw_reps', 'hold_sec')),
  -- Stores piecewise BW ratio breakpoints [p05, p20, p50, p80, p95] + allometric slope
  curve_params_json TEXT NOT NULL,
  source_badge TEXT NOT NULL CHECK (source_badge IN (
    'population_norm','bw_parametric','clinical_norm','bw_coaching_benchmark'
  )),
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (exercise_id, sex, metric)
);

-- 6. Tendon Runtime State & Morning 24h Checks
CREATE TABLE IF NOT EXISTS tendon_state (
  tendon_id TEXT PRIMARY KEY REFERENCES tendon_anchors(id) ON DELETE CASCADE,
  score INTEGER NOT NULL DEFAULT 300 CHECK (score BETWEEN 1 AND 1000),
  confidence TEXT NOT NULL DEFAULT 'estimated' CHECK (confidence IN (
    'estimated','calibrated','verified','flagged'
  )),
  recovery_status TEXT NOT NULL DEFAULT 'ready' CHECK (recovery_status IN (
    'ready','awaiting_24h_check','adapting'
  )),
  acute_load_7d REAL NOT NULL DEFAULT 0,
  chronic_load_28d REAL NOT NULL DEFAULT 0,
  acwr REAL NOT NULL DEFAULT 1.0,
  ready_at TEXT,
  last_stimulus_at TEXT,
  pending_check_due_at TEXT,
  pending_check_session_id TEXT,
  clean_weeks_streak INTEGER NOT NULL DEFAULT 0,
  baseline_test_value REAL,
  latest_test_value REAL,
  latest_morning_pain INTEGER,
  affected_side TEXT NOT NULL DEFAULT 'none' CHECK (affected_side IN ('none','left','right','both')),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS morning_checks (
  id TEXT PRIMARY KEY,
  tendon_id TEXT NOT NULL REFERENCES tendon_anchors(id),
  side TEXT NOT NULL DEFAULT 'both' CHECK (side IN ('both','left','right')),
  trigger_session_id TEXT,
  pain_score INTEGER NOT NULL CHECK (pain_score BETWEEN 0 AND 10),
  stiffness_minutes INTEGER,
  zone_result TEXT NOT NULL CHECK (zone_result IN ('green','amber','red')),
  recorded_at TEXT NOT NULL
);

-- 7. Declarative, User-Editable Progression Rules (Zero Black Box!)
CREATE TABLE IF NOT EXISTS progression_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0,
  engine TEXT NOT NULL CHECK (engine IN (
    'none','linear','double_classic','double_dynamic','triple',
    'reps_sum','stage_gzclp','wave_531','rpe_autoreg','apre','tendon_iso_eccentric'
  )),
  -- Explicit JSON params documented in Section 4 (increment, repMin/Max, failLimit, deloadPct, etc.)
  params_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 8. Routines (Reusable Workout Templates)
CREATE TABLE IF NOT EXISTS routines (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_system INTEGER NOT NULL DEFAULT 0,
  goal_tag TEXT CHECK (goal_tag IN ('strength','hypertrophy','hybrid','longevity','tendon_armor','home')),
  estimated_minutes INTEGER NOT NULL DEFAULT 45,
  folder TEXT,
  archived_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS routine_exercises (
  id TEXT PRIMARY KEY,
  routine_id TEXT NOT NULL REFERENCES routines(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  position INTEGER NOT NULL,
  superset_group_id TEXT,                            -- NULL = standalone; shared ID = superset/circuit
  tier_label TEXT CHECK (tier_label IN ('T1','T2','T3','tendon','warmup')),
  progression_rule_id TEXT REFERENCES progression_rules(id),
  -- Per-exercise target overrides updated ONLY upon user-approved progression
  target_sets INTEGER NOT NULL DEFAULT 3,
  target_rep_min INTEGER,
  target_rep_max INTEGER,
  target_weight_g INTEGER,
  target_duration_sec INTEGER,
  target_rpe REAL,
  tempo TEXT,                                        -- '3-1-1-0'
  rest_sec INTEGER NOT NULL DEFAULT 90,
  notes TEXT NOT NULL DEFAULT '',
  -- Persistent runtime state for multi-session progression engines (e.g. failureCount, stage, TM)
  progression_state_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_re_routine ON routine_exercises(routine_id, position);

CREATE TABLE IF NOT EXISTS routine_exercise_sets (
  id TEXT PRIMARY KEY,
  routine_exercise_id TEXT NOT NULL REFERENCES routine_exercises(id) ON DELETE CASCADE,
  set_index INTEGER NOT NULL,
  set_type TEXT NOT NULL DEFAULT 'working' CHECK (set_type IN (
    'warmup','working','amrap','dropset','failure','isometric_hold','myorep'
  )),
  target_weight_g INTEGER,
  target_reps INTEGER,
  target_duration_sec INTEGER,
  target_rpe REAL,
  pct_of_tm REAL                                     -- used by 5/3/1 & percentage waves
);

-- 9. Plans / Programs (Weekly & Multi-Week Schedules)
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_system INTEGER NOT NULL DEFAULT 0,
  level TEXT CHECK (level IN ('beginner','intermediate','advanced','all')),
  days_per_week INTEGER NOT NULL,
  cycle_weeks INTEGER NOT NULL DEFAULT 1,
  default_schedule_mode TEXT NOT NULL DEFAULT 'rolling' CHECK (default_schedule_mode IN ('rolling','calendar')),
  default_missed_policy TEXT NOT NULL DEFAULT 'shift_next' CHECK (default_missed_policy IN ('shift_next','skip','roll_window')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS plan_weeks (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  week_number INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  is_deload INTEGER NOT NULL DEFAULT 0,
  deload_volume_pct REAL NOT NULL DEFAULT 1.0,       -- e.g. 0.60 = 60% of working sets
  deload_intensity_pct REAL NOT NULL DEFAULT 1.0,    -- e.g. 0.90 = 90% weight
  UNIQUE (plan_id, week_number)
);

CREATE TABLE IF NOT EXISTS plan_day_slots (
  id TEXT PRIMARY KEY,
  plan_week_id TEXT NOT NULL REFERENCES plan_weeks(id) ON DELETE CASCADE,
  day_index INTEGER NOT NULL CHECK (day_index BETWEEN 0 AND 6),
  routine_id TEXT REFERENCES routines(id),           -- NULL = explicit Rest Day
  label TEXT NOT NULL DEFAULT '',
  is_optional_bonus INTEGER NOT NULL DEFAULT 0       -- e.g. optional tendon armor day
);

CREATE TABLE IF NOT EXISTS active_plan_state (
  id TEXT PRIMARY KEY CHECK (id = 'active'),
  plan_id TEXT NOT NULL REFERENCES plans(id),
  schedule_mode TEXT NOT NULL CHECK (schedule_mode IN ('rolling','calendar')),
  missed_day_policy TEXT NOT NULL CHECK (missed_day_policy IN ('shift_next','skip','roll_window')),
  pinned_weekdays_json TEXT,                         -- e.g. [1,2,4,5] for Mon/Tue/Thu/Fri
  current_week_number INTEGER NOT NULL DEFAULT 1,
  current_slot_cursor INTEGER NOT NULL DEFAULT 0,    -- pointer into rolling queue
  started_at TEXT NOT NULL,
  paused_at TEXT,
  updated_at TEXT NOT NULL
);

-- 10. Runtime Sessions (Immutable Snapshots for Diffing & History Integrity!)
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  routine_id TEXT REFERENCES routines(id),
  plan_id TEXT REFERENCES plans(id),
  plan_week_number INTEGER,
  name TEXT NOT NULL,
  workout_date TEXT NOT NULL,                        -- local YYYY-MM-DD
  started_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','discarded')),
  is_paused INTEGER NOT NULL DEFAULT 0 CHECK (is_paused IN (0, 1)),
  paused_at TEXT,
  paused_duration_sec INTEGER NOT NULL DEFAULT 0,
  is_imported INTEGER NOT NULL DEFAULT 0 CHECK (is_imported IN (0, 1)),
  import_source TEXT,                                -- 'hevy_csv' | 'strong_csv' | NULL
  -- Exact frozen copy of routine exercises/sets at start -> enables lossless diffing!
  routine_snapshot_json TEXT,
  bodyweight_at_session_g INTEGER,
  total_volume_g INTEGER NOT NULL DEFAULT 0,
  total_working_sets INTEGER NOT NULL DEFAULT 0,
  total_tut_sec INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ses_completed ON sessions(status, completed_at DESC);

CREATE TABLE IF NOT EXISTS session_exercises (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  routine_exercise_id TEXT,
  position INTEGER NOT NULL,
  origin TEXT NOT NULL DEFAULT 'template' CHECK (origin IN ('template','added','swapped')),
  replaces_exercise_id TEXT REFERENCES exercises(id),
  swap_scope TEXT CHECK (swap_scope IN ('today_only','update_routine')),
  superset_group_id TEXT,
  tempo TEXT,
  routine_note_snapshot TEXT NOT NULL DEFAULT '',    -- tier 2: cue copied from Routine
  notes TEXT NOT NULL DEFAULT ''                     -- tier 3: today's session note
);

CREATE TABLE IF NOT EXISTS logged_sets (
  id TEXT PRIMARY KEY,
  session_exercise_id TEXT NOT NULL REFERENCES session_exercises(id) ON DELETE CASCADE,
  parent_set_id TEXT REFERENCES logged_sets(id) ON DELETE CASCADE,
  set_index INTEGER NOT NULL,
  set_type TEXT NOT NULL DEFAULT 'working' CHECK (set_type IN (
    'warmup','working','amrap','dropset','failure','isometric_hold','myorep'
  )),
  side TEXT NOT NULL DEFAULT 'both' CHECK (side IN ('both','left','right')),
  weight_g INTEGER,
  entry_unit TEXT NOT NULL DEFAULT 'lb' CHECK (entry_unit IN ('lb','kg')),
  volume_multiplier_snapshot INTEGER NOT NULL DEFAULT 1, -- frozen from exercise at log time!
  reps INTEGER,
  duration_sec INTEGER,
  distance_cm INTEGER,
  rir REAL CHECK (rir IS NULL OR (rir >= 0 AND rir <= 5)),
  rpe REAL CHECK (rpe IS NULL OR (rpe >= 5 AND rpe <= 10)),
  tempo TEXT,
  pain_score INTEGER CHECK (pain_score IS NULL OR (pain_score BETWEEN 0 AND 10)),
  e1rm_g INTEGER,                                    -- computed on completion (working/amrap/failure)
  set_volume_g INTEGER NOT NULL DEFAULT 0,           -- weight_g * reps * volume_multiplier_snapshot
  is_pr_e1rm INTEGER NOT NULL DEFAULT 0,
  is_pr_volume INTEGER NOT NULL DEFAULT 0,
  is_completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sets_exercise ON logged_sets(session_exercise_id, set_index);

-- 11. Progression Proposals (Mandatory User Verification Queue!)
CREATE TABLE IF NOT EXISTS progression_proposals (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  routine_exercise_id TEXT NOT NULL REFERENCES routine_exercises(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  rule_engine TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending','accepted','modified','held','deferred','tendon_paused'
  )),
  -- Transparent audit explanation (zero black box!)
  reason_code TEXT NOT NULL,                         -- e.g. 'DOUBLE_PROG_TOP_HIT', 'LP_STALL_DELOAD', 'TENDON_ACWR_HIGH'
  reason_human TEXT NOT NULL,
  tendon_warning_level TEXT NOT NULL DEFAULT 'none' CHECK (tendon_warning_level IN ('none','info','amber','red')),
  tendon_id TEXT REFERENCES tendon_anchors(id),
  -- Standard vs Tendon-Adapted options
  current_payload_json TEXT NOT NULL,                -- {weightG, repMin, repMax, sets, stage, tmG, holdSec}
  proposed_payload_json TEXT NOT NULL,               -- primary muscle-progression suggestion
  safe_alternative_json TEXT,                        -- tendon-safe adapted weight/tempo suggestion!
  user_final_payload_json TEXT,                      -- what user actually approved
  resolved_at TEXT,
  created_at TEXT NOT NULL
);

-- 12. Materialized Rank Caches (O(1) Bodygraph rendering)
CREATE TABLE IF NOT EXISTS exercise_rank_cache (
  exercise_id TEXT PRIMARY KEY REFERENCES exercises(id) ON DELETE CASCADE,
  best_e1rm_90d_g INTEGER,
  all_time_pr_e1rm_g INTEGER,
  score_1000 INTEGER NOT NULL DEFAULT 0,
  percentile REAL NOT NULL DEFAULT 0,
  tier TEXT NOT NULL DEFAULT 'wood',
  sub_tier INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS area_rank_cache (
  body_area_id TEXT PRIMARY KEY,
  score_1000 INTEGER NOT NULL DEFAULT 0,
  tier TEXT NOT NULL DEFAULT 'wood',
  sub_tier INTEGER NOT NULL DEFAULT 1,
  top_exercises_json TEXT NOT NULL DEFAULT '[]',     -- shows exact formula inputs to user!
  updated_at TEXT NOT NULL
);
```

---

## 3. Critical Algorithms & Exact Edge-Case Logic

### A. Double-Volume & E1RM Calculation (Per-Hand Dumbbells & Unilateral)
```ts
export function computeSetVolumeGrams(
  weightG: number,
  reps: number,
  volumeMultiplier: 1 | 2,
  side: 'both' | 'left' | 'right'
): number {
  // If user explicitly split Left and Right into two separate rows, each row is ALREADY 1 side -> force 1x!
  const effectiveMultiplier = side === 'both' ? volumeMultiplier : 1;
  return Math.round(weightG * reps * effectiveMultiplier);
}

export function computeEffectiveLoadGrams(
  exercise: Pick<Exercise, 'loadMode' | 'bwCoefficient'>,
  loggedWeightG: number,
  bodyweightG: number
): number {
  switch (exercise.loadMode) {
    case 'bodyweight_plus':
      return Math.round(bodyweightG * exercise.bwCoefficient + loggedWeightG);
    case 'bodyweight_assisted':
      return Math.max(0, Math.round(bodyweightG * exercise.bwCoefficient - loggedWeightG));
    case 'dumbbell_per_hand':
    case 'dumbbell_total':
    case 'barbell_total':
    case 'machine_stack':
      return loggedWeightG;
    case 'timed':
    case 'distance_load':
      return loggedWeightG;
  }
}

export function computeE1rmGrams(
  effectiveLoadG: number,
  reps: number,
  rir: number | null,
  setType: SetType
): number | null {
  if (!['working', 'amrap', 'failure'].includes(setType) || reps <= 0 || effectiveLoadG <= 0) {
    return null;
  }
  const adjustedRir = setType === 'failure' ? 0 : Math.min(5, Math.max(0, rir ?? 0));
  const effectiveReps = Math.min(30, reps + adjustedRir);
  if (effectiveReps === 1) return Math.round(effectiveLoadG);
  return Math.round(effectiveLoadG * (1 + effectiveReps / 30));
}
```
*Double-volume nuance*: If a user does **Dumbbell Curl `35 lb`, `10 reps`** with `side: 'both'` and `volumeMultiplier: 2`:
- Displayed reps: **`10`** (never inflated to `20`!)
- Total volume: **`35 × 10 × 2 = 700 lb`**
- e1RM for strength ranking: uses **`35 lb / hand`** against the Dumbbell Curl per-hand curve (never compared against barbell total!).
- If the user toggles **`Split L/R`** (`side: 'left'`, `side: 'right'`), volume automatically avoids double-counting (`35 × 10 × 1` + `35 × 10 × 1 = 700 lb`!).

### B. Session-vs-Routine Diffing Algorithm (For Post-Workout Batch Review)
When a session starts from a `routine_id`, freeze `routine_snapshot_json`. On save:
- **`unchanged`**: Same `exercise_id`, same set count, hit target reps & weight.
- **`modified_set`**: Load or rep delta vs template (e.g., `+5 lb`, `-2 reps`).
- **`added_set` / `removed_set`**: Faint `+1 set` / `-1 set` pill in review card.
- **`added_exercise`**: `origin === 'added'` (not in template; offers *"Add to routine?"*).
- **`swapped_exercise`**: `origin === 'swapped'` (shows `Replaced: Barbell Bench`; respects `swap_scope` choice!).
- **PR Badges**: Computed strictly from *completed working/amrap/failure sets* against prior `exercise_rank_cache.all_time_pr_e1rm_g` and max set volume (warmups never trigger fake PRs!).

### C. Declarative `params_json` Schemas (Fluid, Non-Hardcoded Progression)
```ts
export type ProgressionParams =
  | { engine: 'none' }
  | { engine: 'linear'; incrementG: number; failThreshold: number; deloadPct: number; minSetsRequired: number }
  | { engine: 'double_classic'; repMin: number; repMax: number; incrementG: number; stallLimit: number; deloadPct: number }
  | { engine: 'double_dynamic'; repMin: number; repMax: number; incrementG: number; mode: 'per_set' | 'top_set_driven' }
  | { engine: 'triple'; setsMin: number; setsMax: number; repMin: number; repMax: number; incrementG: number }
  | { engine: 'reps_sum'; totalRepsThreshold: number; incrementG: number }
  | { engine: 'stage_gzclp'; tier: 'T1' | 'T2'; incrementG: number; resetPct: number }
  | { engine: 'wave_531'; trainingMaxG: number; upperOrLowerStepG: number; minWeek3AmrapReps: number }
  | { engine: 'rpe_autoreg'; targetRpe: number; bumpThresholdPct: number; pullbackPct: number; incrementG: number }
  | { engine: 'apre'; mode: '6rm' | '10rm'; stepG: number }
  | { engine: 'tendon_iso_eccentric'; holdMinSec: number; holdMaxSec: number; holdStepSec: number; loadStepG: number; painGreenMax: number; painRedMin: number; redDeloadPct: number };
```

### D. Anticipated Tendon Warning & Safe Weight Suggestion Algorithm
Instead of a surprise red popup after the fact, risk is driven by **3 transparent inputs** users can see ambiently *before* and *during* the workout:

1. **Acute:Chronic Workload Ratio (`ACWR`)** per tendon:
   - `acuteLoad7d` = sum of valid tendon stimulus `S` in last 7 days.
   - `chronicLoad28d` = weekly average of `S` over last 28 days (seeded from starter prior on Day 1 so Week 1 doesn't divide by zero!).
   - `ACWR = acuteLoad7d / max(floor, chronicLoad28d)`.
   - `ACWR ≤ 1.25` → **Green** | `1.26–1.49` → **Amber (Ramping fast)** | `≥ 1.50` → **Red (Workload spike)**.
2. **Engine : Chassis Gap (`Gap = M_linked - T`)**:
   - `Gap ≤ 80` → **Balanced** | `81–150` → **Lagging** | `> 150` → **High Strain**.
3. **24h Pain Response** (`latest_morning_pain` or inline set `pain_score`):
   - `0–2` → **Green** | `3–4` → **Amber** | `5+` → **Red (Flagged)**.

**Safe Weight Adaptation Formula (when Amber or Red triggers during progression)**:
```ts
// Primary suggestion (what the muscle engine earned)
const standardWeightG = roundToLoadable(rawMuscleTargetG, equipmentProfile, exercise);

// Tendon-adapted alternative (never arbitrary!)
if (warningLevel === 'amber') {
  // Option: Hold weight steady OR take smaller step + prescribe controlled 3s eccentric
  safeAlternative = {
    weightG: currentWeightG,
    repDelta: +1,           // progress via reps/control instead of peak load jump
    tempo: '3-1-1-0',
    reason: 'Tendon ACWR is ramping (1.3×). Build reps with a 3s lower before jumping weight.',
  };
} else if (warningLevel === 'red') {
  // Acute spike or pain >= 5/10: pull back peak strain by 15% (10-20% range) OR swap to iso
  const deloadFactor = latestPain >= 5 ? 0.80 : 0.88;
  safeAlternative = {
    weightG: roundToLoadable(currentWeightG * deloadFactor, equipmentProfile, exercise),
    tempo: '3-2-1-0',
    isometricOption: { sets: 3, durationSec: 35, rpe: 6 },
    reason: latestPain >= 5
      ? 'Morning joint pain 5+/10 logged. Pulling peak strain back 20% to keep training pain-free.'
      : 'Weekly tendon load spiked >1.5×. Holding load at -12% with slow tempo protects remodeling.',
  };
}
```
> *Notice the UX magic*: Because the user sees the tiny tendon indicator dot (Emerald / Amber / Coral) **on the exercise row before Set 1**, **next to the progression badge**, and **inside the ambient Bodygraph**, the suggested adaptation in the Batch Review card feels **expected, intelligent, and earned** — never random or abrupt.

---

## 4. Strength Level & Open Exercise Data Sourcing Strategy

### Legal & Practical Architecture (Zero Scraping Violation!)
- **Exercise Catalog (~300–350 pre-seeded exercises)**:
  - Source base JSON from **`yuhonas/free-exercise-db`** (GitHub, **Unlicense / Public Domain**, 800+ validated exercises with equipment, primary/secondary muscles, instructions, and images).
  - Curate the **top ~320 practical gym/home/longevity exercises** into `src/db/seeds/exercises_v1.json` with a build-time Node script that assigns:
    - Exact `load_mode`, `volume_multiplier`, `default_increment_g`, `bw_coefficient`
    - `muscle_weights` across our 11 body areas
    - `tendon_weights` across our 8 tendon anchors:
      - **~55 core exercises** → `mapping_confidence: 'curated'` (high tendon scoring weight `1.0×`, hand-verified biomechanics!)
      - **~265 remaining exercises** → `mapping_confidence: 'mapped'` or `'generic'` (derived deterministically from primary muscle + movement pattern + equipment; damped tendon impact `0.35–0.65×` so they contribute transparently without overpowering curated science!).
- **Age / Bodyweight / Sex Strength Standards (`Wood → Olympian`)**:
  - **Do NOT scrape Strength Level's proprietary HTML/database** (copyright & ToS risk).
  - Instead, build **parametric allometric curves** anchored to published open standards:
    - Strength Level's public percentile definition (`Beg 5% · Nov 20% · Int 50% · Adv 80% · Elite 95%`)
    - Publicly known bodyweight multipliers for key anchor lifts (Squat, Bench, Deadlift, OHP, Row, Pull-Up, etc.)
    - Continuous **DOTS / Wilks / allometric bodyweight scaling** (so a 130 lb lifter and a 230 lb lifter are scored fairly!)
    - Continuous **McCulloch-style age scaling** (`100%` for 18–39, ~`92%` for 40–49, ~`83%` for 50–59, ~`72%` for 60+; junior scaling `<23`).
    - Derived ratios for secondary/accessory lifts (e.g., Incline Bench `~0.82×` Flat Bench, DB Bench per hand `~0.38×` Flat Barbell Bench) so **all 320 exercises** give realistic offline percentiles on Day 1 with **zero backend**.
    - Log `source_badge` honestly: `population_norm` (anchors), `bw_parametric` (derived accessories), `clinical_norm` (Achilles HRET / Grip), `bw_coaching_benchmark` (non-normed tendons).

---

## 5. Pre-Seeded Plans & Routines Implementation Checklist

Seed script (`src/db/seeds/plans_v1.json`) ships all 7 flagship plans + 5 Tendon Armor micro-routines on first launch:
1. **Bulletproof Hypertrophy** (3- or 4-day, 6 wk + deload) — *Signature*
2. **Foundational 3-Day Full Body (5×5 LP)**
3. **GZCLP** (3- or 4-day tiered linear w/ stage machine)
4. **Upper / Lower (PHUL-Style)** (4-day, 8 wk + deload)
5. **5/3/1 Training Max Wave** (4-day, 4 wk wave + deload)
6. **Push / Pull / Legs (PPL 6-Day)** (with automatic tendon overlap alerts!)
7. **Hybrid Runner / Lifter** (2-day sustainable full body + Achilles/Patellar shield)
8. **Standalone Routines**: Push, Pull, Legs, Upper A/B, Lower A/B, Full Body A/B/C, Home Zero-Equipment, + 5 Tendon Armor finishers (`Knee Shield`, `Achilles Armor`, `Elbow & Grip`, `Shoulder & Cuff`, `Hip & Spine`).
