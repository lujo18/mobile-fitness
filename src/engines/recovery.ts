// Pure muscle freshness / recovery engine (no React, SQLite, or implicit Date.now()).

import type { MinimalSession } from '@/engines/bodyAnalytics';
import type { BodyAreaId, Exercise } from '@/types/domain';

export type RecoveryStatus = 'fresh' | 'recovering' | 'fatigued' | 'untrained';

export interface MuscleRecoveryState {
  areaId: BodyAreaId;
  lastHitMs: number | null;
  lastHitDate: string | null;
  hoursSinceLastHit: number | null;
  daysSinceLastHit: number | null;
  recoveryTargetHours: number;
  recoveryPct: number; // 0..100
  recentEffectiveSets7d: number;
  lastSessionEffectiveSets: number;
  status: RecoveryStatus;
}

export interface BodyRecoverySummary {
  areas: Record<BodyAreaId, MuscleRecoveryState>;
  daysSinceLastWorkout: number | null;
  freshCount: number;
  recoveringCount: number;
  fatiguedCount: number;
}

const LARGE_MUSCLES = new Set<BodyAreaId>(['chest', 'back', 'quads', 'hamstrings', 'glutes']);
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/**
 * Computes per-muscle recovery freshness from completed working sets (excluding warmups).
 * - Baseline window: 72h for large muscles, 48h for smaller muscles.
 * - Volume scaling: adds up to +24h when the last session delivered >= 6 effective sets.
 */
export function computeMuscleRecovery(
  sessions: MinimalSession[],
  exerciseMap: Map<string, Exercise>,
  areaIds: BodyAreaId[],
  nowMs: number
): BodyRecoverySummary {
  const cutoff7d = nowMs - 7 * DAY_MS;
  const lastHitMsByArea = new Map<BodyAreaId, number>();
  const lastHitDateByArea = new Map<BodyAreaId, string>();
  const lastSetsByArea = new Map<BodyAreaId, number>();
  const sets7dByArea = new Map<BodyAreaId, number>();

  let latestWorkoutMs: number | null = null;

  const sorted = [...sessions]
    .filter((s) => s.completedAt !== null)
    .sort((a, b) => (a.completedAt ?? a.startedAt).localeCompare(b.completedAt ?? b.startedAt));

  for (const ses of sorted) {
    const t = Date.parse(ses.completedAt ?? ses.startedAt);
    if (!Number.isFinite(t) || t > nowMs) continue;

    // Count effective working sets per area within this session
    const sessionAreaSets = new Map<BodyAreaId, number>();
    let hasWorkingSet = false;

    for (const se of ses.exercises) {
      const ex = exerciseMap.get(se.exerciseId);
      if (!ex) continue;
      const doneWorking = se.sets.filter((st) => st.isCompleted && st.setType !== 'warmup');
      if (doneWorking.length === 0) continue;
      hasWorkingSet = true;

      for (const mw of ex.muscleWeights) {
        if (mw.weight <= 0) continue;
        // Weight contribution per working set; unilateral L/R sets naturally count once per completed set
        const prev = sessionAreaSets.get(mw.bodyAreaId) ?? 0;
        sessionAreaSets.set(mw.bodyAreaId, prev + doneWorking.length * mw.weight);
      }
    }

    if (hasWorkingSet && (latestWorkoutMs === null || t > latestWorkoutMs)) {
      latestWorkoutMs = t;
    }

    for (const [areaId, effSets] of sessionAreaSets.entries()) {
      if (effSets < 0.35) continue; // ignore incidental stabilizer noise (< ~1/3 working set)
      lastHitMsByArea.set(areaId, t);
      lastHitDateByArea.set(areaId, ses.workoutDate);
      lastSetsByArea.set(areaId, Math.round(effSets * 10) / 10);
      if (t >= cutoff7d) {
        sets7dByArea.set(areaId, (sets7dByArea.get(areaId) ?? 0) + effSets);
      }
    }
  }

  const areas = {} as Record<BodyAreaId, MuscleRecoveryState>;
  let freshCount = 0;
  let recoveringCount = 0;
  let fatiguedCount = 0;

  for (const areaId of areaIds) {
    const lastMs = lastHitMsByArea.get(areaId) ?? null;
    const baseHours = LARGE_MUSCLES.has(areaId) ? 72 : 48;
    const lastSets = lastSetsByArea.get(areaId) ?? 0;
    const volBonusHours = lastSets >= 8 ? 24 : lastSets >= 6 ? 12 : lastSets >= 4 ? 6 : 0;
    const targetHours = baseHours + volBonusHours;
    const recent7d = Math.round((sets7dByArea.get(areaId) ?? 0) * 10) / 10;

    if (lastMs === null) {
      areas[areaId] = {
        areaId,
        lastHitMs: null,
        lastHitDate: null,
        hoursSinceLastHit: null,
        daysSinceLastHit: null,
        recoveryTargetHours: targetHours,
        recoveryPct: 100,
        recentEffectiveSets7d: recent7d,
        lastSessionEffectiveSets: 0,
        status: 'untrained',
      };
      freshCount++;
      continue;
    }

    const hours = Math.max(0, (nowMs - lastMs) / HOUR_MS);
    const pct = Math.max(0, Math.min(100, Math.round((hours / targetHours) * 100)));
    const status: RecoveryStatus = pct < 35 ? 'fatigued' : pct < 100 ? 'recovering' : 'fresh';
    if (status === 'fresh') freshCount++;
    else if (status === 'recovering') recoveringCount++;
    else fatiguedCount++;

    areas[areaId] = {
      areaId,
      lastHitMs: lastMs,
      lastHitDate: lastHitDateByArea.get(areaId) ?? null,
      hoursSinceLastHit: Math.round(hours * 10) / 10,
      daysSinceLastHit: Math.floor(hours / 24),
      recoveryTargetHours: targetHours,
      recoveryPct: pct,
      recentEffectiveSets7d: recent7d,
      lastSessionEffectiveSets: lastSets,
      status,
    };
  }

  return {
    areas,
    daysSinceLastWorkout: latestWorkoutMs === null ? null : Math.floor((nowMs - latestWorkoutMs) / DAY_MS),
    freshCount,
    recoveringCount,
    fatiguedCount,
  };
}
