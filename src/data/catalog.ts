import exercisesRaw from '@/db/seeds/exercises_v1.json';
import plansRaw from '@/db/seeds/plans_v1.json';
import progressionRulesRaw from '@/db/seeds/progression_rules_v1.json';
import routinesRaw from '@/db/seeds/routines_v1.json';
import standardsRaw from '@/db/seeds/standards_v1.json';
import tendonsRaw from '@/db/seeds/tendons_v1.json';
import type {
  BodyAreaId,
  Exercise,
  GoalTag,
  ProgressionEngine,
  ProgressionParams,
  RoutineTierLabel,
  ScheduleMode,
  StrengthStandardCurve,
  TendonAnchor,
  TendonId,
} from '@/types/domain';

export interface SeedRule {
  id: string;
  name: string;
  engine: ProgressionEngine;
  params: ProgressionParams;
}

export interface SeedRoutineExercise {
  exerciseId: string;
  tierLabel?: RoutineTierLabel;
  ruleId: string;
  sets: number;
  repMin?: number;
  repMax?: number;
  durationSec?: number;
  restSec: number;
  tempo?: string;
}

export interface SeedRoutine {
  id: string;
  name: string;
  goalTag: GoalTag;
  estimatedMinutes: number;
  exercises: SeedRoutineExercise[];
}

export interface SeedPlan {
  id: string;
  name: string;
  description: string;
  level: 'beginner' | 'intermediate' | 'advanced' | 'all';
  daysPerWeek: number;
  cycleWeeks: number;
  defaultScheduleMode: ScheduleMode;
  slots: Array<{ dayIndex: number; routineId: string; label: string }>;
  deloadWeek: number | null;
}

export const SYSTEM_EXERCISES: Exercise[] = (exercisesRaw as Array<Record<string, unknown>>).map((e) => ({
  ...(e as unknown as Exercise),
  deprecatedAt: null,
  replacedById: null,
  clonedFromId: null,
}));

export const TENDON_ANCHORS: TendonAnchor[] = tendonsRaw as TendonAnchor[];
export const STRENGTH_STANDARDS: StrengthStandardCurve[] = standardsRaw as StrengthStandardCurve[];
export const SYSTEM_PROGRESSION_RULES: SeedRule[] = progressionRulesRaw as SeedRule[];
export const SYSTEM_ROUTINES: SeedRoutine[] = routinesRaw as SeedRoutine[];
export const SYSTEM_PLANS: SeedPlan[] = plansRaw as SeedPlan[];

export const BODY_AREAS: Array<{ id: BodyAreaId; label: string; short: string }> = [
  { id: 'chest', label: 'Chest', short: 'Chest' },
  { id: 'back', label: 'Back', short: 'Back' },
  { id: 'shoulders', label: 'Shoulders', short: 'Delts' },
  { id: 'biceps', label: 'Biceps', short: 'Bi' },
  { id: 'triceps', label: 'Triceps', short: 'Tri' },
  { id: 'forearms', label: 'Forearms', short: 'Grip' },
  { id: 'core', label: 'Core', short: 'Core' },
  { id: 'quads', label: 'Quads', short: 'Quads' },
  { id: 'hamstrings', label: 'Hamstrings', short: 'Hams' },
  { id: 'glutes', label: 'Glutes', short: 'Glutes' },
  { id: 'calves', label: 'Calves', short: 'Calves' },
];

export const STANDARDS_INDEX: Map<string, { male?: StrengthStandardCurve; female?: StrengthStandardCurve }> = (() => {
  const map = new Map<string, { male?: StrengthStandardCurve; female?: StrengthStandardCurve }>();
  for (const s of STRENGTH_STANDARDS) {
    const cur = map.get(s.exerciseId) ?? {};
    if (s.sex === 'male') cur.male = s;
    else cur.female = s;
    map.set(s.exerciseId, cur);
  }
  return map;
})();

export const TENDON_MAP: Record<TendonId, TendonAnchor> = TENDON_ANCHORS.reduce(
  (acc, t) => {
    acc[t.id] = t;
    return acc;
  },
  {} as Record<TendonId, TendonAnchor>
);

export interface TendonArmorRecipe {
  tendonId: TendonId;
  title: string;
  durationMin: number;
  cue: string;
  exerciseIds: string[];
}

export const TENDON_ARMOR_RECIPES: Record<TendonId, TendonArmorRecipe> = {
  shoulder_complex: {
    tendonId: 'shoulder_complex',
    title: '5-Min Shoulder & LHBT Armor',
    durationMin: 5,
    cue: 'Pain <= 2/10 · 30s isometric scapular holds & controlled eccentrics',
    exerciseIds: ['sys_dead_hang', 'sys_incline_db_curl'],
  },
  elbow_anterior_flexor: {
    tendonId: 'elbow_anterior_flexor',
    title: '5-Min Anterior Elbow Armor',
    durationMin: 5,
    cue: 'Slow 4s lowering with light weight · builds distal biceps tolerance',
    exerciseIds: ['sys_db_hammer_curl', 'sys_dead_hang'],
  },
  elbow_posterior_extensor: {
    tendonId: 'elbow_posterior_extensor',
    title: '5-Min Lateral/Posterior Elbow Armor',
    durationMin: 5,
    cue: 'Heavy-slow eccentric wrist extension + controlled rope lockout',
    exerciseIds: ['sys_eccentric_wrist_extension', 'sys_rope_tricep_pushdown'],
  },
  wrist_grip: {
    tendonId: 'wrist_grip',
    title: '5-Min Wrist & Grip Armor',
    durationMin: 5,
    cue: 'Submaximal hanging holds & full-ROM wrist curls',
    exerciseIds: ['sys_dead_hang', 'sys_repdb_barbell_wrist_curl'],
  },
  spine_core: {
    tendonId: 'spine_core',
    title: '5-Min Spine & Core Armor',
    durationMin: 5,
    cue: '360° brace · slow 3-1-3 dead bugs with zero lumbar arch',
    exerciseIds: ['sys_dead_bug', 'sys_bent_knee_hip_raise'],
  },
  hip_posterior: {
    tendonId: 'hip_posterior',
    title: '5-Min Hip & Posterior Chain Armor',
    durationMin: 5,
    cue: 'End-range mobility holds + lengthened hamstring load',
    exerciseIds: ['sys_deep_squat_hold', 'sys_romanian_deadlift'],
  },
  knee_patellar_quad: {
    tendonId: 'knee_patellar_quad',
    title: '5-Min Patellar & Quad Armor',
    durationMin: 5,
    cue: 'Analgesic 35–45s wall sit isometrics (pain-calming before loading)',
    exerciseIds: ['sys_wall_sit_iso', 'sys_bulgarian_split_squat'],
  },
  ankle_achilles: {
    tendonId: 'ankle_achilles',
    title: '5-Min Achilles & Soleus Armor',
    durationMin: 5,
    cue: 'Bent-knee soleus holds + slow controlled HRET calf raises',
    exerciseIds: ['sys_seated_soleus_iso', 'sys_tibialis_raise', 'sys_single_leg_calf_raise_hret'],
  },
};

