// Canonical v3.0 domain types matching docs/DATABASE_AND_MODELS.md & docs/ARCHITECTURE.md

export type Sex = 'male' | 'female' | 'other';
export type RankCurveSex = 'male' | 'female' | 'midpoint';
export type WeightUnit = 'lb' | 'kg';
export type ThemeMode = 'system' | 'light' | 'dark' | 'oled';
export type TrainingAge = 'sedentary' | 'casual' | 'consistent' | 'veteran';
export type TendonMode = 'ambient' | 'focused' | 'minimal';
export type TimerFeedback = 'both' | 'vibrate' | 'sound' | 'silent';

export type Equipment =
  | 'barbell'
  | 'ez_bar'
  | 'trap_bar'
  | 'dumbbell'
  | 'kettlebell'
  | 'cable'
  | 'machine'
  | 'smith'
  | 'bodyweight'
  | 'band'
  | 'other';

export type MovementPattern =
  | 'squat'
  | 'hinge'
  | 'horizontal_push'
  | 'vertical_push'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'carry'
  | 'isolation'
  | 'core'
  | 'isometric'
  | 'mobility';

export type LoadMode =
  | 'barbell_total'
  | 'dumbbell_per_hand'
  | 'dumbbell_total'
  | 'machine_stack'
  | 'bodyweight_plus'
  | 'bodyweight_assisted'
  | 'timed'
  | 'distance_load';

export type StressType =
  | 'dynamic'
  | 'long_length_tensile'
  | 'compressive'
  | 'shear'
  | 'isometric'
  | 'eccentric_heavy';

export type MappingConfidence = 'curated' | 'mapped' | 'generic';

export type BodyAreaId =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'core'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves';

export type TendonId =
  | 'shoulder_complex'
  | 'elbow_anterior_flexor'
  | 'elbow_posterior_extensor'
  | 'wrist_grip'
  | 'spine_core'
  | 'hip_posterior'
  | 'knee_patellar_quad'
  | 'ankle_achilles';

export type Side = 'both' | 'left' | 'right';
export type AffectedSide = 'none' | 'left' | 'right' | 'both';
export type SideSensitivity = 'symmetric' | 'mixed_grip_supinated' | 'unilateral';

export type SetType =
  | 'warmup'
  | 'working'
  | 'amrap'
  | 'dropset'
  | 'failure'
  | 'isometric_hold'
  | 'myorep';

export type MuscleRankTier =
  | 'wood'
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'champion'
  | 'titan'
  | 'olympian';

export type TendonMaterialTier =
  | 'cord'
  | 'cable'
  | 'kevlar'
  | 'carbon'
  | 'titanium'
  | 'adamant';

export type TendonConfidence = 'estimated' | 'calibrated' | 'verified' | 'flagged';
export type TendonRecoveryStatus = 'ready' | 'awaiting_24h_check' | 'adapting';
export type WarningLevel = 'none' | 'info' | 'amber' | 'red';
export type PainZone = 'green' | 'amber' | 'red';

export type StandardSourceBadge =
  | 'population_norm'
  | 'bw_parametric'
  | 'clinical_norm'
  | 'bw_coaching_benchmark';

export type ProgressionEngine =
  | 'none'
  | 'linear'
  | 'double_classic'
  | 'double_dynamic'
  | 'triple'
  | 'reps_sum'
  | 'stage_gzclp'
  | 'wave_531'
  | 'rpe_autoreg'
  | 'apre'
  | 'tendon_iso_eccentric';

export type ScheduleMode = 'rolling' | 'calendar';
export type MissedDayPolicy = 'shift_next' | 'skip' | 'roll_window';
export type ProposalStatus =
  | 'pending'
  | 'accepted'
  | 'modified'
  | 'held'
  | 'deferred'
  | 'tendon_paused';

export type GoalTag = 'strength' | 'hypertrophy' | 'hybrid' | 'longevity' | 'tendon_armor' | 'home';
export type RoutineTierLabel = 'T1' | 'T2' | 'T3' | 'tendon' | 'warmup';

export type EquipmentAccess = 'commercial' | 'home_barbell' | 'dumbbells' | 'bodyweight';

export interface UserProfile {
  id: 'local_user';
  displayName?: string;
  primaryGoal?: GoalTag;
  daysPerWeekGoal?: number;
  equipmentAccess?: EquipmentAccess;
  ageYears: number;
  sex: Sex;
  rankCurveSex: RankCurveSex;
  preferredUnit: WeightUnit;
  themeMode: ThemeMode;
  trainingAge: TrainingAge;
  tendonMode: TendonMode;
  weekStartDay: number;
  keepScreenAwake: boolean;
  autoStartRest: boolean;
  useCustomKeypad?: boolean;
  highContrastDigits?: boolean;
  timerFeedback: TimerFeedback;
  timerSoundPreset?: 'classic' | 'pulse' | 'vibrate' | 'silent';
  metricGoals?: Record<string, number>;
  defaultRestCompoundSec: number;
  defaultRestIsolationSec: number;
  disclaimerAcceptedAt: string | null;
  updatedAt: string;
}

export interface DbIncrementStep {
  upTo: number;
  step: number;
}

export interface EquipmentProfile {
  id: string;
  name: string;
  isDefault: boolean;
  barWeightG: number;
  plates: { lb: number[]; kg: number[] };
  dbIncrements: { unit: WeightUnit; steps: DbIncrementStep[] };
  cableIncrementG: number;
  updatedAt: string;
}

export interface ExerciseMuscleWeight {
  bodyAreaId: BodyAreaId;
  weight: number; // 0..1
  isPrimary: boolean;
}

export interface ExerciseTendonWeight {
  tendonId: TendonId;
  weight: number; // 0..1
  sideSensitivity: SideSensitivity;
  note?: string;
}

export interface ExerciseMedia {
  type: 'dual_pose_webp' | 'single_pose_webp' | 'gif';
  frames: string[];
  source: 'repdb' | 'custom';
  matchedId?: string;
  matchQuality?: 'exact' | 'fuzzy' | 'fallback';
}

export interface Exercise {
  id: string;
  name: string;
  aliases: string[];
  isSystem: boolean;
  catalogVersion: number | null;
  equipment: Equipment;
  movementPattern: MovementPattern;
  loadMode: LoadMode;
  volumeMultiplier: 1 | 2;
  isUnilateral: boolean;
  bwCoefficient: number;
  defaultIncrementG: number;
  defaultBarWeightG: number | null;
  defaultRestSec: number;
  isCompound: boolean;
  rankEligible: boolean;
  referenceCurveExerciseId: string | null;
  mappingConfidence: MappingConfidence;
  stressType: StressType;
  tendonMultiplier: number;
  instructions: string;
  tips?: string[];
  media?: ExerciseMedia;
  deprecatedAt: string | null;
  replacedById: string | null;
  clonedFromId: string | null;
  muscleWeights: ExerciseMuscleWeight[];
  tendonWeights: ExerciseTendonWeight[];
}

export interface StrengthCurveParams {
  // Ratio of 1RM to bodyweight at 75 kg (male) / 60 kg (female) reference BW for [p05, p20, p50, p80, p95]
  bwRatios: [number, number, number, number, number];
  // Reference bodyweight in kg for allometric scaling: ratio * (bw/refBw)^(-slope)
  refBwKg: number;
  // Typical allometric exponent: ~0.33 (2/3 law relative scaling), 0 for pure BW ratios
  allometricSlope: number;
}

export interface StrengthStandardCurve {
  exerciseId: string;
  sex: 'male' | 'female';
  metric: 'e1rm_g' | 'bw_reps' | 'hold_sec';
  curveParams: StrengthCurveParams;
  sourceBadge: StandardSourceBadge;
  version: number;
}

export interface TendonAnchor {
  id: TendonId;
  displayName: string;
  anatomicalNote: string;
  benchmarkExerciseId: string | null;
  benchmarkSourceType: 'clinical_norm' | 'bw_coaching_benchmark';
  defaultCooldownHours: number;
}

export interface TendonState {
  tendonId: TendonId;
  score: number; // 1..1000
  confidence: TendonConfidence;
  recoveryStatus: TendonRecoveryStatus;
  acuteLoad7d: number;
  chronicLoad28d: number;
  acwr: number;
  readyAt: string | null;
  lastStimulusAt: string | null;
  pendingCheckDueAt: string | null;
  pendingCheckSessionId: string | null;
  cleanWeeksStreak: number;
  baselineTestValue: number | null;
  latestTestValue: number | null;
  latestMorningPain: number | null;
  affectedSide: AffectedSide;
  updatedAt: string;
}

export interface LoggedSet {
  id: string;
  sessionExerciseId: string;
  parentSetId: string | null;
  setIndex: number;
  setType: SetType;
  side: Side;
  weightG: number | null;
  entryUnit: WeightUnit;
  volumeMultiplierSnapshot: 1 | 2;
  reps: number | null;
  durationSec: number | null;
  distanceCm: number | null;
  rir: number | null;
  rpe: number | null;
  tempo: string | null;
  painScore: number | null;
  e1rmG: number | null;
  setVolumeG: number;
  isPrE1rm: boolean;
  isPrVolume: boolean;
  isCompleted: boolean;
  completedAt: string | null;
}

export interface RoutineSnapshotExercise {
  routineExerciseId: string;
  exerciseId: string;
  exerciseName: string;
  position: number;
  targetSets: number;
  targetWeightG: number | null;
  targetRepMin: number | null;
  targetRepMax: number | null;
  targetDurationSec: number | null;
  sets: Array<{
    setIndex: number;
    setType: SetType;
    targetWeightG: number | null;
    targetReps: number | null;
    targetDurationSec: number | null;
  }>;
}

export type ProgressionParams =
  | { engine: 'none' }
  | { engine: 'linear'; incrementG: number; failThreshold: number; deloadPct: number; minSetsRequired: number }
  | { engine: 'double_classic'; repMin: number; repMax: number; incrementG: number; stallLimit: number; deloadPct: number }
  | { engine: 'double_dynamic'; repMin: number; repMax: number; incrementG: number; mode: 'per_set' | 'top_set_driven' }
  | { engine: 'triple'; setsMin: number; setsMax: number; repMin: number; repMax: number; incrementG: number }
  | { engine: 'reps_sum'; totalRepsThreshold: number; incrementG: number }
  | { engine: 'stage_gzclp'; tier: 'T1' | 'T2'; incrementG: number; resetPct: number }
  | { engine: 'wave_531'; trainingMaxG: number; stepG: number; minWeek3AmrapReps: number }
  | { engine: 'rpe_autoreg'; targetRpe: number; bumpThresholdPct: number; pullbackPct: number; incrementG: number }
  | { engine: 'apre'; mode: '6rm' | '10rm'; stepG: number }
  | {
      engine: 'tendon_iso_eccentric';
      holdMinSec: number;
      holdMaxSec: number;
      holdStepSec: number;
      loadStepG: number;
      painGreenMax: number;
      painRedMin: number;
      redDeloadPct: number;
    };

export interface ProgressionRuntimeState {
  consecutiveFailures?: number;
  stallCount?: number;
  gzclpStage?: 1 | 2 | 3;
  waveWeek?: 1 | 2 | 3 | 4;
  trainingMaxG?: number;
  perSetTargets?: Array<{ weightG: number; targetReps: number }>;
}

export interface ProgressionPayload {
  weightG: number | null;
  repMin: number | null;
  repMax: number | null;
  sets: number;
  durationSec: number | null;
  tempo: string | null;
  stage?: 1 | 2 | 3;
  trainingMaxG?: number;
  perSetTargets?: Array<{ weightG: number; targetReps: number }>;
  isometricOption?: { sets: number; durationSec: number; rpe: number };
}

export interface ProgressionProposal {
  routineExerciseId: string;
  exerciseId: string;
  ruleEngine: ProgressionEngine;
  status: ProposalStatus;
  reasonCode: string;
  reasonHuman: string;
  tendonWarningLevel: WarningLevel;
  tendonId: TendonId | null;
  currentPayload: ProgressionPayload;
  proposedPayload: ProgressionPayload;
  safeAlternative: ProgressionPayload | null;
  nextState: ProgressionRuntimeState;
}

export interface RankResult {
  score1000: number;
  percentile: number;
  tier: MuscleRankTier;
  subTier: 1 | 2 | 3;
}

export interface TendonRankResult {
  score1000: number;
  tier: TendonMaterialTier;
}

export type RankPaletteMode = 'vivid' | 'citron_mono';

export interface BodyDisplayPrefs {
  anatomyGender: 'male' | 'female';
  defaultLayer: 'muscles' | 'freshness' | 'tendons';
  showSubGroups: boolean;
  heatmapScaleId: 'citron' | 'citronStepped' | 'workout' | 'thermal' | 'medical';
  rankPaletteMode: RankPaletteMode;
  shareShowTendons: boolean;
  shareShowSubGroups: boolean;
  updatedAt: string;
}

export interface MuscleSideCacheRow {
  muscleSlug: string;
  side: Side;
  bodyAreaId: BodyAreaId | null;
  recoveryPct: number; // 0..100
  fatigueIntensity: number; // 0..1
  volume7dG: number;
  volume28dG: number;
  score1000: number;
  lastHitAt: string | null;
  updatedAt: string;
}

export interface RankHistoryEntry {
  id: string;
  entityType: 'exercise' | 'body_area' | 'tendon';
  entityId: string;
  entityName: string;
  prevScore1000: number | null;
  newScore1000: number;
  prevTier: string | null;
  newTier: string;
  subTier: 1 | 2 | 3;
  triggerSessionId: string | null;
  recordedAt: string;
}

