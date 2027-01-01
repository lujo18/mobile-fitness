// Complete SQLite schema DDL (v1) matching docs/DATABASE_AND_MODELS.md (all critical fixes included).

export const SCHEMA_V1_SQL = `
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
  week_start_day INTEGER NOT NULL DEFAULT 1 CHECK (week_start_day BETWEEN 0 AND 6),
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

CREATE TABLE IF NOT EXISTS equipment_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0,
  bar_weight_g INTEGER NOT NULL DEFAULT 20412,
  plates_json TEXT NOT NULL,
  db_increments_json TEXT NOT NULL,
  cable_increment_g INTEGER NOT NULL DEFAULT 2268,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',
  is_system INTEGER NOT NULL CHECK (is_system IN (0, 1)),
  catalog_version INTEGER,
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
  is_unilateral INTEGER NOT NULL DEFAULT 0 CHECK (is_unilateral IN (0, 1)),
  bw_coefficient REAL NOT NULL DEFAULT 0.0,
  default_increment_g INTEGER NOT NULL DEFAULT 2268,
  default_bar_weight_g INTEGER,
  default_rest_sec INTEGER NOT NULL DEFAULT 90,
  is_compound INTEGER NOT NULL DEFAULT 0,
  rank_eligible INTEGER NOT NULL DEFAULT 1,
  reference_curve_exercise_id TEXT REFERENCES exercises(id),
  mapping_confidence TEXT NOT NULL DEFAULT 'generic' CHECK (mapping_confidence IN ('curated', 'mapped', 'generic')),
  stress_type TEXT NOT NULL DEFAULT 'dynamic' CHECK (stress_type IN (
    'dynamic','long_length_tensile','compressive','shear','isometric','eccentric_heavy'
  )),
  tendon_multiplier REAL NOT NULL DEFAULT 1.0,
  instructions TEXT NOT NULL DEFAULT '',
  deprecated_at TEXT,
  replaced_by_id TEXT,
  cloned_from_id TEXT REFERENCES exercises(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_ex_name ON exercises(name);
CREATE INDEX IF NOT EXISTS idx_ex_system ON exercises(is_system, deprecated_at, deleted_at);

CREATE TABLE IF NOT EXISTS exercise_user_prefs (
  exercise_id TEXT PRIMARY KEY REFERENCES exercises(id) ON DELETE CASCADE,
  pinned_note TEXT NOT NULL DEFAULT '',
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  unit_override TEXT CHECK (unit_override IN ('lb', 'kg')),
  rest_sec_override INTEGER,
  increment_override_g INTEGER,
  last_performed_at TEXT,
  updated_at TEXT NOT NULL
);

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

CREATE TABLE IF NOT EXISTS tendon_anchors (
  id TEXT PRIMARY KEY CHECK (id IN (
    'shoulder_complex','elbow_anterior_flexor','elbow_posterior_extensor','wrist_grip',
    'spine_core','hip_posterior','knee_patellar_quad','ankle_achilles'
  )),
  display_name TEXT NOT NULL,
  anatomical_note TEXT NOT NULL,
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
  note TEXT,
  PRIMARY KEY (exercise_id, tendon_id)
);

CREATE TABLE IF NOT EXISTS strength_standard_curves (
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  sex TEXT NOT NULL CHECK (sex IN ('male', 'female')),
  metric TEXT NOT NULL CHECK (metric IN ('e1rm_g', 'bw_reps', 'hold_sec')),
  curve_params_json TEXT NOT NULL,
  source_badge TEXT NOT NULL CHECK (source_badge IN (
    'population_norm','bw_parametric','clinical_norm','bw_coaching_benchmark'
  )),
  version INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (exercise_id, sex, metric)
);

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

CREATE TABLE IF NOT EXISTS progression_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_system INTEGER NOT NULL DEFAULT 0,
  engine TEXT NOT NULL CHECK (engine IN (
    'none','linear','double_classic','double_dynamic','triple',
    'reps_sum','stage_gzclp','wave_531','rpe_autoreg','apre','tendon_iso_eccentric'
  )),
  params_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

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
  superset_group_id TEXT,
  tier_label TEXT CHECK (tier_label IN ('T1','T2','T3','tendon','warmup')),
  progression_rule_id TEXT REFERENCES progression_rules(id),
  target_sets INTEGER NOT NULL DEFAULT 3,
  target_rep_min INTEGER,
  target_rep_max INTEGER,
  target_weight_g INTEGER,
  target_duration_sec INTEGER,
  target_rpe REAL,
  tempo TEXT,
  rest_sec INTEGER NOT NULL DEFAULT 90,
  notes TEXT NOT NULL DEFAULT '',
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
  pct_of_tm REAL
);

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
  deload_volume_pct REAL NOT NULL DEFAULT 1.0,
  deload_intensity_pct REAL NOT NULL DEFAULT 1.0,
  UNIQUE (plan_id, week_number)
);

CREATE TABLE IF NOT EXISTS plan_day_slots (
  id TEXT PRIMARY KEY,
  plan_week_id TEXT NOT NULL REFERENCES plan_weeks(id) ON DELETE CASCADE,
  day_index INTEGER NOT NULL CHECK (day_index BETWEEN 0 AND 6),
  routine_id TEXT REFERENCES routines(id),
  label TEXT NOT NULL DEFAULT '',
  is_optional_bonus INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS active_plan_state (
  id TEXT PRIMARY KEY CHECK (id = 'active'),
  plan_id TEXT NOT NULL REFERENCES plans(id),
  schedule_mode TEXT NOT NULL CHECK (schedule_mode IN ('rolling','calendar')),
  missed_day_policy TEXT NOT NULL CHECK (missed_day_policy IN ('shift_next','skip','roll_window')),
  pinned_weekdays_json TEXT,
  current_week_number INTEGER NOT NULL DEFAULT 1,
  current_slot_cursor INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  paused_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  routine_id TEXT REFERENCES routines(id),
  plan_id TEXT REFERENCES plans(id),
  plan_week_number INTEGER,
  name TEXT NOT NULL,
  workout_date TEXT NOT NULL,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed','discarded')),
  is_paused INTEGER NOT NULL DEFAULT 0 CHECK (is_paused IN (0, 1)),
  paused_at TEXT,
  paused_duration_sec INTEGER NOT NULL DEFAULT 0,
  is_imported INTEGER NOT NULL DEFAULT 0 CHECK (is_imported IN (0, 1)),
  import_source TEXT,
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
  routine_note_snapshot TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT ''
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
  volume_multiplier_snapshot INTEGER NOT NULL DEFAULT 1,
  reps INTEGER,
  duration_sec INTEGER,
  distance_cm INTEGER,
  rir REAL CHECK (rir IS NULL OR (rir >= 0 AND rir <= 5)),
  rpe REAL CHECK (rpe IS NULL OR (rpe >= 5 AND rpe <= 10)),
  tempo TEXT,
  pain_score INTEGER CHECK (pain_score IS NULL OR (pain_score BETWEEN 0 AND 10)),
  e1rm_g INTEGER,
  set_volume_g INTEGER NOT NULL DEFAULT 0,
  is_pr_e1rm INTEGER NOT NULL DEFAULT 0,
  is_pr_volume INTEGER NOT NULL DEFAULT 0,
  is_completed INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sets_exercise ON logged_sets(session_exercise_id, set_index);

CREATE TABLE IF NOT EXISTS progression_proposals (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  routine_exercise_id TEXT NOT NULL REFERENCES routine_exercises(id) ON DELETE CASCADE,
  exercise_id TEXT NOT NULL REFERENCES exercises(id),
  rule_engine TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending','accepted','modified','held','deferred','tendon_paused'
  )),
  reason_code TEXT NOT NULL,
  reason_human TEXT NOT NULL,
  tendon_warning_level TEXT NOT NULL DEFAULT 'none' CHECK (tendon_warning_level IN ('none','info','amber','red')),
  tendon_id TEXT REFERENCES tendon_anchors(id),
  current_payload_json TEXT NOT NULL,
  proposed_payload_json TEXT NOT NULL,
  safe_alternative_json TEXT,
  user_final_payload_json TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL
);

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
  top_exercises_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS muscle_side_cache (
  muscle_slug TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('left', 'right', 'both')),
  body_area_id TEXT,
  recovery_pct INTEGER NOT NULL DEFAULT 100 CHECK (recovery_pct BETWEEN 0 AND 100),
  fatigue_intensity REAL NOT NULL DEFAULT 0 CHECK (fatigue_intensity BETWEEN 0 AND 1),
  volume_7d_g INTEGER NOT NULL DEFAULT 0,
  volume_28d_g INTEGER NOT NULL DEFAULT 0,
  score_1000 INTEGER NOT NULL DEFAULT 0,
  last_hit_at TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (muscle_slug, side)
);

CREATE TABLE IF NOT EXISTS rank_history (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('exercise', 'body_area', 'tendon')),
  entity_id TEXT NOT NULL,
  entity_name TEXT NOT NULL DEFAULT '',
  prev_score_1000 INTEGER,
  new_score_1000 INTEGER NOT NULL,
  prev_tier TEXT,
  new_tier TEXT NOT NULL,
  sub_tier INTEGER NOT NULL DEFAULT 1,
  trigger_session_id TEXT,
  recorded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rank_history_entity ON rank_history(entity_type, entity_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS body_display_prefs (
  id TEXT PRIMARY KEY CHECK (id = 'local_user'),
  anatomy_gender TEXT NOT NULL DEFAULT 'male' CHECK (anatomy_gender IN ('male', 'female')),
  default_layer TEXT NOT NULL DEFAULT 'muscles' CHECK (default_layer IN ('muscles', 'freshness', 'tendons')),
  show_sub_groups INTEGER NOT NULL DEFAULT 0 CHECK (show_sub_groups IN (0, 1)),
  heatmap_scale_id TEXT NOT NULL DEFAULT 'citron',
  rank_palette_mode TEXT NOT NULL DEFAULT 'vivid' CHECK (rank_palette_mode IN ('vivid', 'citron_mono')),
  share_show_tendons INTEGER NOT NULL DEFAULT 1 CHECK (share_show_tendons IN (0, 1)),
  share_show_sub_groups INTEGER NOT NULL DEFAULT 0 CHECK (share_show_sub_groups IN (0, 1)),
  updated_at TEXT NOT NULL
);
`;

export const SCHEMA_V2_PROFILE_COLUMNS: Array<{ name: string; ddl: string }> = [
  { name: 'display_name', ddl: 'ALTER TABLE user_profile ADD COLUMN display_name TEXT' },
  { name: 'primary_goal', ddl: 'ALTER TABLE user_profile ADD COLUMN primary_goal TEXT' },
  { name: 'days_per_week_goal', ddl: 'ALTER TABLE user_profile ADD COLUMN days_per_week_goal INTEGER' },
  { name: 'equipment_access', ddl: 'ALTER TABLE user_profile ADD COLUMN equipment_access TEXT' },
  { name: 'use_custom_keypad', ddl: 'ALTER TABLE user_profile ADD COLUMN use_custom_keypad INTEGER NOT NULL DEFAULT 0' },
  { name: 'high_contrast_digits', ddl: 'ALTER TABLE user_profile ADD COLUMN high_contrast_digits INTEGER NOT NULL DEFAULT 0' },
  { name: 'timer_sound_preset', ddl: "ALTER TABLE user_profile ADD COLUMN timer_sound_preset TEXT NOT NULL DEFAULT 'classic'" },
  { name: 'metric_goals_json', ddl: "ALTER TABLE user_profile ADD COLUMN metric_goals_json TEXT NOT NULL DEFAULT '{}'" },
];

export const SCHEMA_V2_EXTRA_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS muscle_side_cache (
  muscle_slug TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('left', 'right', 'both')),
  body_area_id TEXT,
  recovery_pct INTEGER NOT NULL DEFAULT 100 CHECK (recovery_pct BETWEEN 0 AND 100),
  fatigue_intensity REAL NOT NULL DEFAULT 0 CHECK (fatigue_intensity BETWEEN 0 AND 1),
  volume_7d_g INTEGER NOT NULL DEFAULT 0,
  volume_28d_g INTEGER NOT NULL DEFAULT 0,
  score_1000 INTEGER NOT NULL DEFAULT 0,
  last_hit_at TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (muscle_slug, side)
);

CREATE TABLE IF NOT EXISTS rank_history (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('exercise', 'body_area', 'tendon')),
  entity_id TEXT NOT NULL,
  entity_name TEXT NOT NULL DEFAULT '',
  prev_score_1000 INTEGER,
  new_score_1000 INTEGER NOT NULL,
  prev_tier TEXT,
  new_tier TEXT NOT NULL,
  sub_tier INTEGER NOT NULL DEFAULT 1,
  trigger_session_id TEXT,
  recorded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_rank_history_entity ON rank_history(entity_type, entity_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS body_display_prefs (
  id TEXT PRIMARY KEY CHECK (id = 'local_user'),
  anatomy_gender TEXT NOT NULL DEFAULT 'male' CHECK (anatomy_gender IN ('male', 'female')),
  default_layer TEXT NOT NULL DEFAULT 'muscles' CHECK (default_layer IN ('muscles', 'freshness', 'tendons')),
  show_sub_groups INTEGER NOT NULL DEFAULT 0 CHECK (show_sub_groups IN (0, 1)),
  heatmap_scale_id TEXT NOT NULL DEFAULT 'citron',
  rank_palette_mode TEXT NOT NULL DEFAULT 'vivid' CHECK (rank_palette_mode IN ('vivid', 'citron_mono')),
  share_show_tendons INTEGER NOT NULL DEFAULT 1 CHECK (share_show_tendons IN (0, 1)),
  share_show_sub_groups INTEGER NOT NULL DEFAULT 0 CHECK (share_show_sub_groups IN (0, 1)),
  updated_at TEXT NOT NULL
);
`;

