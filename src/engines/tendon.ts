// Pure tendon adaptation, ACWR workload, musculotendinous attribution & 24h pain gate engine.

import { parseTempoSeconds } from '@/engines/calc';
import type {
  AffectedSide,
  Exercise,
  LoggedSet,
  PainZone,
  Side,
  StressType,
  TendonId,
  TendonState,
  TrainingAge,
  WarningLevel,
} from '@/types/domain';

export function getStarterTendonPrior(
  trainingAge: TrainingAge,
  ageYears: number,
  isCrankyFlagged: boolean
): { score: number; chronicFloor: number } {
  const baseByAge: Record<TrainingAge, number> = {
    sedentary: 220,
    casual: 340,
    consistent: 480,
    veteran: 600,
  };
  const chronicByTraining: Record<TrainingAge, number> = {
    sedentary: 180,
    casual: 320,
    consistent: 520,
    veteran: 750,
  };

  // Gentle age curve reflects slower baseline tendon stiffness/turnover in older decades
  const ageOffset = ageYears > 45 ? -Math.min(70, Math.round((ageYears - 45) * 2.5)) : 0;
  let score = Math.max(100, baseByAge[trainingAge] + ageOffset);
  if (isCrankyFlagged) {
    score = Math.min(score, 320);
  }

  return {
    score,
    chronicFloor: chronicByTraining[trainingAge],
  };
}

/**
 * Adaptation speed alpha per session, calibrated so tendons climb ~3-6x slower than muscle e1RM.
 * Older age slightly slows collagen turnover rate.
 */
export function getTendonAlpha(ageYears: number): number {
  if (ageYears < 30) return 0.08;
  if (ageYears <= 45) return 0.065;
  if (ageYears <= 60) return 0.05;
  return 0.04;
}

const STRESS_MULTIPLIERS: Record<StressType, number> = {
  dynamic: 1.0,
  long_length_tensile: 1.25,
  compressive: 1.1,
  shear: 1.15,
  isometric: 1.3,
  eccentric_heavy: 1.2,
};

const MAPPING_CONFIDENCE_DAMPING = {
  curated: 1.0,
  mapped: 0.65,
  generic: 0.4,
} as const;

export function getTempoTendonMultiplier(tempo: string | null, setType: LoggedSet['setType']): number {
  if (setType === 'isometric_hold') return 1.3;
  if (!tempo) return 0.75; // honest default when tempo isn't logged
  const parsed = parseTempoSeconds(tempo);
  if (!parsed.isValid) return 0.75;
  if (parsed.eccentric >= 3) return 1.0;
  if (parsed.eccentric >= 2) return 0.85;
  return 0.45; // fast / bouncy reps heavily discounted
}

export function getCollagenWindowMultiplier(hoursSinceLastLoad: number | null): number {
  if (hoursSinceLastLoad === null) return 1.0;
  if (hoursSinceLastLoad < 24) return 0.25; // high fatigue, minimal positive remodeling
  if (hoursSinceLastLoad < 36) return 0.65;
  if (hoursSinceLastLoad <= 168) return 1.0; // optimal 36h - 7d window
  return 0.85; // mild detraining drift past 7 days
}

/**
 * Computes raw tendon stimulus S for a single exercise across completed sets.
 * Resolves overlap cleanly (e.g. Incline Curl loads LHBT/shoulder AND elbow anterior flexor).
 */
export function computeExerciseTendonStimulus(
  exercise: Exercise,
  completedSets: LoggedSet[],
  referenceE1rmG: number | null
): Array<{ tendonId: TendonId; stimulus: number; side: Side }> {
  const confidenceScale = MAPPING_CONFIDENCE_DAMPING[exercise.mappingConfidence];
  const stressMult = STRESS_MULTIPLIERS[exercise.stressType] ?? 1.0;

  const totals = new Map<TendonId, { stimulus: number; side: Side }>();

  for (const set of completedSets) {
    if (!set.isCompleted) continue;

    // Warmups carry tiny stimulus; dropsets & myo-reps carry high fatigue with moderated peak load
    const setScale =
      set.setType === 'warmup'
        ? 0.15
        : set.setType === 'dropset'
          ? 0.65
          : set.setType === 'myorep'
            ? 0.82
            : set.setType === 'amrap' || set.setType === 'failure'
              ? 1.15
              : 1.0;

    // Relative load factor (normalized 0.4..1.15)
    let relLoad = 0.75;
    if (set.setType === 'isometric_hold') {
      relLoad = 0.9;
    } else if (referenceE1rmG && referenceE1rmG > 0 && set.weightG && set.weightG > 0) {
      relLoad = Math.min(1.15, Math.max(0.4, set.weightG / referenceE1rmG));
    }

    const tempoMult = getTempoTendonMultiplier(set.tempo, set.setType);
    const parsedTempo = parseTempoSeconds(set.tempo);
    const tutSec =
      set.setType === 'isometric_hold' || (set.durationSec && set.durationSec > 0)
        ? Math.min(90, set.durationSec ?? 30)
        : Math.min(60, (set.reps ?? 0) * parsedTempo.totalPerRep);

    const baseStim = tutSec * relLoad * tempoMult * stressMult * setScale * exercise.tendonMultiplier * confidenceScale;

    for (const tw of exercise.tendonWeights) {
      const stim = baseStim * tw.weight;
      if (stim <= 0) continue;

      const prev = totals.get(tw.tendonId);
      const mergedSide: Side = !prev ? set.side : prev.side === set.side ? set.side : 'both';
      totals.set(tw.tendonId, {
        stimulus: (prev?.stimulus ?? 0) + stim,
        side: mergedSide,
      });
    }
  }

  return Array.from(totals.entries()).map(([tendonId, v]) => ({
    tendonId,
    stimulus: Math.round(v.stimulus * 10) / 10,
    side: v.side,
  }));
}

export function classifyPainZone(painScore: number): PainZone {
  if (painScore <= 2) return 'green';
  if (painScore <= 4) return 'amber';
  return 'red';
}

export function evaluateTendonWarning(
  state: Pick<TendonState, 'acwr' | 'confidence' | 'latestMorningPain' | 'score'>,
  linkedMuscleScore?: number | null
): { level: WarningLevel; reasons: string[] } {
  const reasons: string[] = [];
  let level: WarningLevel = 'none';

  const bump = (next: WarningLevel) => {
    const order: WarningLevel[] = ['none', 'info', 'amber', 'red'];
    if (order.indexOf(next) > order.indexOf(level)) level = next;
  };

  if (state.confidence === 'flagged' || (state.latestMorningPain !== null && state.latestMorningPain >= 5)) {
    bump('red');
    reasons.push(`Recent joint pain ${state.latestMorningPain ?? '5+'}/10`);
  } else if (state.latestMorningPain !== null && state.latestMorningPain >= 3) {
    bump('amber');
    reasons.push(`Mild morning stiffness ${state.latestMorningPain}/10`);
  }

  if (state.acwr >= 1.5) {
    bump('red');
    reasons.push(`Weekly load spike (${state.acwr.toFixed(2)}× norm)`);
  } else if (state.acwr >= 1.26) {
    bump('amber');
    reasons.push(`Load ramping (${state.acwr.toFixed(2)}× norm)`);
  }

  if (linkedMuscleScore && linkedMuscleScore > 0) {
    const gap = linkedMuscleScore - state.score;
    if (gap > 150) {
      bump('amber');
      reasons.push(`Engine ahead of chassis (+${Math.round(gap)} pt gap)`);
    } else if (gap > 80) {
      bump('info');
      reasons.push(`Chassis lagging (+${Math.round(gap)} pt gap)`);
    }
  }

  return { level, reasons };
}

/**
 * Computes next morning's local check timestamp (>= 12h after session, targeted at ~08:00 AM local).
 * Aggregates into a single check prompt instead of spamming per tendon.
 */
export function computeNextMorningCheckAt(completedAtMs: number): string {
  const d = new Date(completedAtMs + 12 * 3600 * 1000);
  d.setHours(8, 0, 0, 0);
  if (d.getTime() < completedAtMs + 12 * 3600 * 1000) {
    d.setDate(d.getDate() + 1);
  }
  return d.toISOString();
}

export function applyMorningCheckUpdate(
  state: TendonState,
  painScore: number,
  side: Side,
  nowMs: number
): TendonState {
  const zone = classifyPainZone(painScore);
  const nowIso = new Date(nowMs).toISOString();

  if (zone === 'red') {
    const affectedSide: AffectedSide =
      side === 'both'
        ? 'both'
        : state.affectedSide === 'none' || state.affectedSide === side
          ? side
          : 'both';
    return {
      ...state,
      confidence: 'flagged',
      latestMorningPain: painScore,
      affectedSide,
      cleanWeeksStreak: 0,
      pendingCheckDueAt: null,
      pendingCheckSessionId: null,
      updatedAt: nowIso,
    };
  }

  if (zone === 'amber') {
    return {
      ...state,
      latestMorningPain: painScore,
      pendingCheckDueAt: null,
      pendingCheckSessionId: null,
      updatedAt: nowIso,
    };
  }

  // Green (0-2/10)
  const nextStreak = state.cleanWeeksStreak + 1;
  const recoveredConfidence =
    state.confidence === 'flagged' && nextStreak >= 2
      ? 'calibrated'
      : state.confidence === 'calibrated' && nextStreak >= 3 && state.baselineTestValue !== null
        ? 'verified'
        : state.confidence;

  return {
    ...state,
    confidence: recoveredConfidence,
    latestMorningPain: painScore,
    affectedSide: recoveredConfidence === 'flagged' ? state.affectedSide : 'none',
    cleanWeeksStreak: nextStreak,
    pendingCheckDueAt: null,
    pendingCheckSessionId: null,
    updatedAt: nowIso,
  };
}

/**
 * Updates tendon score slowly via EMA with a hard max weekly climb (+15 pts)
 * and computes updated ACWR from rolling 7d/28d stimulus.
 */
export function applySessionStimulusUpdate(
  state: TendonState,
  sessionStimulus: number,
  ageYears: number,
  cooldownHours: number,
  nowMs: number
): TendonState {
  const lastMs = state.lastStimulusAt ? Date.parse(state.lastStimulusAt) : null;
  const hoursSince = lastMs && Number.isFinite(lastMs) ? (nowMs - lastMs) / 3600000 : null;
  const windowMult = getCollagenWindowMultiplier(hoursSince);

  const effectiveStimulus = sessionStimulus * windowMult;
  const acuteLoad7d = Math.round((state.acuteLoad7d * 0.72 + sessionStimulus) * 10) / 10;
  const chronicBase = Math.max(120, state.chronicLoad28d);
  const chronicLoad28d = Math.round((chronicBase * 0.85 + sessionStimulus * 0.15) * 10) / 10;
  const acwr = Math.round((acuteLoad7d / Math.max(120, chronicLoad28d)) * 100) / 100;

  let nextScore = state.score;
  if (state.confidence !== 'flagged' && (state.latestMorningPain ?? 0) <= 2) {
    const alpha = getTendonAlpha(ageYears);
    const target = Math.min(1000, Math.max(100, 150 + effectiveStimulus * 1.4));
    const delta = Math.min(12, Math.max(-4, alpha * (target - state.score)));
    nextScore = Math.round(Math.min(1000, Math.max(1, state.score + delta)));
  }

  return {
    ...state,
    score: nextScore,
    acuteLoad7d,
    chronicLoad28d,
    acwr,
    recoveryStatus: 'adapting',
    lastStimulusAt: new Date(nowMs).toISOString(),
    readyAt: new Date(nowMs + cooldownHours * 3600000).toISOString(),
    updatedAt: new Date(nowMs).toISOString(),
  };
}

export interface TendonHistoryPoint {
  date: string;
  label: string;
  timestamp: number;
  score: number;
  acwr: number;
  stimulus: number;
  painScore: number | null;
}

/**
 * Replays sessions & morning checks chronologically to produce a trend series
 * for Durability Score, ACWR, and 24h Pain Checks per tendon anchor.
 */
export function computeTendonHistorySeries(
  sessions: Array<{
    workoutDate: string;
    startedAt: string;
    completedAt: string | null;
    exercises: Array<{ exerciseId: string; sets: LoggedSet[] }>;
  }>,
  morningChecks: Array<{
    tendonId: TendonId;
    painScore: number;
    recordedAt: string;
    side: Side;
  }>,
  exerciseMap: Map<string, Exercise>,
  tendonId: TendonId,
  starterScore: number,
  ageYears: number,
  cutoffMs: number
): TendonHistoryPoint[] {
  let sim: TendonState = {
    tendonId,
    score: starterScore,
    confidence: 'estimated',
    recoveryStatus: 'ready',
    readyAt: null,
    acuteLoad7d: 120,
    chronicLoad28d: 180,
    acwr: 0.67,
    lastStimulusAt: null,
    pendingCheckDueAt: null,
    pendingCheckSessionId: null,
    cleanWeeksStreak: 0,
    baselineTestValue: null,
    latestTestValue: null,
    latestMorningPain: null,
    affectedSide: 'none',
    updatedAt: new Date(0).toISOString(),
  };

  type EventItem =
    | { kind: 'session'; ts: number; date: string; stim: number }
    | { kind: 'check'; ts: number; date: string; pain: number; side: Side };

  const events: EventItem[] = [];
  for (const ses of sessions) {
    if (!ses.completedAt) continue;
    const ts = Date.parse(ses.completedAt ?? ses.startedAt);
    if (!Number.isFinite(ts)) continue;
    let totalStim = 0;
    for (const se of ses.exercises) {
      const ex = exerciseMap.get(se.exerciseId);
      if (!ex) continue;
      const contrib = computeExerciseTendonStimulus(ex, se.sets, null);
      const hit = contrib.find((c) => c.tendonId === tendonId);
      if (hit) totalStim += hit.stimulus;
    }
    if (totalStim > 0) {
      events.push({ kind: 'session', ts, date: ses.workoutDate, stim: totalStim });
    }
  }
  for (const chk of morningChecks) {
    if (chk.tendonId !== tendonId) continue;
    const ts = Date.parse(chk.recordedAt);
    if (!Number.isFinite(ts)) continue;
    events.push({ kind: 'check', ts, date: chk.recordedAt.slice(0, 10), pain: chk.painScore, side: chk.side });
  }

  events.sort((a, b) => a.ts - b.ts);

  const points: TendonHistoryPoint[] = [];
  for (const ev of events) {
    if (ev.kind === 'session') {
      sim = applySessionStimulusUpdate(sim, ev.stim, ageYears, 48, ev.ts);
      if (ev.ts >= cutoffMs) {
        points.push({
          date: ev.date,
          label: ev.date.slice(5),
          timestamp: ev.ts,
          score: sim.score,
          acwr: sim.acwr,
          stimulus: Math.round(ev.stim * 10) / 10,
          painScore: null,
        });
      }
    } else {
      sim = applyMorningCheckUpdate(sim, ev.pain, ev.side, ev.ts);
      if (ev.ts >= cutoffMs) {
        points.push({
          date: ev.date,
          label: ev.date.slice(5),
          timestamp: ev.ts,
          score: sim.score,
          acwr: sim.acwr,
          stimulus: 0,
          painScore: ev.pain,
        });
      }
    }
  }
  return points;
}

export interface DeloadRecommendation {
  recommended: boolean;
  severity: 'none' | 'suggested' | 'urgent';
  reasons: string[];
  consecutiveWeeks: number;
  flaggedAnchors: TendonId[];
}

/**
 * Pure auto-deload detector:
 * Recommends a 1-week deload when:
 * 1) Any tendon anchor hits Red (pain >= 5 or ACWR >= 1.5), OR
 * 2) >= 2 anchors sit in Amber, OR
 * 3) User has trained >= 6 consecutive weeks without a rest week.
 */
export function evaluateDeloadRecommendation(
  sessions: Array<{ completedAt: string | null; startedAt: string }>,
  tendonStates: Record<TendonId, TendonState>,
  nowMs: number
): DeloadRecommendation {
  const redAnchors: TendonId[] = [];
  const amberAnchors: TendonId[] = [];
  for (const st of Object.values(tendonStates)) {
    const warn = evaluateTendonWarning(st);
    if (warn.level === 'red') redAnchors.push(st.tendonId);
    else if (warn.level === 'amber') amberAnchors.push(st.tendonId);
  }

  // Count consecutive active training weeks looking backward from current week
  const weekBuckets = new Set<number>();
  for (const s of sessions) {
    if (!s.completedAt) continue;
    const t = Date.parse(s.completedAt ?? s.startedAt);
    if (!Number.isFinite(t) || t > nowMs) continue;
    weekBuckets.add(Math.floor((nowMs - t) / (7 * 86_400_000)));
  }
  let consecutiveWeeks = 0;
  for (let w = 0; w < 24; w++) {
    if (weekBuckets.has(w)) consecutiveWeeks++;
    else break;
  }

  const reasons: string[] = [];
  if (redAnchors.length > 0) {
    reasons.push(`${redAnchors.length} joint${redAnchors.length > 1 ? 's' : ''} in Red zone (pain >= 5 or ACWR >= 1.5×)`);
  }
  if (amberAnchors.length >= 2) {
    reasons.push(`${amberAnchors.length} joints simultaneously ramping (Amber)`);
  }
  if (consecutiveWeeks >= 6) {
    reasons.push(`${consecutiveWeeks} consecutive training weeks without a deload`);
  }

  if (redAnchors.length > 0) {
    return { recommended: true, severity: 'urgent', reasons, consecutiveWeeks, flaggedAnchors: redAnchors };
  }
  if (amberAnchors.length >= 2 || consecutiveWeeks >= 6) {
    return { recommended: true, severity: 'suggested', reasons, consecutiveWeeks, flaggedAnchors: amberAnchors };
  }
  return { recommended: false, severity: 'none', reasons: [], consecutiveWeeks, flaggedAnchors: [] };
}

