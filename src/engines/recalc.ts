// Pure deterministic recalculation engine (ZERO React / SQLite imports).
// Chronologically recomputes set metrics, session rollups, PR flags, tendon ACWR/scores,
// and cleans orphaned pending proposals whenever past sessions or routines change.

import { computeE1rmGrams, computeSetVolumeGrams, parseTempoSeconds } from '@/engines/calc';
import {
  applyMorningCheckUpdate,
  applySessionStimulusUpdate,
  computeExerciseTendonStimulus,
  getStarterTendonPrior,
} from '@/engines/tendon';
import type {
  Exercise,
  LoggedSet,
  Side,
  TendonId,
  TendonState,
  TrainingAge,
} from '@/types/domain';

export const ALL_TENDON_IDS: TendonId[] = [
  'shoulder_complex',
  'elbow_anterior_flexor',
  'elbow_posterior_extensor',
  'wrist_grip',
  'spine_core',
  'hip_posterior',
  'knee_patellar_quad',
  'ankle_achilles',
];

export interface RecalcSessionExercise {
  id: string;
  exerciseId: string;
  routineExerciseId: string | null;
  sets: LoggedSet[];
}

export interface RecalcSession<TEx extends RecalcSessionExercise = RecalcSessionExercise> {
  id: string;
  startedAt: string;
  completedAt: string | null;
  bodyweightAtSessionG: number;
  totalVolumeG: number;
  totalWorkingSets: number;
  totalTutSec: number;
  isImported?: boolean;
  exercises: TEx[];
}

export interface RecalcMorningCheck {
  tendonId: TendonId;
  side: Side;
  painScore: number;
  recordedAt: string;
}

export interface RecalcProposalRef {
  id: string;
  sessionId: string;
  routineExerciseId: string;
  status: string;
}

export interface RecalcOptions<
  TSession extends RecalcSession<TEx>,
  TEx extends RecalcSessionExercise,
  TProposal extends RecalcProposalRef,
> {
  sessions: TSession[]; // Any order; returned sorted newest-first
  exerciseMap: Map<string, Exercise>;
  morningChecks: RecalcMorningCheck[];
  proposals: TProposal[];
  validRoutineExerciseIds?: Set<string>;
  trainingAge: TrainingAge;
  ageYears: number;
  crankyTendons?: TendonId[];
  existingTendonBaselines?: Partial<
    Record<TendonId, { baselineTestValue: number | null; latestTestValue: number | null; confidence: TendonState['confidence'] }>
  >;
  nowMs: number;
  preserveImportedTendonOnly?: boolean;
}

export interface RecalcResult<TSession, TProposal> {
  sessions: TSession[]; // newest-first with recomputed volumes, e1RMs, PRs, rollups
  tendonStates: Record<TendonId, TendonState>;
  proposals: TProposal[]; // orphaned pending proposals pruned
}

export function buildFreshTendonStates(
  trainingAge: TrainingAge,
  ageYears: number,
  crankyTendons: TendonId[] = [],
  existingBaselines?: Partial<
    Record<TendonId, { baselineTestValue: number | null; latestTestValue: number | null; confidence: TendonState['confidence'] }>
  >,
  nowIso: string = new Date().toISOString()
): Record<TendonId, TendonState> {
  const out = {} as Record<TendonId, TendonState>;
  for (const tid of ALL_TENDON_IDS) {
    const isCranky = crankyTendons.includes(tid);
    const prior = getStarterTendonPrior(trainingAge, ageYears, isCranky);
    const prevBase = existingBaselines?.[tid];
    out[tid] = {
      tendonId: tid,
      score: prior.score,
      confidence: isCranky ? 'flagged' : prevBase?.confidence ?? 'estimated',
      recoveryStatus: 'ready',
      acuteLoad7d: 0,
      chronicLoad28d: prior.chronicFloor,
      acwr: 0.7,
      readyAt: null,
      lastStimulusAt: null,
      pendingCheckDueAt: null,
      pendingCheckSessionId: null,
      cleanWeeksStreak: 0,
      baselineTestValue: prevBase?.baselineTestValue ?? null,
      latestTestValue: prevBase?.latestTestValue ?? null,
      latestMorningPain: null,
      affectedSide: isCranky ? 'both' : 'none',
      updatedAt: nowIso,
    };
  }
  return out;
}

/**
 * Finds the nearest bodyweight entry at or before targetIso; falls back to earliest or fallbackG.
 */
export function findNearestBodyweightG(
  logs: Array<{ weightG: number; recordedAt: string }>,
  targetIso: string,
  fallbackG: number
): number {
  if (logs.length === 0) return fallbackG;
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return fallbackG;

  let bestBefore: { weightG: number; ms: number } | null = null;
  let earliest: { weightG: number; ms: number } | null = null;
  for (const log of logs) {
    const ms = Date.parse(log.recordedAt);
    if (!Number.isFinite(ms)) continue;
    if (!earliest || ms < earliest.ms) earliest = { weightG: log.weightG, ms };
    if (ms <= targetMs && (!bestBefore || ms > bestBefore.ms)) {
      bestBefore = { weightG: log.weightG, ms };
    }
  }
  return bestBefore?.weightG ?? earliest?.weightG ?? fallbackG;
}

export function recalculateSessionsAndTendons<
  TSession extends RecalcSession<TEx>,
  TEx extends RecalcSessionExercise,
  TProposal extends RecalcProposalRef,
>(opts: RecalcOptions<TSession, TEx, TProposal>): RecalcResult<TSession, TProposal> {
  const {
    sessions,
    exerciseMap,
    morningChecks,
    proposals,
    validRoutineExerciseIds,
    trainingAge,
    ageYears,
    crankyTendons = [],
    existingTendonBaselines,
    nowMs,
  } = opts;

  const nowIso = new Date(nowMs).toISOString();

  // Sort oldest -> newest for chronological PR & tendon replay
  const chronological = [...sessions].sort((a, b) =>
    (a.completedAt ?? a.startedAt).localeCompare(b.completedAt ?? b.startedAt)
  );

  const bestE1rmByEx = new Map<string, number>();
  const bestVolByEx = new Map<string, number>();
  const tendonStates = buildFreshTendonStates(trainingAge, ageYears, crankyTendons, existingTendonBaselines, nowIso);

  // Merge live sessions + morning checks chronologically for tendon replay
  type TimelineEvent =
    | { kind: 'session'; ms: number; sessionIndex: number }
    | { kind: 'check'; ms: number; check: RecalcMorningCheck };
  const timeline: TimelineEvent[] = [];

  const recomputedSessions: TSession[] = chronological.map((ses, sIdx) => {
    let totalVolumeG = 0;
    let totalWorkingSets = 0;
    let totalTutSec = 0;

    const nextExercises = ses.exercises.map((se) => {
      const ex = exerciseMap.get(se.exerciseId);
      const nextSets = se.sets.map((st) => {
        if (!st.isCompleted) {
          return { ...st, e1rmG: null, setVolumeG: 0, isPrE1rm: false, isPrVolume: false };
        }
        const mult = (st.volumeMultiplierSnapshot ?? ex?.volumeMultiplier ?? 1) as 1 | 2;
        const vol =
          st.weightG && st.reps ? computeSetVolumeGrams(st.weightG, st.reps, mult, st.side) : 0;
        const e1rm =
          st.weightG && st.reps
            ? computeE1rmGrams(st.weightG, st.reps, st.rir ?? 0, st.setType)
            : null;

        let isPrE1rm = false;
        let isPrVolume = false;
        const isWorking = st.setType !== 'warmup';
        const isVolPrEligible = !['warmup', 'dropset', 'myorep', 'isometric_hold'].includes(st.setType);

        if (isWorking) {
          totalWorkingSets += 1;
          totalVolumeG += vol;
          if (st.durationSec) {
            totalTutSec += st.durationSec;
          } else if (st.reps) {
            totalTutSec += Math.round(st.reps * parseTempoSeconds(st.tempo).totalPerRep);
          }

          if (e1rm !== null) {
            const prevBest = bestE1rmByEx.get(se.exerciseId) ?? 0;
            if (e1rm > prevBest) {
              isPrE1rm = true;
              bestE1rmByEx.set(se.exerciseId, e1rm);
            }
          }
          if (isVolPrEligible && vol > 0) {
            const prevVol = bestVolByEx.get(se.exerciseId) ?? 0;
            if (vol > prevVol) {
              isPrVolume = true;
              bestVolByEx.set(se.exerciseId, vol);
            }
          }
        }

        return { ...st, setVolumeG: vol, e1rmG: e1rm, isPrE1rm, isPrVolume };
      });

      return { ...se, sets: nextSets };
    });

    const sesMs = Date.parse(ses.completedAt ?? ses.startedAt);
    if (!ses.isImported && Number.isFinite(sesMs)) {
      timeline.push({ kind: 'session', ms: sesMs, sessionIndex: sIdx });
    }

    return {
      ...ses,
      totalVolumeG,
      totalWorkingSets,
      totalTutSec,
      exercises: nextExercises,
    };
  });

  for (const check of morningChecks) {
    const ms = Date.parse(check.recordedAt);
    if (Number.isFinite(ms)) timeline.push({ kind: 'check', ms, check });
  }
  timeline.sort((a, b) => a.ms - b.ms);

  for (const ev of timeline) {
    if (ev.kind === 'session') {
      const ses = recomputedSessions[ev.sessionIndex];
      const stimByTendon = new Map<TendonId, number>();
      for (const se of ses.exercises) {
        const ex = exerciseMap.get(se.exerciseId);
        if (!ex) continue;
        const hits = computeExerciseTendonStimulus(ex, se.sets, ses.bodyweightAtSessionG);
        for (const h of hits) {
          stimByTendon.set(h.tendonId, (stimByTendon.get(h.tendonId) ?? 0) + h.stimulus);
        }
      }
      for (const [tid, stim] of stimByTendon.entries()) {
        const cur = tendonStates[tid];
        if (!cur) continue;
        tendonStates[tid] = applySessionStimulusUpdate(cur, stim, ageYears, 36, ev.ms);
      }
    } else {
      const cur = tendonStates[ev.check.tendonId];
      if (!cur) continue;
      tendonStates[ev.check.tendonId] = applyMorningCheckUpdate(
        cur,
        ev.check.painScore,
        ev.check.side,
        ev.ms
      );
    }
  }

  // Prune orphaned pending proposals (deleted session or removed routine exercise)
  const validSessionIds = new Set(recomputedSessions.map((s) => s.id));
  const nextProposals = proposals.filter((p) => {
    if (!validSessionIds.has(p.sessionId)) return false;
    if (p.status === 'pending' && validRoutineExerciseIds && !validRoutineExerciseIds.has(p.routineExerciseId)) {
      return false;
    }
    return true;
  });

  return {
    sessions: recomputedSessions.reverse(), // newest-first
    tendonStates,
    proposals: nextProposals,
  };
}
