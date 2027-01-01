import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import {
  BODY_AREAS,
  STANDARDS_INDEX,
  SYSTEM_EXERCISES,
  SYSTEM_PLANS,
  SYSTEM_PROGRESSION_RULES,
  SYSTEM_ROUTINES,
  TENDON_ANCHORS,
  TENDON_ARMOR_RECIPES,
  TENDON_MAP,
  type SeedPlan,
  type SeedRule,
} from '@/data/catalog';
import { getRepository, type SinewRepository } from '@/db/repository';
import {
  computeE1rmGrams,
  computeEffectiveLoadGrams,
  computeSetVolumeGrams,
  fromGrams,
  generateWarmupSets,
  resolveIncrementGrams,
  toGrams,
} from '@/engines/calc';
import { diffSessionVsSnapshot, type ExerciseDiffItem } from '@/engines/diff';
import {
  computeMuscleSideCache,
  detectRankPromotions,
  findTopSideAsymmetry,
} from '@/engines/muscleMapBridge';
import { evaluateProgression } from '@/engines/progression';
import { computeAreaRankBlend, scoreToTendonRank } from '@/engines/ranking';
import { findNearestBodyweightG, recalculateSessionsAndTendons } from '@/engines/recalc';
import { getLocalWorkoutDate, selectNextPlanWorkout } from '@/engines/schedule';
import { evaluateStrengthRank, resolveCurveParams, scoreToMuscleRank } from '@/engines/standards';
import {
  applyMorningCheckUpdate,
  applySessionStimulusUpdate,
  classifyPainZone,
  computeExerciseTendonStimulus,
  computeNextMorningCheckAt,
  evaluateTendonWarning,
  getStarterTendonPrior,
} from '@/engines/tendon';
import type { ImportSource, ParsedImportResult } from '@/services/csvImporter';
import {
  cancelScheduledNotification,
  configureNotificationsOnce,
  scheduleMorningCheckNotification,
  scheduleRestNotification,
  triggerCueHaptic,
} from '@/services/timerService';
import type {
  BodyAreaId,
  BodyDisplayPrefs,
  Equipment,
  EquipmentAccess,
  EquipmentProfile,
  Exercise,
  GoalTag,
  LoadMode,
  LoggedSet,
  MissedDayPolicy,
  MuscleRankTier,
  MuscleSideCacheRow,
  ProgressionParams,
  ProgressionPayload,
  ProgressionProposal,
  ProgressionRuntimeState,
  RankCurveSex,
  RankHistoryEntry,
  RankResult,
  RoutineSnapshotExercise,
  RoutineTierLabel,
  ScheduleMode,
  SetType,
  Sex,
  Side,
  TendonId,
  TendonMode,
  TendonState,
  TrainingAge,
  UserProfile,
  WeightUnit,
} from '@/types/domain';

export interface ExerciseUserPrefs {
  pinnedNote: string;
  isFavorite: boolean;
  unitOverride: WeightUnit | null;
  restSecOverride: number | null;
  lastPerformedAt: string | null;
}

export interface RoutineExerciseItem {
  id: string;
  exerciseId: string;
  tierLabel: RoutineTierLabel | null;
  ruleId: string;
  customRuleParams?: ProgressionParams;
  targetSets: number;
  targetWeightG: number | null;
  targetRepMin: number | null;
  targetRepMax: number | null;
  targetDurationSec: number | null;
  tempo: string | null;
  restSec: number;
  notes: string;
  supersetGroupId: string | null;
  runtimeState: ProgressionRuntimeState;
}

export interface Routine {
  id: string;
  name: string;
  isSystem: boolean;
  goalTag: GoalTag;
  estimatedMinutes: number;
  folder: string | null;
  archivedAt: string | null;
  exercises: RoutineExerciseItem[];
}

export interface ActivePlanState {
  planId: string;
  scheduleMode: ScheduleMode;
  missedDayPolicy: MissedDayPolicy;
  pinnedWeekdays: number[];
  currentWeekNumber: number;
  currentSlotCursor: number;
  startedAt: string;
  manualDeloadWeekUntil?: string | null;
  deloadDismissedUntil?: string | null;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  routineExerciseId: string | null;
  origin: 'template' | 'added' | 'swapped';
  replacesExerciseId: string | null;
  swapScope: 'today_only' | 'update_routine' | null;
  supersetGroupId: string | null;
  tempo: string | null;
  routineNoteSnapshot: string;
  notes: string;
  sets: LoggedSet[];
}

export interface WorkoutSession {
  id: string;
  routineId: string | null;
  planId: string | null;
  planWeekNumber: number | null;
  name: string;
  workoutDate: string;
  startedAt: string;
  completedAt: string | null;
  status: 'in_progress' | 'completed';
  isPaused: boolean;
  pausedAt: string | null;
  pausedDurationSec: number;
  isImported?: boolean;
  importSource?: ImportSource | null;
  routineSnapshot: RoutineSnapshotExercise[] | null;
  bodyweightAtSessionG: number;
  totalVolumeG: number;
  totalWorkingSets: number;
  totalTutSec: number;
  notes: string;
  exercises: SessionExercise[];
}

export interface StoredProposal extends ProgressionProposal {
  id: string;
  sessionId: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface MorningCheckRecord {
  id: string;
  tendonId: TendonId;
  side: Side;
  painScore: number;
  zoneResult: 'green' | 'amber' | 'red';
  recordedAt: string;
}

export interface BodyweightEntry {
  id: string;
  weightG: number;
  recordedAt: string;
}

export interface BodyMeasurementEntry {
  id: string;
  metric: string;
  value: number;
  recordedAt: string;
}

export interface StarterBaselineLift {
  exerciseId: string;
  e1rmG: number;
  recordedAt: string;
}

export interface RestTimerState {
  exerciseName: string;
  durationSec: number;
  endsAt: string;
  notificationId: string | null;
}

export interface ProgressPhoto {
  id: string;
  uri: string;
  pose: 'front' | 'back' | 'side' | 'other';
  recordedAt: string;
  note: string;
}

export interface PersistedState {
  onboardingCompletedAt: string | null;
  crankyTendons: TendonId[];
  starterBaselines: StarterBaselineLift[];
  profile: UserProfile;
  equipmentProfile: EquipmentProfile;
  customExercises: Exercise[];
  exercisePrefs: Record<string, ExerciseUserPrefs>;
  routines: Routine[];
  customPlans: SeedPlan[];
  activePlan: ActivePlanState | null;
  tendonStates: Record<TendonId, TendonState>;
  activeSession: WorkoutSession | null;
  sessions: WorkoutSession[];
  proposals: StoredProposal[];
  morningChecks: MorningCheckRecord[];
  bodyweightLogs: BodyweightEntry[];
  bodyMeasurements: BodyMeasurementEntry[];
  progressPhotos: ProgressPhoto[];
  bodyDisplayPrefs: BodyDisplayPrefs;
  rankHistory: RankHistoryEntry[];
  lastReviewSessionId: string | null;
  lastDiffBySession: Record<string, ExerciseDiffItem[]>;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function seedDefaultRoutines(): Routine[] {
  return SYSTEM_ROUTINES.map((rt) => ({
    id: rt.id,
    name: rt.name,
    isSystem: true,
    goalTag: rt.goalTag,
    estimatedMinutes: rt.estimatedMinutes,
    folder: rt.goalTag === 'tendon_armor' ? 'Tendon Armor' : 'Core Splits',
    archivedAt: null,
    exercises: rt.exercises.map((re, idx) => ({
      id: `${rt.id}_re_${idx}`,
      exerciseId: re.exerciseId,
      tierLabel: re.tierLabel ?? null,
      ruleId: re.ruleId,
      targetSets: re.sets,
      targetWeightG: null,
      targetRepMin: re.repMin ?? null,
      targetRepMax: re.repMax ?? null,
      targetDurationSec: re.durationSec ?? null,
      tempo: re.tempo ?? null,
      restSec: re.restSec,
      notes: '',
      supersetGroupId: null,
      runtimeState: {},
    })),
  }));
}

function createInitialPersistedState(): PersistedState {
  const now = new Date().toISOString();
  const prior = getStarterTendonPrior('consistent', 30, false);

  const tendonStates = {} as Record<TendonId, TendonState>;
  for (const ta of TENDON_ANCHORS) {
    tendonStates[ta.id] = {
      tendonId: ta.id,
      score: prior.score,
      confidence: 'estimated',
      recoveryStatus: 'ready',
      acuteLoad7d: Math.round(prior.chronicFloor * 0.65),
      chronicLoad28d: prior.chronicFloor,
      acwr: 0.65,
      readyAt: null,
      lastStimulusAt: null,
      pendingCheckDueAt: null,
      pendingCheckSessionId: null,
      cleanWeeksStreak: 0,
      baselineTestValue: null,
      latestTestValue: null,
      latestMorningPain: null,
      affectedSide: 'none',
      updatedAt: now,
    };
  }

  return {
    onboardingCompletedAt: null,
    crankyTendons: [],
    starterBaselines: [],
    profile: {
      id: 'local_user',
      ageYears: 30,
      sex: 'male',
      rankCurveSex: 'male',
      preferredUnit: 'lb',
      themeMode: 'dark',
      trainingAge: 'consistent',
      tendonMode: 'ambient',
      weekStartDay: 1,
      keepScreenAwake: true,
      autoStartRest: true,
      useCustomKeypad: false,
      highContrastDigits: false,
      equipmentAccess: 'commercial',
      primaryGoal: 'hybrid',
      daysPerWeekGoal: 4,
      timerFeedback: 'both',
      defaultRestCompoundSec: 150,
      defaultRestIsolationSec: 90,
      disclaimerAcceptedAt: null,
      updatedAt: now,
    },
    equipmentProfile: {
      id: 'eq_default_commercial',
      name: 'Commercial Gym',
      isDefault: true,
      barWeightG: toGrams(45, 'lb'),
      plates: { lb: [45, 25, 10, 5, 2.5], kg: [20, 15, 10, 5, 2.5, 1.25] },
      dbIncrements: { unit: 'lb', steps: [{ upTo: 50, step: 5 }, { upTo: 150, step: 10 }] },
      cableIncrementG: toGrams(5, 'lb'),
      updatedAt: now,
    },
    customExercises: [],
    exercisePrefs: {},
    routines: seedDefaultRoutines(),
    customPlans: [],
    activePlan: {
      planId: SYSTEM_PLANS[0].id,
      scheduleMode: 'rolling',
      missedDayPolicy: 'shift_next',
      pinnedWeekdays: [1, 2, 4, 5],
      currentWeekNumber: 1,
      currentSlotCursor: 0,
      startedAt: now,
    },
    tendonStates,
    activeSession: null,
    sessions: [],
    proposals: [],
    morningChecks: [],
    bodyweightLogs: [{ id: 'bw_init', weightG: toGrams(175, 'lb'), recordedAt: now }],
    bodyMeasurements: [],
    progressPhotos: [],
    bodyDisplayPrefs: {
      anatomyGender: 'male',
      defaultLayer: 'muscles',
      showSubGroups: false,
      heatmapScaleId: 'citron',
      rankPaletteMode: 'vivid',
      shareShowTendons: true,
      shareShowSubGroups: false,
      updatedAt: now,
    },
    rankHistory: [],
    lastReviewSessionId: null,
    lastDiffBySession: {},
  };
}

export interface ExerciseRankSummary {
  exerciseId: string;
  bestE1rmG: number;
  allTimePrG: number;
  rank: RankResult;
  lastPerformedAt: string | null;
}

export interface AreaRankSummary {
  areaId: BodyAreaId;
  label: string;
  rank: RankResult;
  topContributors: Array<{ exerciseId: string; exerciseName: string; score1000: number; blendWeight: number }>;
}

interface SinewContextValue {
  loaded: boolean;
  storageBackend: 'sqlite' | 'async_storage';
  data: PersistedState;
  allExercises: Exercise[];
  exerciseMap: Map<string, Exercise>;
  plans: SeedPlan[];
  rules: SeedRule[];
  currentBodyweightG: number;
  exerciseRanks: Map<string, ExerciseRankSummary>;
  areaRanks: Record<BodyAreaId, AreaRankSummary>;
  muscleSideCache: MuscleSideCacheRow[];
  topSideAsymmetry: ReturnType<typeof findTopSideAsymmetry>;
  updateBodyDisplayPrefs: (patch: Partial<BodyDisplayPrefs>) => void;
  activePlan: SeedPlan | null;
  nextWorkoutRoutine: Routine | null;
  nextWorkoutReason: string;
  dueMorningCheckTendons: TendonId[];
  restTimer: RestTimerState | null;
  restSecondsLeft: number;
  // Onboarding & Profile
  completeOnboarding: (input: {
    displayName?: string;
    primaryGoal?: GoalTag;
    daysPerWeekGoal?: number;
    equipmentAccess?: EquipmentAccess;
    selectedPlanId?: string;
    weekStartDay?: number;
    ageYears: number;
    sex: Sex;
    rankCurveSex: RankCurveSex;
    unit: WeightUnit;
    bodyweightVal: number;
    trainingAge: TrainingAge;
    tendonMode: TendonMode;
    crankyTendons: TendonId[];
    starterLifts: Array<{ exerciseId: string; e1rmVal: number }>;
    disclaimerAccepted?: boolean;
  }) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateEquipmentProfile: (patch: Partial<EquipmentProfile>) => void;
  logBodyweight: (weightValue: number, unit: WeightUnit, recordedAtIso?: string) => void;
  updateBodyweight: (id: string, weightValue: number, unit: WeightUnit, recordedAtIso?: string) => void;
  deleteBodyweight: (id: string) => void;
  logBodyMeasurement: (metric: string, value: number, recordedAtIso?: string) => void;
  updateBodyMeasurement: (id: string, value: number, recordedAtIso?: string) => void;
  deleteBodyMeasurement: (id: string) => void;
  setMetricGoal: (metric: string, value: number | null) => void;
  launchTendonArmor: (tendonId: TendonId) => void;
  enableManualDeloadWeek: (days?: number) => void;
  dismissDeloadUntil: (days?: number) => void;
  addProgressPhoto: (uri: string, pose: ProgressPhoto['pose'], note?: string) => void;
  deleteProgressPhoto: (id: string) => void;
  createCustomPlan: (plan: Omit<SeedPlan, 'id'>) => SeedPlan;
  deleteCustomPlan: (planId: string) => void;
  activatePlan: (planId: string, mode?: ScheduleMode, pinnedWeekdays?: number[], missedPolicy?: MissedDayPolicy) => void;
  setExercisePref: (exerciseId: string, patch: Partial<ExerciseUserPrefs>) => void;
  createCustomExercise: (input: {
    name: string;
    equipment: Equipment;
    loadMode: LoadMode;
    volumeMultiplier: 1 | 2;
    isUnilateral: boolean;
    primaryArea: BodyAreaId;
    primaryTendon: TendonId;
    clonedFromId?: string | null;
  }) => Exercise;
  deleteCustomExercise: (exerciseId: string) => void;
  // Routine CRUD & Rule Editing (Wave 2)
  createRoutine: (name?: string, goalTag?: GoalTag) => Routine;
  duplicateRoutine: (routineId: string) => Routine | null;
  archiveRoutine: (routineId: string) => void;
  unarchiveRoutine: (routineId: string) => void;
  updateRoutine: (routineId: string, patch: Partial<Pick<Routine, 'name' | 'folder' | 'goalTag' | 'estimatedMinutes'>>) => void;
  addExerciseToRoutine: (routineId: string, exerciseId: string) => void;
  addMultipleExercisesToRoutine: (routineId: string, exerciseIds: string[]) => void;
  removeExerciseFromRoutine: (routineId: string, routineExerciseId: string) => void;
  reorderRoutineExercise: (routineId: string, routineExerciseId: string, dir: 'up' | 'down') => void;
  updateRoutineExercise: (routineId: string, routineExerciseId: string, patch: Partial<RoutineExerciseItem>) => void;
  toggleRoutineSupersetLink: (routineId: string, routineExerciseId: string) => void;
  // Live Workout Actions (Wave 3)
  startWorkout: (routineId: string | null, customName?: string) => WorkoutSession;
  discardActiveWorkout: () => void;
  togglePauseWorkout: () => void;
  addExerciseToActive: (exerciseId: string) => void;
  addMultipleExercisesToActive: (exerciseIds: string[]) => void;
  reorderActiveExercise: (sessionExerciseId: string, dir: 'up' | 'down') => void;
  toggleActiveSupersetLink: (sessionExerciseId: string) => void;
  duplicateExerciseInActive: (sessionExerciseId: string) => void;
  removeExerciseFromActive: (sessionExerciseId: string) => void;
  fillDownActiveSet: (sessionExerciseId: string, setId: string, field: 'weight' | 'reps' | 'duration') => void;
  updateActiveSessionMeta: (patch: Partial<Pick<WorkoutSession, 'name' | 'notes'>>) => void;
  swapExerciseInActive: (sessionExerciseId: string, newExerciseId: string, scope: 'today_only' | 'update_routine') => void;
  addSetToActive: (sessionExerciseId: string, setType?: SetType, side?: Side) => void;
  applyWarmupsToActive: (sessionExerciseId: string, workingWeightG: number) => void;
  updateActiveSet: (sessionExerciseId: string, setId: string, patch: Partial<LoggedSet>) => void;
  removeActiveSet: (sessionExerciseId: string, setId: string) => LoggedSet | null;
  restoreSetToActive: (sessionExerciseId: string, set: LoggedSet) => void;
  toggleSetComplete: (sessionExerciseId: string, setId: string) => void;
  updateSessionExerciseNote: (sessionExerciseId: string, note: string) => void;
  finishActiveWorkout: () => string | null;
  // History & Import Actions (Wave 4 & 5)
  deletePastSession: (sessionId: string) => void;
  updatePastSessionMeta: (sessionId: string, patch: Partial<Pick<WorkoutSession, 'name' | 'notes' | 'workoutDate' | 'startedAt' | 'completedAt'>>) => void;
  updatePastSessionSets: (sessionId: string, exercises: SessionExercise[]) => void;
  repeatPastSession: (sessionId: string) => WorkoutSession | null;
  saveSessionAsRoutine: (sessionId: string) => Routine | null;
  importParsedWorkouts: (parsed: ParsedImportResult, manualMap: Record<string, string>, options?: { dbPerHand?: boolean }) => { importedCount: number; skippedDuplicates: number };
  clearImportedSessions: () => void;
  // Review & Tendon Actions
  resolveProposals: (
    decisions: Array<{
      proposalId: string;
      status: 'accepted' | 'modified' | 'held' | 'tendon_paused';
      finalPayload?: ProgressionPayload;
    }>
  ) => void;
  submitMorningCheck: (tendonId: TendonId, painScore: number, side: Side) => void;
  logTendonBenchmark: (tendonId: TendonId, rawValue: number, painScore: number) => void;
  startRestTimer: (durationSec: number, exerciseName: string) => void;
  adjustRestTimer: (deltaSec: number) => void;
  stopRestTimer: () => void;
  // Analytics helpers for react-native-gifted-charts
  getExerciseChartSeries: (exerciseId: string) => Array<{ date: string; e1rm: number; volume: number; label: string }>;
  getWeeklyVolumeSeries: () => Array<{ label: string; volume: number; sessions: number }>;
  getLastPerformanceForExercise: (exerciseId: string) => LoggedSet[];
  restoreBackupJson: (rawJson: string) => { ok: boolean; error?: string; sessionsCount?: number };
  resetAllData: () => void;
}

const SinewContext = createContext<SinewContextValue | null>(null);

export function SinewProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<PersistedState>(() => createInitialPersistedState());
  const [loaded, setLoaded] = useState(false);
  const [storageBackend, setStorageBackend] = useState<'sqlite' | 'async_storage'>('async_storage');
  const [restTimer, setRestTimer] = useState<RestTimerState | null>(null);
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const repoRef = useRef<SinewRepository | null>(null);
  const lastSavedRef = useRef<string>('');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishingRef = useRef(false);

  useEffect(() => {
    configureNotificationsOnce();
    let active = true;
    getRepository()
      .then(async (repo) => {
        repoRef.current = repo;
        if (active) setStorageBackend(repo.backend);
        const raw = await repo.loadStateJson();
        if (!active || !raw) return;
        try {
          const parsed = JSON.parse(raw) as Partial<PersistedState>;
          if (parsed && parsed.profile && parsed.tendonStates) {
            setData((prev) => ({
              ...prev,
              ...parsed,
              profile: { ...prev.profile, ...parsed.profile },
              onboardingCompletedAt: parsed.onboardingCompletedAt ?? null,
              crankyTendons: Array.isArray(parsed.crankyTendons) ? parsed.crankyTendons : [],
              customPlans: Array.isArray(parsed.customPlans) ? parsed.customPlans : [],
              starterBaselines: parsed.starterBaselines ?? [],
              bodyMeasurements: Array.isArray(parsed.bodyMeasurements) ? parsed.bodyMeasurements : [],
              progressPhotos: Array.isArray(parsed.progressPhotos) ? parsed.progressPhotos : [],
              bodyDisplayPrefs: { ...prev.bodyDisplayPrefs, ...(parsed.bodyDisplayPrefs ?? {}) },
              rankHistory: Array.isArray(parsed.rankHistory) ? parsed.rankHistory : [],
            }));
          }
        } catch {
          // keep defaults
        }
      })
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced JSON snapshot persistence (250ms) keeps typing fast while staying crash-proof.
  // Full normalized SQLite v2 sync (with derived rank caches & muscle_side_cache) runs below.
  useEffect(() => {
    if (!loaded) return;
    const serialized = JSON.stringify(data);
    if (serialized === lastSavedRef.current) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      lastSavedRef.current = serialized;
      repoRef.current?.saveStateJson(serialized).catch(() => {});
    }, 250);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [data, loaded]);

  useEffect(() => {
    if (!restTimer) {
      setRestSecondsLeft(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((Date.parse(restTimer.endsAt) - Date.now()) / 1000));
      setRestSecondsLeft(rem);
      if (rem <= 0) {
        triggerCueHaptic('complete', data.profile.timerFeedback);
        setRestTimer(null);
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [restTimer, data.profile.timerFeedback]);

  const allExercises = useMemo(
    () => [...data.customExercises.filter((e) => !e.deprecatedAt), ...SYSTEM_EXERCISES],
    [data.customExercises]
  );

  const exerciseMap = useMemo(() => {
    const map = new Map<string, Exercise>();
    for (const ex of allExercises) map.set(ex.id, ex);
    return map;
  }, [allExercises]);

  const currentBodyweightG = useMemo(() => {
    if (data.bodyweightLogs.length === 0) return toGrams(175, 'lb');
    return data.bodyweightLogs[0].weightG;
  }, [data.bodyweightLogs]);

  // Exercise ranks combining optional starter baselines + logged working sets
  const exerciseRanks = useMemo(() => {
    const map = new Map<string, ExerciseRankSummary>();
    const bwKg = currentBodyweightG / 1000;
    const nowMs = Date.now();
    const cutoff90d = nowMs - 90 * 24 * 3600 * 1000;

    const scoreFor = (ex: Exercise, e1rmG: number) => {
      const stdKey = ex.referenceCurveExerciseId ?? ex.id;
      const pair = STANDARDS_INDEX.get(stdKey);
      const curveParams = pair ? resolveCurveParams(data.profile.rankCurveSex, pair.male, pair.female) : null;
      if (!curveParams) return null;
      const isBwScaled = ex.loadMode !== 'timed';
      return evaluateStrengthRank(e1rmG / 1000, bwKg, data.profile.ageYears, curveParams, isBwScaled);
    };

    for (const sb of data.starterBaselines ?? []) {
      const ex = exerciseMap.get(sb.exerciseId);
      if (!ex || sb.e1rmG <= 0) continue;
      const rank = scoreFor(ex, sb.e1rmG);
      if (!rank) continue;
      map.set(ex.id, {
        exerciseId: ex.id,
        bestE1rmG: sb.e1rmG,
        allTimePrG: sb.e1rmG,
        rank,
        lastPerformedAt: sb.recordedAt,
      });
    }

    for (const ses of data.sessions) {
      const sesMs = Date.parse(ses.completedAt ?? ses.startedAt);
      for (const se of ses.exercises) {
        const ex = exerciseMap.get(se.exerciseId);
        if (!ex || !ex.rankEligible) continue;
        for (const s of se.sets) {
          if (!s.isCompleted || !s.e1rmG) continue;
          const prev = map.get(ex.id);
          const allTimePrG = Math.max(prev?.allTimePrG ?? 0, s.e1rmG);
          const best90 = sesMs >= cutoff90d ? Math.max(prev?.bestE1rmG ?? 0, s.e1rmG) : prev?.bestE1rmG ?? s.e1rmG;
          const rank = scoreFor(ex, best90);
          if (!rank) continue;
          map.set(ex.id, {
            exerciseId: ex.id,
            bestE1rmG: best90,
            allTimePrG,
            rank,
            lastPerformedAt:
              !prev?.lastPerformedAt || sesMs > Date.parse(prev.lastPerformedAt)
                ? ses.completedAt ?? ses.startedAt
                : prev.lastPerformedAt,
          });
        }
      }
    }
    return map;
  }, [data.sessions, data.starterBaselines, exerciseMap, currentBodyweightG, data.profile.rankCurveSex, data.profile.ageYears]);

  const areaRanks = useMemo(() => {
    const out = {} as Record<BodyAreaId, AreaRankSummary>;
    const nowMs = Date.now();
    for (const area of BODY_AREAS) {
      const contribs = [];
      for (const [exId, summary] of exerciseRanks.entries()) {
        const ex = exerciseMap.get(exId);
        if (!ex) continue;
        const mw = ex.muscleWeights.find((m) => m.bodyAreaId === area.id);
        if (!mw) continue;
        const days = summary.lastPerformedAt ? (nowMs - Date.parse(summary.lastPerformedAt)) / 86400000 : 0;
        contribs.push({
          exerciseId: exId,
          exerciseName: ex.name,
          score1000: summary.rank.score1000,
          percentile: summary.rank.percentile,
          muscleWeight: mw.weight,
          isPrimaryOrCompound: mw.isPrimary || ex.isCompound,
          daysSinceLastLogged: days,
        });
      }
      const blend = computeAreaRankBlend(contribs);
      out[area.id] = { areaId: area.id, label: area.label, rank: blend.rank, topContributors: blend.topContributors };
    }
    return out;
  }, [exerciseRanks, exerciseMap]);

  const muscleSideCache = useMemo(() => {
    const areaScores: Partial<Record<BodyAreaId, number>> = {};
    for (const area of BODY_AREAS) {
      areaScores[area.id] = areaRanks[area.id]?.rank.score1000 ?? 0;
    }
    return computeMuscleSideCache(data.sessions, exerciseMap, areaScores, data.tendonStates, Date.now());
  }, [data.sessions, exerciseMap, areaRanks, data.tendonStates]);

  const topSideAsymmetry = useMemo(
    () => findTopSideAsymmetry(muscleSideCache),
    [muscleSideCache]
  );

  const updateBodyDisplayPrefs = useCallback((patch: Partial<BodyDisplayPrefs>) => {
    setData((prev) => ({
      ...prev,
      bodyDisplayPrefs: {
        ...prev.bodyDisplayPrefs,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  // Track rank promotions automatically when body areas, exercises, or tendons advance tier/sub-tier
  useEffect(() => {
    if (!loaded || data.sessions.length === 0) return;
    const latestSessionId = data.sessions[0]?.id ?? null;
    const nowIso = new Date().toISOString();

    const prevBest = new Map<string, { entityType: 'exercise' | 'body_area' | 'tendon'; entityId: string; score1000: number; tier: string; subTier: 1 | 2 | 3 }>();
    for (const rh of data.rankHistory) {
      const key = `${rh.entityType}::${rh.entityId}`;
      const existing = prevBest.get(key);
      if (!existing || rh.newScore1000 > existing.score1000) {
        prevBest.set(key, {
          entityType: rh.entityType,
          entityId: rh.entityId,
          score1000: rh.newScore1000,
          tier: rh.newTier,
          subTier: rh.subTier,
        });
      }
    }

    const current: Array<{ entityType: 'exercise' | 'body_area' | 'tendon'; entityId: string; entityName: string; score1000: number; tier: string; subTier: 1 | 2 | 3 }> = [];
    for (const area of BODY_AREAS) {
      const ar = areaRanks[area.id];
      if (!ar || ar.rank.score1000 <= 0) continue;
      current.push({
        entityType: 'body_area',
        entityId: area.id,
        entityName: area.label,
        score1000: ar.rank.score1000,
        tier: ar.rank.tier,
        subTier: ar.rank.subTier,
      });
    }
    for (const [exId, summary] of exerciseRanks.entries()) {
      if (summary.rank.score1000 <= 0) continue;
      current.push({
        entityType: 'exercise',
        entityId: exId,
        entityName: exerciseMap.get(exId)?.name ?? exId,
        score1000: summary.rank.score1000,
        tier: summary.rank.tier,
        subTier: summary.rank.subTier,
      });
    }
    for (const ta of TENDON_ANCHORS) {
      const st = data.tendonStates[ta.id];
      if (!st) continue;
      const tr = scoreToTendonRank(st.score);
      current.push({
        entityType: 'tendon',
        entityId: ta.id,
        entityName: ta.displayName,
        score1000: st.score,
        tier: tr.tier,
        subTier: 1,
      });
    }

    const promotions = detectRankPromotions({
      previous: Array.from(prevBest.values()),
      current,
      triggerSessionId: latestSessionId,
      nowIso,
    });

    if (promotions.length > 0) {
      setData((prev) => ({
        ...prev,
        rankHistory: [...promotions, ...prev.rankHistory].slice(0, 200),
      }));
    }
  }, [loaded, data.sessions.length, data.sessions, data.tendonStates, data.rankHistory, areaRanks, exerciseRanks, exerciseMap]);

  // Full normalized SQLite v2 sync (native only — web uses AsyncStorage snapshot)
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!loaded || !repoRef.current?.syncNormalizedState) return;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      repoRef.current
        ?.syncNormalizedState?.({
          ...data,
          exerciseRanks: Array.from(exerciseRanks.values()),
          areaRanks,
          muscleSideCache,
          rankHistory: data.rankHistory,
          bodyDisplayPrefs: data.bodyDisplayPrefs,
        })
        .catch(() => {});
    }, 350);
    return () => {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [loaded, data, exerciseRanks, areaRanks, muscleSideCache]);

  const allPlans = useMemo(
    () => [...data.customPlans, ...SYSTEM_PLANS],
    [data.customPlans]
  );

  const activePlan = useMemo(
    () => (data.activePlan ? allPlans.find((p) => p.id === data.activePlan!.planId) ?? null : null),
    [data.activePlan, allPlans]
  );

  const { nextWorkoutRoutine, nextWorkoutReason } = useMemo(() => {
    if (!activePlan || !data.activePlan) {
      return { nextWorkoutRoutine: data.routines[0] ?? null, nextWorkoutReason: 'Quick start a routine' };
    }
    const lastDate = data.sessions[0]?.workoutDate ?? null;
    const today = new Date();
    const res = selectNextPlanWorkout({
      mode: data.activePlan.scheduleMode,
      missedPolicy: data.activePlan.missedDayPolicy,
      slots: activePlan.slots.map((s) => ({
        weekNumber: data.activePlan!.currentWeekNumber,
        dayIndex: s.dayIndex,
        routineId: s.routineId,
        label: s.label,
      })),
      currentWeekNumber: data.activePlan.currentWeekNumber,
      currentSlotCursor: data.activePlan.currentSlotCursor,
      todayWeekday: today.getDay(),
      pinnedWeekdays: data.activePlan.pinnedWeekdays,
      lastCompletedDate: lastDate,
      todayDate: getLocalWorkoutDate(Date.now()),
    });
    const rt = res.nextSlot?.routineId
      ? data.routines.find((r) => r.id === res.nextSlot!.routineId) ?? null
      : null;
    return { nextWorkoutRoutine: rt, nextWorkoutReason: res.reason };
  }, [activePlan, data.activePlan, data.routines, data.sessions]);

  const dueMorningCheckTendons = useMemo(() => {
    const now = Date.now();
    return Object.values(data.tendonStates)
      .filter((ts) => ts.pendingCheckDueAt && Date.parse(ts.pendingCheckDueAt) <= now)
      .sort((a, b) => b.acwr - a.acwr)
      .map((ts) => ts.tendonId)
      .slice(0, 2);
  }, [data.tendonStates]);

  const stopRestTimer = useCallback(() => {
    setRestTimer((prev) => {
      if (prev?.notificationId) cancelScheduledNotification(prev.notificationId);
      return null;
    });
  }, []);

  const startRestTimer = useCallback(
    (durationSec: number, exerciseName: string) => {
      if (durationSec <= 0) return;
      stopRestTimer();
      const endsAt = new Date(Date.now() + durationSec * 1000).toISOString();
      setRestTimer({ exerciseName, durationSec, endsAt, notificationId: null });
      scheduleRestNotification(
        durationSec,
        exerciseName,
        data.profile.timerFeedback,
        data.profile.timerSoundPreset ?? 'classic'
      ).then((nid) => {
        if (nid) {
          setRestTimer((cur) => (cur && cur.endsAt === endsAt ? { ...cur, notificationId: nid } : cur));
        }
      });
    },
    [data.profile.timerFeedback, data.profile.timerSoundPreset, stopRestTimer]
  );

  const adjustRestTimer = useCallback((deltaSec: number) => {
    setRestTimer((prev) => {
      if (!prev) return null;
      const nextEnds = Math.max(Date.now() + 1000, Date.parse(prev.endsAt) + deltaSec * 1000);
      return { ...prev, endsAt: new Date(nextEnds).toISOString(), durationSec: Math.max(10, prev.durationSec + deltaSec) };
    });
  }, []);

  const completeOnboarding = useCallback(
    (input: {
      displayName?: string;
      primaryGoal?: GoalTag;
      daysPerWeekGoal?: number;
      equipmentAccess?: EquipmentAccess;
      selectedPlanId?: string;
      weekStartDay?: number;
      ageYears: number;
      sex: Sex;
      rankCurveSex: RankCurveSex;
      unit: WeightUnit;
      bodyweightVal: number;
      trainingAge: TrainingAge;
      tendonMode: TendonMode;
      crankyTendons: TendonId[];
      starterLifts: Array<{ exerciseId: string; e1rmVal: number }>;
      disclaimerAccepted?: boolean;
    }) => {
      const now = new Date().toISOString();
      const safeAge = Math.min(110, Math.max(13, Math.round(input.ageYears)));
      const bwG = toGrams(Math.max(30, input.bodyweightVal), input.unit);
      const crankySet = new Set(input.crankyTendons);

      const nextTendons = {} as Record<TendonId, TendonState>;
      for (const ta of TENDON_ANCHORS) {
        const isCranky = crankySet.has(ta.id);
        const prior = getStarterTendonPrior(input.trainingAge, safeAge, isCranky);
        nextTendons[ta.id] = {
          tendonId: ta.id,
          score: prior.score,
          confidence: isCranky ? 'flagged' : 'estimated',
          recoveryStatus: 'ready',
          acuteLoad7d: Math.round(prior.chronicFloor * 0.65),
          chronicLoad28d: prior.chronicFloor,
          acwr: 0.65,
          readyAt: null,
          lastStimulusAt: null,
          pendingCheckDueAt: null,
          pendingCheckSessionId: null,
          cleanWeeksStreak: 0,
          baselineTestValue: null,
          latestTestValue: null,
          latestMorningPain: isCranky ? 5 : null,
          affectedSide: isCranky ? 'both' : 'none',
          updatedAt: now,
        };
      }

      const baselines: StarterBaselineLift[] = input.starterLifts
        .filter((l) => l.e1rmVal > 0)
        .map((l) => ({ exerciseId: l.exerciseId, e1rmG: toGrams(l.e1rmVal, input.unit), recordedAt: now }));

      const chosenPlan = input.selectedPlanId
        ? allPlans.find((p) => p.id === input.selectedPlanId) ?? null
        : null;

      const eqAccess = input.equipmentAccess ?? 'commercial';
      const eqNameMap: Record<EquipmentAccess, string> = {
        commercial: 'Commercial Gym',
        home_barbell: 'Home Barbell Rack',
        dumbbells: 'Dumbbell Setup',
        bodyweight: 'Bodyweight / Minimal',
      };

      setData((prev) => ({
        ...prev,
        onboardingCompletedAt: now,
        crankyTendons: input.crankyTendons,
        starterBaselines: baselines,
        tendonStates: nextTendons,
        bodyweightLogs: [{ id: makeId('bw'), weightG: bwG, recordedAt: now }, ...prev.bodyweightLogs],
        equipmentProfile: {
          ...prev.equipmentProfile,
          name: eqNameMap[eqAccess],
          barWeightG:
            eqAccess === 'home_barbell' || eqAccess === 'commercial'
              ? toGrams(input.unit === 'lb' ? 45 : 20, input.unit)
              : prev.equipmentProfile.barWeightG,
          updatedAt: now,
        },
        activePlan: chosenPlan
          ? {
              planId: chosenPlan.id,
              scheduleMode: chosenPlan.defaultScheduleMode,
              missedDayPolicy: prev.activePlan?.missedDayPolicy ?? 'shift_next',
              pinnedWeekdays: prev.activePlan?.pinnedWeekdays ?? [1, 2, 4, 5],
              currentWeekNumber: 1,
              currentSlotCursor: 0,
              startedAt: now,
            }
          : prev.activePlan,
        profile: {
          ...prev.profile,
          displayName: input.displayName?.trim() || prev.profile.displayName || '',
          primaryGoal: input.primaryGoal ?? prev.profile.primaryGoal ?? 'hybrid',
          daysPerWeekGoal: input.daysPerWeekGoal ?? prev.profile.daysPerWeekGoal ?? 4,
          equipmentAccess: eqAccess,
          weekStartDay: input.weekStartDay ?? prev.profile.weekStartDay,
          ageYears: safeAge,
          sex: input.sex,
          rankCurveSex: input.rankCurveSex,
          preferredUnit: input.unit,
          trainingAge: input.trainingAge,
          tendonMode: input.tendonMode,
          disclaimerAcceptedAt: input.disclaimerAccepted === false ? null : now,
          updatedAt: now,
        },
      }));
    },
    [allPlans]
  );

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setData((prev) => ({ ...prev, profile: { ...prev.profile, ...patch, updatedAt: new Date().toISOString() } }));
  }, []);

  const updateEquipmentProfile = useCallback((patch: Partial<EquipmentProfile>) => {
    setData((prev) => ({
      ...prev,
      equipmentProfile: {
        ...prev.equipmentProfile,
        ...patch,
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const logBodyweight = useCallback((weightValue: number, unit: WeightUnit, recordedAtIso?: string) => {
    if (weightValue <= 0) return;
    const ts = recordedAtIso && Number.isFinite(Date.parse(recordedAtIso)) ? recordedAtIso : new Date().toISOString();
    setData((prev) => ({
      ...prev,
      bodyweightLogs: [{ id: makeId('bw'), weightG: toGrams(weightValue, unit), recordedAt: ts }, ...prev.bodyweightLogs],
    }));
  }, []);

  const updateBodyweight = useCallback(
    (id: string, weightValue: number, unit: WeightUnit, recordedAtIso?: string) => {
      if (weightValue <= 0) return;
      setData((prev) => ({
        ...prev,
        bodyweightLogs: prev.bodyweightLogs.map((b) =>
          b.id === id
            ? {
                ...b,
                weightG: toGrams(weightValue, unit),
                recordedAt:
                  recordedAtIso && Number.isFinite(Date.parse(recordedAtIso)) ? recordedAtIso : b.recordedAt,
              }
            : b
        ),
      }));
    },
    []
  );

  const deleteBodyweight = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      bodyweightLogs: prev.bodyweightLogs.filter((b) => b.id !== id),
    }));
  }, []);

  const logBodyMeasurement = useCallback((metric: string, value: number, recordedAtIso?: string) => {
    if (value <= 0) return;
    const ts = recordedAtIso && Number.isFinite(Date.parse(recordedAtIso)) ? recordedAtIso : new Date().toISOString();
    setData((prev) => ({
      ...prev,
      bodyMeasurements: [{ id: makeId('bm'), metric, value, recordedAt: ts }, ...prev.bodyMeasurements],
    }));
  }, []);

  const updateBodyMeasurement = useCallback((id: string, value: number, recordedAtIso?: string) => {
    if (value <= 0) return;
    setData((prev) => ({
      ...prev,
      bodyMeasurements: prev.bodyMeasurements.map((m) =>
        m.id === id
          ? {
              ...m,
              value,
              recordedAt:
                recordedAtIso && Number.isFinite(Date.parse(recordedAtIso)) ? recordedAtIso : m.recordedAt,
            }
          : m
      ),
    }));
  }, []);

  const deleteBodyMeasurement = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      bodyMeasurements: prev.bodyMeasurements.filter((m) => m.id !== id),
    }));
  }, []);

  const setMetricGoal = useCallback((metric: string, value: number | null) => {
    setData((prev) => {
      const nextGoals = { ...(prev.profile.metricGoals ?? {}) };
      if (value === null || !Number.isFinite(value) || value <= 0) {
        delete nextGoals[metric];
      } else {
        nextGoals[metric] = Math.round(value * 10) / 10;
      }
      return {
        ...prev,
        profile: {
          ...prev.profile,
          metricGoals: nextGoals,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }, []);

  const enableManualDeloadWeek = useCallback((days = 7) => {
    const until = new Date(Date.now() + days * 86_400_000).toISOString();
    setData((prev) => ({
      ...prev,
      activePlan: prev.activePlan
        ? { ...prev.activePlan, manualDeloadWeekUntil: until, deloadDismissedUntil: null }
        : prev.activePlan,
    }));
  }, []);

  const dismissDeloadUntil = useCallback((days = 7) => {
    const until = new Date(Date.now() + days * 86_400_000).toISOString();
    setData((prev) => ({
      ...prev,
      activePlan: prev.activePlan ? { ...prev.activePlan, deloadDismissedUntil: until } : prev.activePlan,
    }));
  }, []);

  const launchTendonArmor = useCallback(
    (tendonId: TendonId) => {
      const recipe = TENDON_ARMOR_RECIPES[tendonId];
      if (!recipe) return;
      const nowIso = new Date().toISOString();
      const sesId = makeId('ses');
      const exercises: SessionExercise[] = recipe.exerciseIds
        .map((exId) => exerciseMap.get(exId))
        .filter((ex): ex is Exercise => Boolean(ex))
        .map((ex) => {
          const seId = makeId('se');
          const isTimed = ex.loadMode === 'timed';
          const sets: LoggedSet[] = Array.from({ length: 2 }).map((_, idx) => ({
            id: makeId('set'),
            sessionExerciseId: seId,
            parentSetId: null,
            setIndex: idx,
            setType: isTimed ? 'isometric_hold' : 'working',
            side: 'both',
            weightG: isTimed ? 0 : null,
            entryUnit: data.profile.preferredUnit,
            volumeMultiplierSnapshot: ex.volumeMultiplier,
            reps: isTimed ? null : 10,
            durationSec: isTimed ? 35 : null,
            distanceCm: null,
            rir: 3,
            rpe: 6,
            tempo: isTimed ? null : '4-1-1-0',
            painScore: 0,
            e1rmG: null,
            setVolumeG: 0,
            isPrE1rm: false,
            isPrVolume: false,
            isCompleted: false,
            completedAt: null,
          }));
          return {
            id: seId,
            exerciseId: ex.id,
            routineExerciseId: null,
            origin: 'added' as const,
            replacesExerciseId: null,
            swapScope: null,
            supersetGroupId: null,
            tempo: isTimed ? null : '4-1-1-0',
            routineNoteSnapshot: recipe.cue,
            notes: '',
            sets,
          };
        });

      const active: WorkoutSession = {
        id: sesId,
        routineId: null,
        planId: null,
        planWeekNumber: null,
        name: recipe.title,
        workoutDate: getLocalWorkoutDate(Date.now()),
        startedAt: nowIso,
        completedAt: null,
        status: 'in_progress',
        isPaused: false,
        pausedAt: null,
        pausedDurationSec: 0,
        routineSnapshot: [],
        bodyweightAtSessionG: currentBodyweightG,
        totalVolumeG: 0,
        totalWorkingSets: 0,
        totalTutSec: 0,
        notes: recipe.cue,
        exercises,
      };
      setData((prev) => ({ ...prev, activeSession: active }));
    },
    [exerciseMap, data.profile.preferredUnit, currentBodyweightG]
  );

  const addProgressPhoto = useCallback((uri: string, pose: ProgressPhoto['pose'], note = '') => {
    if (!uri) return;
    setData((prev) => ({
      ...prev,
      progressPhotos: [
        { id: makeId('ph'), uri, pose, note: note.trim(), recordedAt: new Date().toISOString() },
        ...prev.progressPhotos,
      ],
    }));
  }, []);

  const deleteProgressPhoto = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      progressPhotos: prev.progressPhotos.filter((p) => p.id !== id),
    }));
  }, []);

  const createCustomPlan = useCallback((plan: Omit<SeedPlan, 'id'>): SeedPlan => {
    const created: SeedPlan = { ...plan, id: makeId('plan_usr') };
    setData((prev) => ({
      ...prev,
      customPlans: [created, ...prev.customPlans],
    }));
    return created;
  }, []);

  const deleteCustomPlan = useCallback((planId: string) => {
    setData((prev) => ({
      ...prev,
      customPlans: prev.customPlans.filter((p) => p.id !== planId),
      activePlan:
        prev.activePlan?.planId === planId
          ? { ...prev.activePlan, planId: SYSTEM_PLANS[0].id, currentSlotCursor: 0, currentWeekNumber: 1 }
          : prev.activePlan,
    }));
  }, []);

  const activatePlan = useCallback(
    (planId: string, mode?: ScheduleMode, pinnedWeekdays?: number[], missedPolicy?: MissedDayPolicy) => {
      const plan = allPlans.find((p) => p.id === planId);
      if (!plan) return;
      setData((prev) => ({
        ...prev,
        activePlan: {
          planId,
          scheduleMode: mode ?? prev.activePlan?.scheduleMode ?? plan.defaultScheduleMode,
          missedDayPolicy: missedPolicy ?? prev.activePlan?.missedDayPolicy ?? 'shift_next',
          pinnedWeekdays: pinnedWeekdays ?? prev.activePlan?.pinnedWeekdays ?? [1, 2, 4, 5],
          currentWeekNumber: 1,
          currentSlotCursor: 0,
          startedAt: new Date().toISOString(),
        },
      }));
    },
    [allPlans]
  );

  const setExercisePref = useCallback((exerciseId: string, patch: Partial<ExerciseUserPrefs>) => {
    setData((prev) => {
      const existing = prev.exercisePrefs[exerciseId] ?? {
        pinnedNote: '',
        isFavorite: false,
        unitOverride: null,
        restSecOverride: null,
        lastPerformedAt: null,
      };
      return { ...prev, exercisePrefs: { ...prev.exercisePrefs, [exerciseId]: { ...existing, ...patch } } };
    });
  }, []);

  const createCustomExercise = useCallback(
    (input: {
      name: string;
      equipment: Equipment;
      loadMode: LoadMode;
      volumeMultiplier: 1 | 2;
      isUnilateral: boolean;
      primaryArea: BodyAreaId;
      primaryTendon: TendonId;
      clonedFromId?: string | null;
    }): Exercise => {
      const cloned = input.clonedFromId ? exerciseMap.get(input.clonedFromId) : undefined;
      const ex: Exercise = {
        id: makeId('usr_ex'),
        name: input.name.trim(),
        aliases: [],
        isSystem: false,
        catalogVersion: null,
        equipment: input.equipment,
        movementPattern: cloned?.movementPattern ?? (input.loadMode === 'timed' ? 'isometric' : 'isolation'),
        loadMode: input.loadMode,
        volumeMultiplier: input.volumeMultiplier,
        isUnilateral: input.isUnilateral,
        bwCoefficient: cloned?.bwCoefficient ?? (input.loadMode === 'bodyweight_plus' ? 0.7 : 0),
        defaultIncrementG: cloned?.defaultIncrementG ?? toGrams(input.equipment === 'dumbbell' ? 2.5 : 5, 'lb'),
        defaultBarWeightG: cloned?.defaultBarWeightG ?? null,
        defaultRestSec: cloned?.defaultRestSec ?? 90,
        isCompound: cloned?.isCompound ?? false,
        rankEligible: Boolean(cloned?.rankEligible),
        referenceCurveExerciseId: cloned?.id ?? null,
        mappingConfidence: cloned ? cloned.mappingConfidence : 'generic',
        stressType: cloned?.stressType ?? 'dynamic',
        tendonMultiplier: cloned?.tendonMultiplier ?? 0.9,
        instructions: cloned?.instructions ?? '',
        deprecatedAt: null,
        replacedById: null,
        clonedFromId: cloned?.id ?? null,
        muscleWeights: cloned?.muscleWeights ?? [{ bodyAreaId: input.primaryArea, weight: 1.0, isPrimary: true }],
        tendonWeights: cloned?.tendonWeights ?? [{ tendonId: input.primaryTendon, weight: 0.9, sideSensitivity: input.isUnilateral ? 'unilateral' : 'symmetric' }],
      };
      setData((prev) => ({ ...prev, customExercises: [ex, ...prev.customExercises] }));
      return ex;
    },
    [exerciseMap]
  );

  const deleteCustomExercise = useCallback((exerciseId: string) => {
    setData((prev) => ({
      ...prev,
      customExercises: prev.customExercises.map((e) =>
        e.id === exerciseId ? { ...e, deprecatedAt: new Date().toISOString() } : e
      ),
    }));
  }, []);

  // ---------- Routine CRUD & Rule Editing (Wave 2) ----------
  const createRoutine = useCallback((name = 'Custom Routine', goalTag: GoalTag = 'hypertrophy'): Routine => {
    const rt: Routine = {
      id: makeId('rt_usr'),
      name,
      isSystem: false,
      goalTag,
      estimatedMinutes: 45,
      folder: 'Custom',
      archivedAt: null,
      exercises: [],
    };
    setData((prev) => ({ ...prev, routines: [rt, ...prev.routines] }));
    return rt;
  }, []);

  const duplicateRoutine = useCallback((routineId: string): Routine | null => {
    const src = data.routines.find((r) => r.id === routineId);
    if (!src) return null;
    const copy: Routine = {
      ...src,
      id: makeId('rt_usr'),
      name: `${src.name} (Copy)`,
      isSystem: false,
      archivedAt: null,
      exercises: src.exercises.map((e) => ({ ...e, id: makeId('re') })),
    };
    setData((prev) => ({ ...prev, routines: [copy, ...prev.routines] }));
    return copy;
  }, [data.routines]);

  const archiveRoutine = useCallback((routineId: string) => {
    setData((prev) => ({
      ...prev,
      routines: prev.routines.map((r) => (r.id === routineId ? { ...r, archivedAt: new Date().toISOString() } : r)),
    }));
  }, []);

  const unarchiveRoutine = useCallback((routineId: string) => {
    setData((prev) => ({
      ...prev,
      routines: prev.routines.map((r) => (r.id === routineId ? { ...r, archivedAt: null } : r)),
    }));
  }, []);

  const updateRoutine = useCallback(
    (routineId: string, patch: Partial<Pick<Routine, 'name' | 'folder' | 'goalTag' | 'estimatedMinutes'>>) => {
      setData((prev) => ({
        ...prev,
        routines: prev.routines.map((r) => (r.id === routineId ? { ...r, ...patch } : r)),
      }));
    },
    []
  );

  const addExerciseToRoutine = useCallback(
    (routineId: string, exerciseId: string) => {
      const ex = exerciseMap.get(exerciseId);
      if (!ex) return;
      const item: RoutineExerciseItem = {
        id: makeId('re'),
        exerciseId,
        tierLabel: ex.isCompound ? 'T1' : ex.loadMode === 'timed' ? 'tendon' : 'T3',
        ruleId: ex.loadMode === 'timed' ? 'rule_tendon_iso' : 'rule_dp_8_12',
        targetSets: ex.loadMode === 'timed' ? 2 : 3,
        targetWeightG: null,
        targetRepMin: ex.loadMode === 'timed' ? null : 8,
        targetRepMax: ex.loadMode === 'timed' ? null : 12,
        targetDurationSec: ex.loadMode === 'timed' ? 35 : null,
        tempo: null,
        restSec: ex.defaultRestSec,
        notes: '',
        supersetGroupId: null,
        runtimeState: {},
      };
      setData((prev) => ({
        ...prev,
        routines: prev.routines.map((r) => (r.id === routineId ? { ...r, exercises: [...r.exercises, item] } : r)),
      }));
    },
    [exerciseMap]
  );

  const addMultipleExercisesToRoutine = useCallback(
    (routineId: string, exerciseIds: string[]) => {
      const items: RoutineExerciseItem[] = [];
      for (const exerciseId of exerciseIds) {
        const ex = exerciseMap.get(exerciseId);
        if (!ex) continue;
        items.push({
          id: makeId('re'),
          exerciseId,
          tierLabel: ex.isCompound ? 'T1' : ex.loadMode === 'timed' ? 'tendon' : 'T3',
          ruleId: ex.loadMode === 'timed' ? 'rule_tendon_iso' : 'rule_dp_8_12',
          targetSets: ex.loadMode === 'timed' ? 2 : 3,
          targetWeightG: null,
          targetRepMin: ex.loadMode === 'timed' ? null : 8,
          targetRepMax: ex.loadMode === 'timed' ? null : 12,
          targetDurationSec: ex.loadMode === 'timed' ? 35 : null,
          tempo: null,
          restSec: ex.defaultRestSec,
          notes: '',
          supersetGroupId: null,
          runtimeState: {},
        });
      }
      if (items.length === 0) return;
      setData((prev) => ({
        ...prev,
        routines: prev.routines.map((r) => (r.id === routineId ? { ...r, exercises: [...r.exercises, ...items] } : r)),
      }));
    },
    [exerciseMap]
  );

  const removeExerciseFromRoutine = useCallback((routineId: string, routineExerciseId: string) => {
    setData((prev) => ({
      ...prev,
      routines: prev.routines.map((r) =>
        r.id === routineId ? { ...r, exercises: r.exercises.filter((e) => e.id !== routineExerciseId) } : r
      ),
      proposals: prev.proposals.map((p) =>
        p.routineExerciseId === routineExerciseId && p.status === 'pending'
          ? { ...p, status: 'deferred', resolvedAt: new Date().toISOString() }
          : p
      ),
    }));
  }, []);

  const reorderRoutineExercise = useCallback((routineId: string, routineExerciseId: string, dir: 'up' | 'down') => {
    setData((prev) => ({
      ...prev,
      routines: prev.routines.map((r) => {
        if (r.id !== routineId) return r;
        const idx = r.exercises.findIndex((e) => e.id === routineExerciseId);
        if (idx < 0) return r;
        const target = dir === 'up' ? idx - 1 : idx + 1;
        if (target < 0 || target >= r.exercises.length) return r;
        const next = [...r.exercises];
        [next[idx], next[target]] = [next[target], next[idx]];
        return { ...r, exercises: next };
      }),
    }));
  }, []);

  const updateRoutineExercise = useCallback(
    (routineId: string, routineExerciseId: string, patch: Partial<RoutineExerciseItem>) => {
      setData((prev) => ({
        ...prev,
        routines: prev.routines.map((r) =>
          r.id !== routineId
            ? r
            : {
                ...r,
                exercises: r.exercises.map((e) => (e.id === routineExerciseId ? { ...e, ...patch } : e)),
              }
        ),
      }));
    },
    []
  );

  const toggleRoutineSupersetLink = useCallback((routineId: string, routineExerciseId: string) => {
    setData((prev) => ({
      ...prev,
      routines: prev.routines.map((r) => {
        if (r.id !== routineId) return r;
        const idx = r.exercises.findIndex((e) => e.id === routineExerciseId);
        if (idx < 0 || idx >= r.exercises.length - 1) return r;
        const cur = r.exercises[idx];
        const nextEx = r.exercises[idx + 1];
        const nextList = [...r.exercises];
        if (cur.supersetGroupId && cur.supersetGroupId === nextEx.supersetGroupId) {
          nextList[idx + 1] = { ...nextEx, supersetGroupId: null };
        } else {
          const gid = cur.supersetGroupId ?? nextEx.supersetGroupId ?? makeId('ss');
          nextList[idx] = { ...cur, supersetGroupId: gid };
          nextList[idx + 1] = { ...nextEx, supersetGroupId: gid };
        }
        return { ...r, exercises: nextList };
      }),
    }));
  }, []);

  // ---------- Live Workout Logger (Wave 3) ----------
  const getLastPerformanceForExercise = useCallback(
    (exerciseId: string): LoggedSet[] => {
      for (const ses of data.sessions) {
        const found = ses.exercises.find((e) => e.exerciseId === exerciseId);
        if (found) {
          const done = found.sets.filter((s) => s.isCompleted);
          if (done.length > 0) return done;
        }
      }
      return [];
    },
    [data.sessions]
  );

  const makeBlankSet = useCallback(
    (
      sessionExerciseId: string,
      exercise: Exercise,
      setIndex: number,
      setType: SetType,
      side: Side,
      prevSet?: LoggedSet,
      defaultWeightG?: number | null,
      defaultReps?: number | null,
      defaultDur?: number | null,
      tempo?: string | null
    ): LoggedSet => ({
      id: makeId('set'),
      sessionExerciseId,
      parentSetId: null,
      setIndex,
      setType,
      side,
      weightG: defaultWeightG ?? prevSet?.weightG ?? null,
      entryUnit: data.exercisePrefs[exercise.id]?.unitOverride ?? data.profile.preferredUnit,
      volumeMultiplierSnapshot: exercise.volumeMultiplier,
      reps: prevSet?.reps ?? defaultReps ?? null,
      durationSec: defaultDur ?? prevSet?.durationSec ?? null,
      distanceCm: null,
      rir: prevSet?.rir ?? null,
      rpe: prevSet?.rpe ?? null,
      tempo: tempo ?? prevSet?.tempo ?? null,
      painScore: null,
      e1rmG: null,
      setVolumeG: 0,
      isPrE1rm: false,
      isPrVolume: false,
      isCompleted: false,
      completedAt: null,
    }),
    [data.exercisePrefs, data.profile.preferredUnit]
  );

  const startWorkout = useCallback(
    (routineId: string | null, customName?: string): WorkoutSession => {
      const nowMs = Date.now();
      const startedAt = new Date(nowMs).toISOString();
      const routine = routineId ? data.routines.find((r) => r.id === routineId) ?? null : null;

      const snapshot: RoutineSnapshotExercise[] | null = routine
        ? routine.exercises.map((re, i) => ({
            routineExerciseId: re.id,
            exerciseId: re.exerciseId,
            exerciseName: exerciseMap.get(re.exerciseId)?.name ?? re.exerciseId,
            position: i,
            targetSets: re.targetSets,
            targetWeightG: re.targetWeightG,
            targetRepMin: re.targetRepMin,
            targetRepMax: re.targetRepMax,
            targetDurationSec: re.targetDurationSec,
            sets: [],
          }))
        : null;

      const sessionExercises: SessionExercise[] = routine
        ? routine.exercises
            .map((re) => {
              const ex = exerciseMap.get(re.exerciseId);
              if (!ex) return null;
              const seId = makeId('se');
              const prevSets = getLastPerformanceForExercise(ex.id);
              const sets: LoggedSet[] = Array.from({ length: re.targetSets }, (_, idx) =>
                makeBlankSet(
                  seId,
                  ex,
                  idx,
                  ex.loadMode === 'timed' ? 'isometric_hold' : 'working',
                  'both',
                  prevSets[idx],
                  re.targetWeightG,
                  re.targetRepMin,
                  re.targetDurationSec,
                  re.tempo
                )
              );
              return {
                id: seId,
                exerciseId: ex.id,
                routineExerciseId: re.id,
                origin: 'template' as const,
                replacesExerciseId: null,
                swapScope: null,
                supersetGroupId: re.supersetGroupId,
                tempo: re.tempo,
                routineNoteSnapshot: re.notes,
                notes: '',
                sets,
              };
            })
            .filter(Boolean) as SessionExercise[]
        : [];

      const ses: WorkoutSession = {
        id: makeId('ses'),
        routineId: routine?.id ?? null,
        planId: data.activePlan?.planId ?? null,
        planWeekNumber: data.activePlan?.currentWeekNumber ?? null,
        name: routine?.name ?? customName ?? 'Quick Workout',
        workoutDate: getLocalWorkoutDate(nowMs),
        startedAt,
        completedAt: null,
        status: 'in_progress',
        isPaused: false,
        pausedAt: null,
        pausedDurationSec: 0,
        routineSnapshot: snapshot,
        bodyweightAtSessionG: currentBodyweightG,
        totalVolumeG: 0,
        totalWorkingSets: 0,
        totalTutSec: 0,
        notes: '',
        exercises: sessionExercises,
      };

      setData((prev) => ({ ...prev, activeSession: ses }));
      return ses;
    },
    [data.routines, data.activePlan, exerciseMap, getLastPerformanceForExercise, makeBlankSet, currentBodyweightG]
  );

  const discardActiveWorkout = useCallback(() => {
    stopRestTimer();
    setData((prev) => ({ ...prev, activeSession: null }));
  }, [stopRestTimer]);

  const togglePauseWorkout = useCallback(() => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      const now = Date.now();
      if (!prev.activeSession.isPaused) {
        return {
          ...prev,
          activeSession: { ...prev.activeSession, isPaused: true, pausedAt: new Date(now).toISOString() },
        };
      }
      const extraSec = prev.activeSession.pausedAt
        ? Math.max(0, Math.round((now - Date.parse(prev.activeSession.pausedAt)) / 1000))
        : 0;
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          isPaused: false,
          pausedAt: null,
          pausedDurationSec: prev.activeSession.pausedDurationSec + extraSec,
        },
      };
    });
  }, []);

  const addExerciseToActive = useCallback(
    (exerciseId: string) => {
      const ex = exerciseMap.get(exerciseId);
      if (!ex) return;
      const seId = makeId('se');
      const prevSets = getLastPerformanceForExercise(ex.id);
      const sets: LoggedSet[] = [
        makeBlankSet(
          seId,
          ex,
          0,
          ex.loadMode === 'timed' ? 'isometric_hold' : 'working',
          'both',
          prevSets[0],
          null,
          ex.loadMode === 'timed' ? null : 10,
          ex.loadMode === 'timed' ? 35 : null
        ),
      ];
      setData((prev) => {
        if (!prev.activeSession) return prev;
        return {
          ...prev,
          activeSession: {
            ...prev.activeSession,
            exercises: [
              ...prev.activeSession.exercises,
              {
                id: seId,
                exerciseId: ex.id,
                routineExerciseId: null,
                origin: 'added',
                replacesExerciseId: null,
                swapScope: null,
                supersetGroupId: null,
                tempo: null,
                routineNoteSnapshot: '',
                notes: '',
                sets,
              },
            ],
          },
        };
      });
    },
    [exerciseMap, getLastPerformanceForExercise, makeBlankSet]
  );

  const addMultipleExercisesToActive = useCallback(
    (exerciseIds: string[]) => {
      const additions: SessionExercise[] = [];
      for (const exerciseId of exerciseIds) {
        const ex = exerciseMap.get(exerciseId);
        if (!ex) continue;
        const seId = makeId('se');
        const prevSets = getLastPerformanceForExercise(ex.id);
        additions.push({
          id: seId,
          exerciseId: ex.id,
          routineExerciseId: null,
          origin: 'added',
          replacesExerciseId: null,
          swapScope: null,
          supersetGroupId: null,
          tempo: null,
          routineNoteSnapshot: '',
          notes: '',
          sets: [
            makeBlankSet(
              seId,
              ex,
              0,
              ex.loadMode === 'timed' ? 'isometric_hold' : 'working',
              'both',
              prevSets[0],
              null,
              ex.loadMode === 'timed' ? null : 10,
              ex.loadMode === 'timed' ? 35 : null
            ),
          ],
        });
      }
      if (additions.length === 0) return;
      setData((prev) =>
        prev.activeSession
          ? {
              ...prev,
              activeSession: {
                ...prev.activeSession,
                exercises: [...prev.activeSession.exercises, ...additions],
              },
            }
          : prev
      );
    },
    [exerciseMap, getLastPerformanceForExercise, makeBlankSet]
  );

  const reorderActiveExercise = useCallback((sessionExerciseId: string, dir: 'up' | 'down') => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      const list = prev.activeSession.exercises;
      const idx = list.findIndex((e) => e.id === sessionExerciseId);
      if (idx < 0) return prev;
      const target = dir === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= list.length) return prev;
      const next = [...list];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, activeSession: { ...prev.activeSession, exercises: next } };
    });
  }, []);

  const toggleActiveSupersetLink = useCallback((sessionExerciseId: string) => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      const list = prev.activeSession.exercises;
      const idx = list.findIndex((e) => e.id === sessionExerciseId);
      if (idx < 0) return prev;
      const cur = list[idx];
      const nextItem = list[idx + 1];
      const copy = [...list];

      // If already linked with the next item, unlink the next item (or unlink self if at end of group).
      if (cur.supersetGroupId && nextItem?.supersetGroupId === cur.supersetGroupId) {
        copy[idx + 1] = { ...nextItem, supersetGroupId: null };
        const remainingCount = copy.filter((x) => x.supersetGroupId === cur.supersetGroupId).length;
        if (remainingCount <= 1) {
          copy[idx] = { ...cur, supersetGroupId: null };
        }
      } else if (cur.supersetGroupId && !nextItem) {
        const gid = cur.supersetGroupId;
        copy[idx] = { ...cur, supersetGroupId: null };
        if (copy.filter((x) => x.supersetGroupId === gid).length <= 1) {
          for (let i = 0; i < copy.length; i++) {
            if (copy[i].supersetGroupId === gid) copy[i] = { ...copy[i], supersetGroupId: null };
          }
        }
      } else if (nextItem) {
        const gid = cur.supersetGroupId ?? nextItem.supersetGroupId ?? makeId('ss');
        copy[idx] = { ...cur, supersetGroupId: gid };
        copy[idx + 1] = { ...nextItem, supersetGroupId: gid };
      } else if (cur.supersetGroupId) {
        copy[idx] = { ...cur, supersetGroupId: null };
      }

      return { ...prev, activeSession: { ...prev.activeSession, exercises: copy } };
    });
  }, []);

  const duplicateExerciseInActive = useCallback((sessionExerciseId: string) => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      const list = prev.activeSession.exercises;
      const idx = list.findIndex((e) => e.id === sessionExerciseId);
      if (idx < 0) return prev;
      const src = list[idx];
      const newSeId = makeId('se');
      const clone: SessionExercise = {
        ...src,
        id: newSeId,
        routineExerciseId: null,
        origin: 'added',
        supersetGroupId: null,
        sets: src.sets.map((st, sIdx) => ({
          ...st,
          id: makeId('set'),
          sessionExerciseId: newSeId,
          setIndex: sIdx,
          isCompleted: false,
          completedAt: null,
          isPrE1rm: false,
          isPrVolume: false,
        })),
      };
      const copy = [...list];
      copy.splice(idx + 1, 0, clone);
      return { ...prev, activeSession: { ...prev.activeSession, exercises: copy } };
    });
  }, []);

  const removeExerciseFromActive = useCallback((sessionExerciseId: string) => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      const removed = prev.activeSession.exercises.find((e) => e.id === sessionExerciseId);
      const filtered = prev.activeSession.exercises.filter((e) => e.id !== sessionExerciseId);
      if (removed?.supersetGroupId) {
        const gid = removed.supersetGroupId;
        const left = filtered.filter((e) => e.supersetGroupId === gid).length;
        if (left <= 1) {
          for (let i = 0; i < filtered.length; i++) {
            if (filtered[i].supersetGroupId === gid) filtered[i] = { ...filtered[i], supersetGroupId: null };
          }
        }
      }
      return { ...prev, activeSession: { ...prev.activeSession, exercises: filtered } };
    });
  }, []);

  const fillDownActiveSet = useCallback(
    (sessionExerciseId: string, setId: string, field: 'weight' | 'reps' | 'duration') => {
      setData((prev) => {
        if (!prev.activeSession) return prev;
        return {
          ...prev,
          activeSession: {
            ...prev.activeSession,
            exercises: prev.activeSession.exercises.map((se) => {
              if (se.id !== sessionExerciseId) return se;
              const ex = exerciseMap.get(se.exerciseId);
              const srcIdx = se.sets.findIndex((s) => s.id === setId);
              if (srcIdx < 0 || !ex) return se;
              const src = se.sets[srcIdx];
              const nextSets = se.sets.map((s, idx) => {
                if (idx <= srcIdx || s.isCompleted) return s;
                const patched: LoggedSet = {
                  ...s,
                  weightG: field === 'weight' ? src.weightG : s.weightG,
                  entryUnit: field === 'weight' ? src.entryUnit : s.entryUnit,
                  reps: field === 'reps' ? src.reps : s.reps,
                  durationSec: field === 'duration' ? src.durationSec : s.durationSec,
                };
                const effLoad = computeEffectiveLoadGrams(
                  ex.loadMode,
                  ex.bwCoefficient,
                  patched.weightG ?? 0,
                  prev.activeSession!.bodyweightAtSessionG
                );
                patched.setVolumeG =
                  patched.weightG && patched.reps
                    ? computeSetVolumeGrams(patched.weightG, patched.reps, patched.volumeMultiplierSnapshot, patched.side)
                    : 0;
                patched.e1rmG = patched.reps ? computeE1rmGrams(effLoad, patched.reps, patched.rir, patched.setType) : null;
                return patched;
              });
              return { ...se, sets: nextSets };
            }),
          },
        };
      });
    },
    [exerciseMap]
  );

  const updateActiveSessionMeta = useCallback(
    (patch: Partial<Pick<WorkoutSession, 'name' | 'notes'>>) => {
      setData((prev) => {
        if (!prev.activeSession) return prev;
        return { ...prev, activeSession: { ...prev.activeSession, ...patch } };
      });
    },
    []
  );

  const swapExerciseInActive = useCallback(
    (sessionExerciseId: string, newExerciseId: string, scope: 'today_only' | 'update_routine') => {
      const newEx = exerciseMap.get(newExerciseId);
      if (!newEx) return;
      setData((prev) => {
        if (!prev.activeSession) return prev;
        const targetSe = prev.activeSession.exercises.find((e) => e.id === sessionExerciseId);
        if (!targetSe) return prev;

        const nextExercises = prev.activeSession.exercises.map((se) =>
          se.id !== sessionExerciseId
            ? se
            : {
                ...se,
                exerciseId: newEx.id,
                origin: 'swapped' as const,
                replacesExerciseId: se.replacesExerciseId ?? se.exerciseId,
                swapScope: scope,
                sets: se.sets.map((s) => ({ ...s, volumeMultiplierSnapshot: newEx.volumeMultiplier, isCompleted: false })),
              }
        );

        const nextRoutines =
          scope === 'update_routine' && prev.activeSession.routineId && targetSe.routineExerciseId
            ? prev.routines.map((rt) =>
                rt.id !== prev.activeSession!.routineId
                  ? rt
                  : {
                      ...rt,
                      exercises: rt.exercises.map((re) =>
                        re.id === targetSe.routineExerciseId ? { ...re, exerciseId: newEx.id } : re
                      ),
                    }
              )
            : prev.routines;

        return { ...prev, routines: nextRoutines, activeSession: { ...prev.activeSession, exercises: nextExercises } };
      });
    },
    [exerciseMap]
  );

  const addSetToActive = useCallback(
    (sessionExerciseId: string, setType?: SetType, side: Side = 'both') => {
      setData((prev) => {
        if (!prev.activeSession) return prev;
        return {
          ...prev,
          activeSession: {
            ...prev.activeSession,
            exercises: prev.activeSession.exercises.map((se) => {
              if (se.id !== sessionExerciseId) return se;
              const ex = exerciseMap.get(se.exerciseId);
              if (!ex) return se;
              const last = se.sets[se.sets.length - 1];
              const nextSet = makeBlankSet(
                se.id,
                ex,
                se.sets.length,
                setType ?? (ex.loadMode === 'timed' ? 'isometric_hold' : 'working'),
                side,
                last,
                null,
                null,
                ex.loadMode === 'timed' ? 35 : null,
                se.tempo
              );
              return { ...se, sets: [...se.sets, nextSet] };
            }),
          },
        };
      });
    },
    [exerciseMap, makeBlankSet]
  );

  const applyWarmupsToActive = useCallback(
    (sessionExerciseId: string, workingWeightG: number) => {
      setData((prev) => {
        if (!prev.activeSession) return prev;
        return {
          ...prev,
          activeSession: {
            ...prev.activeSession,
            exercises: prev.activeSession.exercises.map((se) => {
              if (se.id !== sessionExerciseId) return se;
              const ex = exerciseMap.get(se.exerciseId);
              if (!ex) return se;
              const step = resolveIncrementGrams(workingWeightG, ex, prev.equipmentProfile);
              const unit = prev.exercisePrefs[ex.id]?.unitOverride ?? prev.profile.preferredUnit;
              const ramps = generateWarmupSets(workingWeightG, unit, ex.defaultBarWeightG, step);
              const warmRows: LoggedSet[] = ramps.map((w, idx) => ({
                id: makeId('wu'),
                sessionExerciseId: se.id,
                parentSetId: null,
                setIndex: idx,
                setType: 'warmup',
                side: 'both',
                weightG: w.weightG,
                entryUnit: unit,
                volumeMultiplierSnapshot: ex.volumeMultiplier,
                reps: w.reps,
                durationSec: null,
                distanceCm: null,
                rir: null,
                rpe: null,
                tempo: null,
                painScore: null,
                e1rmG: null,
                setVolumeG: computeSetVolumeGrams(w.weightG, w.reps, ex.volumeMultiplier, 'both'),
                isPrE1rm: false,
                isPrVolume: false,
                isCompleted: false,
                completedAt: null,
              }));
              const existingNonWarm = se.sets.filter((s) => s.setType !== 'warmup');
              const merged = [...warmRows, ...existingNonWarm].map((s, idx) => ({ ...s, setIndex: idx }));
              return { ...se, sets: merged };
            }),
          },
        };
      });
    },
    [exerciseMap]
  );

  const updateActiveSet = useCallback(
    (sessionExerciseId: string, setId: string, patch: Partial<LoggedSet>) => {
      setData((prev) => {
        if (!prev.activeSession) return prev;
        return {
          ...prev,
          activeSession: {
            ...prev.activeSession,
            exercises: prev.activeSession.exercises.map((se) => {
              if (se.id !== sessionExerciseId) return se;
              const ex = exerciseMap.get(se.exerciseId);
              if (!ex) return se;
              return {
                ...se,
                sets: se.sets.map((s) => {
                  if (s.id !== setId) return s;
                  const next = { ...s, ...patch };
                  const effLoad = computeEffectiveLoadGrams(
                    ex.loadMode,
                    ex.bwCoefficient,
                    next.weightG ?? 0,
                    prev.activeSession!.bodyweightAtSessionG
                  );
                  next.setVolumeG =
                    next.weightG && next.reps
                      ? computeSetVolumeGrams(next.weightG, next.reps, next.volumeMultiplierSnapshot, next.side)
                      : 0;
                  next.e1rmG = next.reps ? computeE1rmGrams(effLoad, next.reps, next.rir, next.setType) : null;
                  return next;
                }),
              };
            }),
          },
        };
      });
    },
    [exerciseMap]
  );

  const removeActiveSet = useCallback((sessionExerciseId: string, setId: string): LoggedSet | null => {
    const se = data.activeSession?.exercises.find((e) => e.id === sessionExerciseId);
    const removed = se?.sets.find((s) => s.id === setId) ?? null;
    if (!removed) return null;
    setData((prev) => {
      if (!prev.activeSession) return prev;
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          exercises: prev.activeSession.exercises.map((item) =>
            item.id !== sessionExerciseId
              ? item
              : {
                  ...item,
                  sets: item.sets.filter((s) => s.id !== setId).map((s, idx) => ({ ...s, setIndex: idx })),
                }
          ),
        },
      };
    });
    return removed;
  }, [data.activeSession]);

  const restoreSetToActive = useCallback((sessionExerciseId: string, set: LoggedSet) => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          exercises: prev.activeSession.exercises.map((item) => {
            if (item.id !== sessionExerciseId) return item;
            const copy = [...item.sets];
            copy.splice(Math.min(set.setIndex, copy.length), 0, set);
            return { ...item, sets: copy.map((s, idx) => ({ ...s, setIndex: idx })) };
          }),
        },
      };
    });
  }, []);

  const toggleSetComplete = useCallback(
    (sessionExerciseId: string, setId: string) => {
      let restToStart: { sec: number; name: string } | null = null;
      setData((prev) => {
        if (!prev.activeSession) return prev;
        const seList = prev.activeSession.exercises;
        const seIdx = seList.findIndex((e) => e.id === sessionExerciseId);
        const curSe = seIdx >= 0 ? seList[seIdx] : null;
        const nextSe = seIdx >= 0 && seIdx < seList.length - 1 ? seList[seIdx + 1] : null;
        const inCircuitBeforeLast =
          Boolean(curSe?.supersetGroupId) && curSe?.supersetGroupId === nextSe?.supersetGroupId;

        const nextExercises = seList.map((se) => {
          if (se.id !== sessionExerciseId) return se;
          const ex = exerciseMap.get(se.exerciseId);
          if (!ex) return se;
          return {
            ...se,
            sets: se.sets.map((s) => {
              if (s.id !== setId) return s;
              const willComplete = !s.isCompleted;
              const effLoad = computeEffectiveLoadGrams(
                ex.loadMode,
                ex.bwCoefficient,
                s.weightG ?? 0,
                prev.activeSession!.bodyweightAtSessionG
              );
              const vol =
                s.weightG && s.reps
                  ? computeSetVolumeGrams(s.weightG, s.reps, s.volumeMultiplierSnapshot, s.side)
                  : 0;
              const e1rm = s.reps ? computeE1rmGrams(effLoad, s.reps, s.rir, s.setType) : null;
              // Circuit QoL: only start rest timer after finishing the last exercise in the circuit group!
              if (willComplete && prev.profile.autoStartRest && !inCircuitBeforeLast) {
                const restSec = prev.exercisePrefs[ex.id]?.restSecOverride ?? ex.defaultRestSec;
                restToStart = { sec: restSec, name: ex.name };
              }
              return {
                ...s,
                isCompleted: willComplete,
                setVolumeG: vol,
                e1rmG: e1rm,
                completedAt: willComplete ? new Date().toISOString() : null,
              };
            }),
          };
        });
        return { ...prev, activeSession: { ...prev.activeSession, exercises: nextExercises } };
      });

      if (restToStart) {
        triggerCueHaptic('tap', data.profile.timerFeedback);
        const r = restToStart as { sec: number; name: string };
        startRestTimer(r.sec, r.name);
      }
    },
    [exerciseMap, data.profile.timerFeedback, startRestTimer]
  );

  const updateSessionExerciseNote = useCallback((sessionExerciseId: string, note: string) => {
    setData((prev) => {
      if (!prev.activeSession) return prev;
      return {
        ...prev,
        activeSession: {
          ...prev.activeSession,
          exercises: prev.activeSession.exercises.map((se) =>
            se.id === sessionExerciseId ? { ...se, notes: note } : se
          ),
        },
      };
    });
  }, []);

  const finishActiveWorkout = useCallback((): string | null => {
    if (!data.activeSession || finishingRef.current) return null;
    finishingRef.current = true;
    setTimeout(() => {
      finishingRef.current = false;
    }, 1000);
    stopRestTimer();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const ses = data.activeSession;

    let totalVolumeG = 0;
    let totalWorkingSets = 0;
    let totalTutSec = 0;
    const stimulusByTendon = new Map<TendonId, number>();

    const finalizedExercises: SessionExercise[] = ses.exercises.map((se) => {
      const ex = exerciseMap.get(se.exerciseId);
      const priorPrE1rm = ex ? exerciseRanks.get(ex.id)?.allTimePrG ?? 0 : 0;
      const priorMaxVol = data.sessions
        .flatMap((s) => s.exercises)
        .filter((e) => e.exerciseId === se.exerciseId)
        .flatMap((e) => e.sets)
        .filter((st) => st.isCompleted)
        .reduce((max, st) => Math.max(max, st.setVolumeG), 0);

      let runningPrE1rm = priorPrE1rm;
      let runningPrVol = priorMaxVol;

      const sets = se.sets.map((st) => {
        if (!st.isCompleted) return st;
        if (st.setType !== 'warmup') {
          totalWorkingSets += 1;
          totalVolumeG += st.setVolumeG;
        }
        totalTutSec += st.durationSec ?? (st.reps ?? 0) * 3;
        const isPrE1rm = st.e1rmG !== null && st.e1rmG > runningPrE1rm;
        const isVolPrEligible = !['warmup', 'dropset', 'myorep', 'isometric_hold'].includes(st.setType);
        const isPrVolume = isVolPrEligible && st.setVolumeG > 0 && st.setVolumeG > runningPrVol;
        if (isPrE1rm && st.e1rmG) runningPrE1rm = st.e1rmG;
        if (isPrVolume) runningPrVol = st.setVolumeG;
        return { ...st, isPrE1rm, isPrVolume };
      });

      if (ex) {
        const stimList = computeExerciseTendonStimulus(ex, sets, priorPrE1rm || null);
        for (const item of stimList) {
          stimulusByTendon.set(item.tendonId, (stimulusByTendon.get(item.tendonId) ?? 0) + item.stimulus);
        }
      }
      return { ...se, sets };
    });

    const completedSession: WorkoutSession = {
      ...ses,
      exercises: finalizedExercises,
      completedAt: nowIso,
      status: 'completed',
      isPaused: false,
      pausedAt: null,
      totalVolumeG,
      totalWorkingSets,
      totalTutSec,
    };

    const nextTendonStates = { ...data.tendonStates };
    const topStressed = Array.from(stimulusByTendon.entries()).sort((a, b) => b[1] - a[1]);
    const checkDueAt = topStressed.length > 0 ? computeNextMorningCheckAt(nowMs) : null;
    const checkAnchorNames: string[] = [];
    const checkAnchorIds: TendonId[] = [];

    for (const [tid, stim] of topStressed) {
      const cooldown = TENDON_MAP[tid].defaultCooldownHours;
      let updated = applySessionStimulusUpdate(nextTendonStates[tid], stim, data.profile.ageYears, cooldown, nowMs);
      if (topStressed.slice(0, 2).some(([id]) => id === tid) && (updated.acwr >= 1.2 || stim >= 150)) {
        updated = { ...updated, pendingCheckDueAt: checkDueAt, pendingCheckSessionId: completedSession.id };
        checkAnchorNames.push(TENDON_MAP[tid].displayName);
        checkAnchorIds.push(tid);
      }
      nextTendonStates[tid] = updated;
    }

    if (checkDueAt && checkAnchorNames.length > 0) {
      scheduleMorningCheckNotification(checkDueAt, checkAnchorNames, checkAnchorIds).catch(() => {});
    }

    const diffItems = diffSessionVsSnapshot(
      ses.routineSnapshot,
      finalizedExercises.map((se) => ({
        exerciseId: se.exerciseId,
        exerciseName: exerciseMap.get(se.exerciseId)?.name ?? se.exerciseId,
        routineExerciseId: se.routineExerciseId,
        origin: se.origin,
        replacesExerciseId: se.replacesExerciseId,
        swapScope: se.swapScope,
        sets: se.sets,
      }))
    );

    const routine = ses.routineId ? data.routines.find((r) => r.id === ses.routineId) : null;
    const plan = ses.planId ? SYSTEM_PLANS.find((p) => p.id === ses.planId) : null;
    const manualDeloadActive = Boolean(
      data.activePlan?.manualDeloadWeekUntil && Date.parse(data.activePlan.manualDeloadWeekUntil) > nowMs
    );
    const isDeloadWeek = manualDeloadActive || Boolean(plan && plan.deloadWeek && ses.planWeekNumber === plan.deloadWeek);
    const newProposals: StoredProposal[] = [];

    if (routine) {
      for (const se of finalizedExercises) {
        if (!se.routineExerciseId) continue;
        const re = routine.exercises.find((r) => r.id === se.routineExerciseId);
        const ex = exerciseMap.get(se.exerciseId);
        if (!re || !ex) continue;
        const rule = SYSTEM_PROGRESSION_RULES.find((r) => r.id === re.ruleId);
        const params = re.customRuleParams ?? rule?.params;
        if (!params) continue;

        const primaryTendonId = ex.tendonWeights[0]?.tendonId ?? null;
        const tState = primaryTendonId ? nextTendonStates[primaryTendonId] : null;
        const primaryAreaId = ex.muscleWeights[0]?.bodyAreaId;
        const areaScore = primaryAreaId ? areaRanks[primaryAreaId]?.rank.score1000 : null;
        const warning = tState ? evaluateTendonWarning(tState, areaScore) : { level: 'none' as const, reasons: [] };
        const unit = data.exercisePrefs[ex.id]?.unitOverride ?? data.profile.preferredUnit;
        const curWeight =
          re.targetWeightG ?? se.sets.find((s) => s.isCompleted && s.setType !== 'warmup')?.weightG ?? null;

        const prop = evaluateProgression({
          routineExerciseId: re.id,
          exerciseId: ex.id,
          unit,
          stepGrams: resolveIncrementGrams(curWeight ?? 0, ex, data.equipmentProfile),
          barWeightG: ex.defaultBarWeightG ?? undefined,
          params,
          runtimeState: re.runtimeState,
          current: {
            weightG: curWeight,
            repMin: re.targetRepMin,
            repMax: re.targetRepMax,
            sets: re.targetSets,
            durationSec: re.targetDurationSec,
            tempo: re.tempo,
          },
          completedSets: se.sets,
          isDeloadWeek,
          tendonWarningLevel: warning.level,
          tendonId: primaryTendonId,
          latestMorningPain: tState?.latestMorningPain ?? null,
          acwr: tState?.acwr ?? 1.0,
        });

        if (prop) {
          newProposals.push({
            ...prop,
            id: makeId('prop'),
            sessionId: completedSession.id,
            createdAt: nowIso,
            resolvedAt: null,
          });
        }
      }
    }

    const nextPrefs = { ...data.exercisePrefs };
    for (const se of finalizedExercises) {
      if (se.sets.some((s) => s.isCompleted)) {
        const cur = nextPrefs[se.exerciseId] ?? {
          pinnedNote: '',
          isFavorite: false,
          unitOverride: null,
          restSecOverride: null,
          lastPerformedAt: null,
        };
        nextPrefs[se.exerciseId] = { ...cur, lastPerformedAt: nowIso };
      }
    }

    const nextActivePlan = data.activePlan
      ? { ...data.activePlan, currentSlotCursor: data.activePlan.currentSlotCursor + 1 }
      : null;

    setData((prev) => ({
      ...prev,
      activeSession: null,
      sessions: [completedSession, ...prev.sessions],
      tendonStates: nextTendonStates,
      exercisePrefs: nextPrefs,
      activePlan: nextActivePlan,
      proposals: [...newProposals, ...prev.proposals],
      lastReviewSessionId: completedSession.id,
      lastDiffBySession: { ...prev.lastDiffBySession, [completedSession.id]: diffItems },
    }));

    triggerCueHaptic('complete', data.profile.timerFeedback);
    return completedSession.id;
  }, [data, exerciseMap, exerciseRanks, areaRanks, stopRestTimer]);

  // ---------- History, Repeat, Save as Routine & CSV Import (Waves 4 & 5) ----------
  const deletePastSession = useCallback(
    (sessionId: string) => {
      setData((prev) => {
        const remaining = prev.sessions.filter((s) => s.id !== sessionId);
        const validReIds = new Set(prev.routines.flatMap((r) => r.exercises.map((e) => e.id)));
        const existingBaselines: Record<
          TendonId,
          { baselineTestValue: number | null; latestTestValue: number | null; confidence: TendonState['confidence'] }
        > = {} as Record<
          TendonId,
          { baselineTestValue: number | null; latestTestValue: number | null; confidence: TendonState['confidence'] }
        >;
        for (const ts of Object.values(prev.tendonStates)) {
          existingBaselines[ts.tendonId] = {
            baselineTestValue: ts.baselineTestValue,
            latestTestValue: ts.latestTestValue,
            confidence: ts.confidence,
          };
        }
        const recalc = recalculateSessionsAndTendons({
          sessions: remaining,
          exerciseMap,
          morningChecks: prev.morningChecks,
          proposals: prev.proposals.filter((p) => p.sessionId !== sessionId),
          validRoutineExerciseIds: validReIds,
          trainingAge: prev.profile.trainingAge,
          ageYears: prev.profile.ageYears,
          crankyTendons: prev.crankyTendons,
          existingTendonBaselines: existingBaselines,
          nowMs: Date.now(),
        });
        return {
          ...prev,
          sessions: recalc.sessions,
          tendonStates: recalc.tendonStates,
          proposals: recalc.proposals,
        };
      });
    },
    [exerciseMap]
  );

  const updatePastSessionMeta = useCallback(
    (
      sessionId: string,
      patch: Partial<Pick<WorkoutSession, 'name' | 'notes' | 'workoutDate' | 'startedAt' | 'completedAt'>>
    ) => {
      setData((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => (s.id === sessionId ? { ...s, ...patch } : s)),
      }));
    },
    []
  );

  const updatePastSessionSets = useCallback(
    (sessionId: string, exercises: SessionExercise[]) => {
      setData((prev) => {
        const updated = prev.sessions.map((s) => (s.id === sessionId ? { ...s, exercises } : s));
        const validReIds = new Set(prev.routines.flatMap((r) => r.exercises.map((e) => e.id)));
        const existingBaselines = {} as Record<
          TendonId,
          { baselineTestValue: number | null; latestTestValue: number | null; confidence: TendonState['confidence'] }
        >;
        for (const ts of Object.values(prev.tendonStates)) {
          existingBaselines[ts.tendonId] = {
            baselineTestValue: ts.baselineTestValue,
            latestTestValue: ts.latestTestValue,
            confidence: ts.confidence,
          };
        }
        const recalc = recalculateSessionsAndTendons({
          sessions: updated,
          exerciseMap,
          morningChecks: prev.morningChecks,
          proposals: prev.proposals,
          validRoutineExerciseIds: validReIds,
          trainingAge: prev.profile.trainingAge,
          ageYears: prev.profile.ageYears,
          crankyTendons: prev.crankyTendons,
          existingTendonBaselines: existingBaselines,
          nowMs: Date.now(),
        });
        return {
          ...prev,
          sessions: recalc.sessions,
          tendonStates: recalc.tendonStates,
          proposals: recalc.proposals,
        };
      });
    },
    [exerciseMap]
  );

  const repeatPastSession = useCallback(
    (sessionId: string): WorkoutSession | null => {
      const src = data.sessions.find((s) => s.id === sessionId);
      if (!src) return null;
      const nowMs = Date.now();
      const exercises: SessionExercise[] = src.exercises.map((se) => {
        const seId = makeId('se');
        return {
          ...se,
          id: seId,
          routineExerciseId: null,
          origin: 'template',
          sets: se.sets.map((st, idx) => ({
            ...st,
            id: makeId('set'),
            sessionExerciseId: seId,
            setIndex: idx,
            isCompleted: false,
            completedAt: null,
            isPrE1rm: false,
            isPrVolume: false,
          })),
        };
      });
      const ses: WorkoutSession = {
        id: makeId('ses'),
        routineId: src.routineId,
        planId: null,
        planWeekNumber: null,
        name: src.name,
        workoutDate: getLocalWorkoutDate(nowMs),
        startedAt: new Date(nowMs).toISOString(),
        completedAt: null,
        status: 'in_progress',
        isPaused: false,
        pausedAt: null,
        pausedDurationSec: 0,
        routineSnapshot: null,
        bodyweightAtSessionG: currentBodyweightG,
        totalVolumeG: 0,
        totalWorkingSets: 0,
        totalTutSec: 0,
        notes: '',
        exercises,
      };
      setData((prev) => ({ ...prev, activeSession: ses }));
      return ses;
    },
    [data.sessions, currentBodyweightG]
  );

  const saveSessionAsRoutine = useCallback(
    (sessionId: string): Routine | null => {
      const src = data.sessions.find((s) => s.id === sessionId);
      if (!src) return null;
      const rt: Routine = {
        id: makeId('rt_usr'),
        name: `${src.name} (Saved)`,
        isSystem: false,
        goalTag: 'hypertrophy',
        estimatedMinutes: Math.max(20, Math.round(src.totalWorkingSets * 3.5)),
        folder: 'Custom',
        archivedAt: null,
        exercises: src.exercises.map((se) => {
          const ex = exerciseMap.get(se.exerciseId);
          const working = se.sets.filter((s) => s.setType !== 'warmup');
          return {
            id: makeId('re'),
            exerciseId: se.exerciseId,
            tierLabel: ex?.isCompound ? 'T1' : 'T3',
            ruleId: ex?.loadMode === 'timed' ? 'rule_tendon_iso' : 'rule_dp_8_12',
            targetSets: Math.max(1, working.length),
            targetWeightG: working[0]?.weightG ?? null,
            targetRepMin: working[0]?.reps ?? null,
            targetRepMax: working[0]?.reps ? working[0].reps + 2 : null,
            targetDurationSec: working[0]?.durationSec ?? null,
            tempo: se.tempo,
            restSec: ex?.defaultRestSec ?? 90,
            notes: se.notes,
            supersetGroupId: se.supersetGroupId,
            runtimeState: {},
          };
        }),
      };
      setData((prev) => ({ ...prev, routines: [rt, ...prev.routines] }));
      return rt;
    },
    [data.sessions, exerciseMap]
  );

  const importParsedWorkouts = useCallback(
    (
      parsed: ParsedImportResult,
      manualMap: Record<string, string>,
      options?: { dbPerHand?: boolean }
    ) => {
      const dbPerHand = options?.dbPerHand ?? true;
      const mergedMap = { ...parsed.autoMatched, ...manualMap };
      const existingKeys = new Set(data.sessions.map((s) => `${s.workoutDate}::${s.name}::${s.totalWorkingSets}`));
      const toAdd: WorkoutSession[] = [];
      let skippedDuplicates = 0;

      for (const w of parsed.workouts) {
        const bwForDateG = findNearestBodyweightG(data.bodyweightLogs, w.startedAt, currentBodyweightG);
        const byEx = new Map<string, typeof w.sets>();
        for (const st of w.sets) {
          const mappedId = mergedMap[st.exerciseNameRaw];
          if (!mappedId) continue;
          const arr = byEx.get(mappedId) ?? [];
          arr.push(st);
          byEx.set(mappedId, arr);
        }
        if (byEx.size === 0) continue;

        let totalVol = 0;
        let totalSets = 0;
        const sesId = makeId('imp');
        const exercises: SessionExercise[] = Array.from(byEx.entries()).map(([exId, rawSets]) => {
          const ex = exerciseMap.get(exId);
          const seId = makeId('se');
          const sets: LoggedSet[] = rawSets.map((rs, idx) => {
            const mult: 1 | 2 =
              ex?.volumeMultiplier === 2 && !dbPerHand ? 1 : ex?.volumeMultiplier ?? 1;
            const vol = rs.weightG && rs.reps ? computeSetVolumeGrams(rs.weightG, rs.reps, mult, 'both') : 0;
            const eff = rs.weightG
              ? computeEffectiveLoadGrams(ex?.loadMode ?? 'barbell_total', ex?.bwCoefficient ?? 0, rs.weightG, bwForDateG)
              : 0;
            const e1rm = rs.reps ? computeE1rmGrams(eff, rs.reps, rs.rpe ? Math.max(0, 10 - rs.rpe) : null, rs.setType) : null;
            if (rs.setType !== 'warmup') {
              totalSets += 1;
              totalVol += vol;
            }
            return {
              id: makeId('set'),
              sessionExerciseId: seId,
              parentSetId: null,
              setIndex: idx,
              setType: rs.setType,
              side: 'both',
              weightG: rs.weightG,
              entryUnit: parsed.detectedUnit,
              volumeMultiplierSnapshot: mult,
              reps: rs.reps,
              durationSec: rs.durationSec,
              distanceCm: null,
              rir: rs.rpe ? Math.min(5, Math.max(0, 10 - rs.rpe)) : null,
              rpe: rs.rpe,
              tempo: null,
              painScore: null,
              e1rmG: e1rm,
              setVolumeG: vol,
              isPrE1rm: false,
              isPrVolume: false,
              isCompleted: true,
              completedAt: rs.startedAt,
            };
          });
          return {
            id: seId,
            exerciseId: exId,
            routineExerciseId: null,
            origin: 'template',
            replacesExerciseId: null,
            swapScope: null,
            supersetGroupId: null,
            tempo: null,
            routineNoteSnapshot: '',
            notes: '',
            sets,
          };
        });

        const dedupKey = `${w.workoutDate}::${w.workoutName}::${totalSets}`;
        if (existingKeys.has(dedupKey)) {
          skippedDuplicates += 1;
          continue;
        }
        existingKeys.add(dedupKey);

        toAdd.push({
          id: sesId,
          routineId: null,
          planId: null,
          planWeekNumber: null,
          name: w.workoutName,
          workoutDate: w.workoutDate,
          startedAt: w.startedAt,
          completedAt: w.startedAt,
          status: 'completed',
          isPaused: false,
          pausedAt: null,
          pausedDurationSec: 0,
          isImported: true,
          importSource: parsed.source,
          routineSnapshot: null,
          bodyweightAtSessionG: bwForDateG,
          totalVolumeG: totalVol,
          totalWorkingSets: totalSets,
          totalTutSec: totalSets * 30,
          notes: `Imported from ${parsed.source}`,
          exercises,
        });
      }

      if (toAdd.length > 0) {
        setData((prev) => {
          const combined = [...toAdd, ...prev.sessions];
          const recalc = recalculateSessionsAndTendons({
            sessions: combined,
            exerciseMap,
            morningChecks: prev.morningChecks,
            proposals: prev.proposals,
            trainingAge: prev.profile.trainingAge,
            ageYears: prev.profile.ageYears,
            crankyTendons: prev.crankyTendons,
            nowMs: Date.now(),
          });
          return {
            ...prev,
            sessions: recalc.sessions,
          };
        });
      }

      return { importedCount: toAdd.length, skippedDuplicates };
    },
    [data.sessions, data.bodyweightLogs, exerciseMap, currentBodyweightG]
  );

  const clearImportedSessions = useCallback(() => {
    setData((prev) => {
      const remaining = prev.sessions.filter((s) => !s.isImported);
      const recalc = recalculateSessionsAndTendons({
        sessions: remaining,
        exerciseMap,
        morningChecks: prev.morningChecks,
        proposals: prev.proposals,
        trainingAge: prev.profile.trainingAge,
        ageYears: prev.profile.ageYears,
        crankyTendons: prev.crankyTendons,
        nowMs: Date.now(),
      });
      return { ...prev, sessions: recalc.sessions };
    });
  }, [exerciseMap]);

  // ---------- Review & Tendon Actions ----------
  const resolveProposals = useCallback(
    (
      decisions: Array<{
        proposalId: string;
        status: 'accepted' | 'modified' | 'held' | 'tendon_paused';
        finalPayload?: ProgressionPayload;
      }>
    ) => {
      const nowIso = new Date().toISOString();
      setData((prev) => {
        const decMap = new Map(decisions.map((d) => [d.proposalId, d]));
        let nextRoutines = prev.routines;

        const nextProposals = prev.proposals.map((p) => {
          const dec = decMap.get(p.id);
          if (!dec) return p;
          const payload =
            dec.status === 'accepted'
              ? p.proposedPayload
              : dec.status === 'modified' || dec.status === 'tendon_paused'
                ? dec.finalPayload ?? p.safeAlternative ?? p.currentPayload
                : p.currentPayload;

          if (dec.status === 'accepted' || dec.status === 'modified' || dec.status === 'tendon_paused') {
            nextRoutines = nextRoutines.map((rt) => ({
              ...rt,
              exercises: rt.exercises.map((re) =>
                re.id !== p.routineExerciseId
                  ? re
                  : {
                      ...re,
                      targetWeightG: payload.weightG,
                      targetSets: payload.sets,
                      targetRepMin: payload.repMin,
                      targetRepMax: payload.repMax,
                      targetDurationSec: payload.durationSec,
                      tempo: payload.tempo ?? re.tempo,
                      runtimeState: p.nextState,
                    }
              ),
            }));
          }

          return { ...p, status: dec.status, resolvedAt: nowIso };
        });

        return { ...prev, routines: nextRoutines, proposals: nextProposals };
      });
    },
    []
  );

  const submitMorningCheck = useCallback((tendonId: TendonId, painScore: number, side: Side) => {
    const nowMs = Date.now();
    const record: MorningCheckRecord = {
      id: makeId('mc'),
      tendonId,
      side,
      painScore,
      zoneResult: classifyPainZone(painScore),
      recordedAt: new Date(nowMs).toISOString(),
    };
    setData((prev) => ({
      ...prev,
      morningChecks: [record, ...prev.morningChecks],
      tendonStates: {
        ...prev.tendonStates,
        [tendonId]: applyMorningCheckUpdate(prev.tendonStates[tendonId], painScore, side, nowMs),
      },
    }));
  }, []);

  const logTendonBenchmark = useCallback(
    (tendonId: TendonId, rawValue: number, painScore: number) => {
      const nowMs = Date.now();
      const anchor = TENDON_MAP[tendonId];
      const exId = anchor.benchmarkExerciseId;
      const pair = exId ? STANDARDS_INDEX.get(exId) : null;
      const curve = pair ? resolveCurveParams(data.profile.rankCurveSex, pair.male, pair.female) : null;
      const rank = curve
        ? evaluateStrengthRank(rawValue, currentBodyweightG / 1000, data.profile.ageYears, curve, false)
        : { score1000: 500, percentile: 50, tier: 'platinum' as MuscleRankTier, subTier: 1 as const };

      setData((prev) => {
        const cur = prev.tendonStates[tendonId];
        const blendedScore = Math.round(Math.min(1000, Math.max(1, 0.7 * rank.score1000 + 0.3 * cur.score)));
        const nextConf = painScore >= 5 ? 'flagged' : cur.confidence === 'verified' ? 'verified' : 'calibrated';
        return {
          ...prev,
          tendonStates: {
            ...prev.tendonStates,
            [tendonId]: {
              ...cur,
              score: blendedScore,
              confidence: nextConf,
              baselineTestValue: cur.baselineTestValue ?? rawValue,
              latestTestValue: rawValue,
              latestMorningPain: painScore,
              updatedAt: new Date(nowMs).toISOString(),
            },
          },
        };
      });
    },
    [data.profile.rankCurveSex, data.profile.ageYears, currentBodyweightG]
  );

  const getExerciseChartSeries = useCallback(
    (exerciseId: string) => {
      const unit = data.exercisePrefs[exerciseId]?.unitOverride ?? data.profile.preferredUnit;
      return [...data.sessions]
        .reverse()
        .map((ses) => {
          const se = ses.exercises.find((e) => e.exerciseId === exerciseId);
          if (!se) return null;
          const done = se.sets.filter((s) => s.isCompleted && s.setType !== 'warmup');
          if (done.length === 0) return null;
          const bestE1rm = Math.max(...done.map((s) => s.e1rmG ?? 0));
          const vol = done.reduce((a, s) => a + s.setVolumeG, 0);
          return {
            date: ses.workoutDate,
            label: ses.workoutDate.slice(5),
            e1rm: fromGrams(bestE1rm, unit, 1),
            volume: Math.round(fromGrams(vol, unit, 0)),
          };
        })
        .filter(Boolean) as Array<{ date: string; e1rm: number; volume: number; label: string }>;
    },
    [data.sessions, data.exercisePrefs, data.profile.preferredUnit]
  );

  const getWeeklyVolumeSeries = useCallback(() => {
    const unit = data.profile.preferredUnit;
    const buckets = new Map<string, { volume: number; sessions: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.now() - i * 7 * 86400000);
      const key = `${d.getMonth() + 1}/${d.getDate()}`;
      buckets.set(key, { volume: 0, sessions: 0 });
    }
    const keys = Array.from(buckets.keys());
    for (const ses of data.sessions) {
      const daysAgo = (Date.now() - Date.parse(ses.completedAt ?? ses.startedAt)) / 86400000;
      const idx = 5 - Math.min(5, Math.max(0, Math.floor(daysAgo / 7)));
      const k = keys[idx];
      const b = buckets.get(k);
      if (b) {
        b.volume += Math.round(fromGrams(ses.totalVolumeG, unit, 0));
        b.sessions += 1;
      }
    }
    return keys.map((label) => ({ label, ...(buckets.get(label) ?? { volume: 0, sessions: 0 }) }));
  }, [data.sessions, data.profile.preferredUnit]);

  const restoreBackupJson = useCallback(
    (rawJson: string): { ok: boolean; error?: string; sessionsCount?: number } => {
      try {
        const parsed = JSON.parse(rawJson) as Partial<PersistedState>;
        if (!parsed || typeof parsed !== 'object' || !parsed.profile || !parsed.tendonStates) {
          return { ok: false, error: 'Invalid Sinew backup file: missing profile or tendonStates.' };
        }
        if (!Array.isArray(parsed.sessions) || !Array.isArray(parsed.routines)) {
          return { ok: false, error: 'Invalid Sinew backup file: sessions or routines must be arrays.' };
        }
        stopRestTimer();
        const base = createInitialPersistedState();
        const merged: PersistedState = {
          ...base,
          ...parsed,
          profile: { ...base.profile, ...parsed.profile },
          equipmentProfile: parsed.equipmentProfile ?? base.equipmentProfile,
          tendonStates: { ...base.tendonStates, ...parsed.tendonStates },
          starterBaselines: Array.isArray(parsed.starterBaselines) ? parsed.starterBaselines : [],
          bodyMeasurements: Array.isArray(parsed.bodyMeasurements) ? parsed.bodyMeasurements : [],
          progressPhotos: Array.isArray(parsed.progressPhotos) ? parsed.progressPhotos : [],
          bodyDisplayPrefs: { ...createInitialPersistedState().bodyDisplayPrefs, ...(parsed.bodyDisplayPrefs ?? {}) },
          rankHistory: Array.isArray(parsed.rankHistory) ? parsed.rankHistory : [],
          activeSession: null,
        };
        setData(merged);
        lastSavedRef.current = '';
        return { ok: true, sessionsCount: merged.sessions.length };
      } catch {
        return { ok: false, error: 'Could not parse JSON file.' };
      }
    },
    [stopRestTimer]
  );

  const resetAllData = useCallback(() => {
    stopRestTimer();
    const fresh = createInitialPersistedState();
    setData(fresh);
    lastSavedRef.current = '';
    repoRef.current?.clearState().catch(() => {});
  }, [stopRestTimer]);

  const value = useMemo<SinewContextValue>(
    () => ({
      loaded,
      storageBackend,
      data,
      allExercises,
      exerciseMap,
      plans: allPlans,
      rules: SYSTEM_PROGRESSION_RULES,
      currentBodyweightG,
      exerciseRanks,
      areaRanks,
      muscleSideCache,
      topSideAsymmetry,
      updateBodyDisplayPrefs,
      activePlan,
      nextWorkoutRoutine,
      nextWorkoutReason,
      dueMorningCheckTendons,
      restTimer,
      restSecondsLeft,
      completeOnboarding,
      updateProfile,
      updateEquipmentProfile,
      logBodyweight,
      updateBodyweight,
      deleteBodyweight,
      logBodyMeasurement,
      updateBodyMeasurement,
      deleteBodyMeasurement,
      setMetricGoal,
      launchTendonArmor,
      enableManualDeloadWeek,
      dismissDeloadUntil,
      addProgressPhoto,
      deleteProgressPhoto,
      createCustomPlan,
      deleteCustomPlan,
      activatePlan,
      setExercisePref,
      createCustomExercise,
      deleteCustomExercise,
      createRoutine,
      duplicateRoutine,
      archiveRoutine,
      unarchiveRoutine,
      updateRoutine,
      addExerciseToRoutine,
      addMultipleExercisesToRoutine,
      removeExerciseFromRoutine,
      reorderRoutineExercise,
      updateRoutineExercise,
      toggleRoutineSupersetLink,
      startWorkout,
      discardActiveWorkout,
      togglePauseWorkout,
      addExerciseToActive,
      addMultipleExercisesToActive,
      reorderActiveExercise,
      toggleActiveSupersetLink,
      duplicateExerciseInActive,
      removeExerciseFromActive,
      fillDownActiveSet,
      updateActiveSessionMeta,
      swapExerciseInActive,
      addSetToActive,
      applyWarmupsToActive,
      updateActiveSet,
      removeActiveSet,
      restoreSetToActive,
      toggleSetComplete,
      updateSessionExerciseNote,
      finishActiveWorkout,
      deletePastSession,
      updatePastSessionMeta,
      updatePastSessionSets,
      repeatPastSession,
      saveSessionAsRoutine,
      importParsedWorkouts,
      clearImportedSessions,
      resolveProposals,
      submitMorningCheck,
      logTendonBenchmark,
      startRestTimer,
      adjustRestTimer,
      stopRestTimer,
      getExerciseChartSeries,
      getWeeklyVolumeSeries,
      getLastPerformanceForExercise,
      restoreBackupJson,
      resetAllData,
    }),
    [
      loaded, storageBackend, data, allExercises, exerciseMap, allPlans, currentBodyweightG, exerciseRanks,
      areaRanks, muscleSideCache, topSideAsymmetry, updateBodyDisplayPrefs,
      activePlan, nextWorkoutRoutine, nextWorkoutReason, dueMorningCheckTendons,
      restTimer, restSecondsLeft, completeOnboarding, updateProfile, updateEquipmentProfile, logBodyweight,
      updateBodyweight, deleteBodyweight, logBodyMeasurement, updateBodyMeasurement, deleteBodyMeasurement,
      setMetricGoal, launchTendonArmor, enableManualDeloadWeek, dismissDeloadUntil,
      addProgressPhoto, deleteProgressPhoto, createCustomPlan,
      deleteCustomPlan, activatePlan, setExercisePref, createCustomExercise,
      deleteCustomExercise, createRoutine, duplicateRoutine, archiveRoutine, unarchiveRoutine, updateRoutine,
      addExerciseToRoutine, addMultipleExercisesToRoutine, removeExerciseFromRoutine, reorderRoutineExercise,
      updateRoutineExercise, toggleRoutineSupersetLink, startWorkout, discardActiveWorkout,
      togglePauseWorkout, addExerciseToActive, addMultipleExercisesToActive, reorderActiveExercise,
      toggleActiveSupersetLink, duplicateExerciseInActive, removeExerciseFromActive, fillDownActiveSet,
      updateActiveSessionMeta,
      swapExerciseInActive, addSetToActive, applyWarmupsToActive, updateActiveSet, removeActiveSet,
      restoreSetToActive, toggleSetComplete, updateSessionExerciseNote, finishActiveWorkout, deletePastSession,
      updatePastSessionMeta, updatePastSessionSets, repeatPastSession, saveSessionAsRoutine, importParsedWorkouts,
      clearImportedSessions, resolveProposals, submitMorningCheck, logTendonBenchmark,
      startRestTimer, adjustRestTimer, stopRestTimer, getExerciseChartSeries,
      getWeeklyVolumeSeries, getLastPerformanceForExercise, restoreBackupJson, resetAllData,
    ]
  );

  return <SinewContext.Provider value={value}>{children}</SinewContext.Provider>;
}

export function useSinew() {
  const ctx = useContext(SinewContext);
  if (!ctx) throw new Error('useSinew must be used inside SinewProvider');
  return ctx;
}

export { scoreToMuscleRank, scoreToTendonRank };
