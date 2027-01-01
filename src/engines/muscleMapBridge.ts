// Pure bridge engine mapping Sinew exercises, sessions, unilateral sets, tendon states,
// and rank snapshots to MuscleMap's 36 anatomical slugs (incl. sub-groups & overlay regions).
// Pure TypeScript — zero React / zero SQLite / explicit timestamps.

import type { BodyAreaId, Exercise, LoggedSet, MuscleSideCacheRow, RankHistoryEntry, TendonId, TendonState } from '@/types/domain';
import type { MuscleSlug } from '@/components/bodygraph/musclemap/types';
import { MUSCLE_TO_BODY_AREA } from '@/components/bodygraph/musclemap/muscles';

export interface MinimalSession {
  id: string;
  startedAt: string;
  completedAt: string | null;
  exercises: Array<{
    exerciseId: string;
    sets: LoggedSet[];
  }>;
}

/** Infers targeted fine MuscleMap sub-groups & overlay/carved regions from an exercise definition. */
export function inferExerciseMuscleSlugs(ex: Exercise): Array<{ slug: MuscleSlug; weight: number }> {
  const name = ex.name.toLowerCase();
  const out = new Map<MuscleSlug, number>();
  const add = (slug: MuscleSlug, w: number) => {
    const prev = out.get(slug) ?? 0;
    if (w > prev) out.set(slug, Math.min(1, w));
  };

  for (const mw of ex.muscleWeights) {
    switch (mw.bodyAreaId) {
      case 'chest':
        add('chest', mw.weight);
        if (name.includes('incline') || name.includes('low-to-high') || name.includes('low to high') || name.includes('clavicular')) {
          add('upper-chest', mw.weight);
        } else if (name.includes('decline') || name.includes('dip') || name.includes('high-to-low') || name.includes('high to low')) {
          add('lower-chest', mw.weight);
        } else {
          add('upper-chest', mw.weight * 0.65);
          add('lower-chest', mw.weight * 0.85);
        }
        break;
      case 'shoulders':
        add('deltoids', mw.weight);
        if (name.includes('rear') || name.includes('reverse') || name.includes('face pull') || name.includes('bent-over lateral') || name.includes('band pull')) {
          add('rear-deltoid', mw.weight);
        } else if (name.includes('overhead') || name.includes('military') || name.includes('front raise') || name.includes('arnold') || name.includes('shoulder press')) {
          add('front-deltoid', mw.weight);
        } else {
          add('front-deltoid', mw.weight * 0.7);
          add('rear-deltoid', mw.weight * 0.45);
        }
        if (name.includes('external rotation') || name.includes('cuban') || name.includes('face pull') || name.includes('ytw') || name.includes('scaption')) {
          add('rotator-cuff', Math.max(0.7, mw.weight));
        }
        break;
      case 'back':
        if (name.includes('deadlift') || name.includes('good morning') || name.includes('back extension') || name.includes('hyperextension') || name.includes('superman')) {
          add('lower-back', mw.weight);
          add('upper-back', mw.weight * 0.45);
        } else if (name.includes('shrug')) {
          add('trapezius', mw.weight);
          add('upper-trapezius', mw.weight);
        } else {
          add('upper-back', mw.weight);
          if (name.includes('row') || name.includes('face pull') || name.includes('reverse fly') || name.includes('pull-apart')) {
            add('rhomboids', mw.weight * 0.85);
            add('trapezius', mw.weight * 0.55);
            add('lower-trapezius', mw.weight * 0.6);
          } else if (name.includes('pulldown') || name.includes('pull-up') || name.includes('chin-up')) {
            add('lower-trapezius', mw.weight * 0.45);
          }
        }
        break;
      case 'biceps':
        add('biceps', mw.weight);
        break;
      case 'triceps':
        add('triceps', mw.weight);
        break;
      case 'forearms':
        add('forearm', mw.weight);
        add('hands', mw.weight * 0.45);
        break;
      case 'core':
        if (name.includes('oblique') || name.includes('russian') || name.includes('woodchop') || name.includes('side plank') || name.includes('suitcase') || name.includes('windshield')) {
          add('obliques', mw.weight);
          add('serratus', mw.weight * 0.55);
        } else if (name.includes('leg raise') || name.includes('knee raise') || name.includes('reverse crunch') || name.includes('l-sit')) {
          add('abs', mw.weight);
          add('lower-abs', mw.weight);
          add('hip-flexors', mw.weight * 0.65);
        } else {
          add('abs', mw.weight);
          add('upper-abs', mw.weight * 0.85);
          add('lower-abs', mw.weight * 0.6);
        }
        break;
      case 'quads':
        add('quadriceps', mw.weight);
        if (name.includes('sissy') || name.includes('extension') || name.includes('vmo') || name.includes('spanish')) {
          add('inner-quad', mw.weight);
          add('outer-quad', mw.weight * 0.75);
        } else {
          add('inner-quad', mw.weight * 0.8);
          add('outer-quad', mw.weight * 0.85);
        }
        if (name.includes('squat') || name.includes('lunge') || name.includes('split squat')) {
          add('knees', mw.weight * 0.4);
        }
        break;
      case 'hamstrings':
        add('hamstring', mw.weight);
        if (name.includes('adduct') || name.includes('sumo') || name.includes('copenhagen')) {
          add('adductors', Math.max(0.75, mw.weight));
        }
        break;
      case 'glutes':
        add('gluteal', mw.weight);
        if (name.includes('abduct') || name.includes('sumo')) {
          add('adductors', mw.weight * 0.35);
        }
        break;
      case 'calves':
        if (name.includes('tibialis') || name.includes('toe raise')) {
          add('tibialis', mw.weight);
        } else {
          add('calves', mw.weight);
        }
        add('ankles', mw.weight * 0.55);
        break;
    }
  }

  // Tendon-specific carved/overlay illumination
  for (const tw of ex.tendonWeights) {
    if (tw.tendonId === 'shoulder_complex' && tw.weight >= 0.45) add('rotator-cuff', Math.max(0.45, tw.weight * 0.75));
    if (tw.tendonId === 'knee_patellar_quad' && tw.weight >= 0.5) add('knees', tw.weight * 0.6);
    if (tw.tendonId === 'ankle_achilles' && tw.weight >= 0.5) add('ankles', tw.weight * 0.65);
    if (tw.tendonId === 'wrist_grip' && tw.weight >= 0.5) add('hands', tw.weight * 0.55);
  }

  return Array.from(out.entries()).map(([slug, weight]) => ({ slug, weight }));
}

/**
 * Computes per-muscle, per-side (`left`, `right`, `both`) 7d/28d volume, fatigue,
 * and recovery cache rows ready to persist to SQLite `muscle_side_cache` and render
 * unilateral asymmetry highlights directly on MuscleMapView.
 */
export function computeMuscleSideCache(
  sessions: MinimalSession[],
  exerciseMap: Map<string, Exercise>,
  areaScores: Partial<Record<BodyAreaId, number>>,
  tendonStates: Partial<Record<TendonId, TendonState>>,
  nowMs: number
): MuscleSideCacheRow[] {
  const cutoff7 = nowMs - 7 * 86400000;
  const cutoff28 = nowMs - 28 * 86400000;
  const acc = new Map<
    string,
    { slug: MuscleSlug; side: 'left' | 'right' | 'both'; vol7: number; vol28: number; lastHitMs: number; weightedSetsRecent: number }
  >();

  const bump = (slug: MuscleSlug, side: 'left' | 'right' | 'both', vol: number, sesMs: number, effSets: number) => {
    const key = `${slug}::${side}`;
    let row = acc.get(key);
    if (!row) {
      row = { slug, side, vol7: 0, vol28: 0, lastHitMs: 0, weightedSetsRecent: 0 };
      acc.set(key, row);
    }
    if (sesMs >= cutoff28) row.vol28 += vol;
    if (sesMs >= cutoff7) {
      row.vol7 += vol;
      row.weightedSetsRecent += effSets;
    }
    if (sesMs > row.lastHitMs) row.lastHitMs = sesMs;
  };

  for (const ses of sessions) {
    const sesMs = Date.parse(ses.completedAt ?? ses.startedAt);
    if (!Number.isFinite(sesMs) || sesMs > nowMs + 86400000) continue;
    for (const se of ses.exercises) {
      const ex = exerciseMap.get(se.exerciseId);
      if (!ex) continue;
      const targets = inferExerciseMuscleSlugs(ex);
      for (const st of se.sets) {
        if (!st.isCompleted || st.setType === 'warmup') continue;
        const baseVol = Math.max(0, st.setVolumeG || 0);
        for (const t of targets) {
          const effVol = baseVol * t.weight;
          if (st.side === 'left' || st.side === 'right') {
            bump(t.slug, st.side, effVol, sesMs, t.weight);
          } else {
            // Bilateral set splits load evenly across L/R and also tracks 'both'
            bump(t.slug, 'left', effVol * 0.5, sesMs, t.weight * 0.5);
            bump(t.slug, 'right', effVol * 0.5, sesMs, t.weight * 0.5);
            bump(t.slug, 'both', effVol, sesMs, t.weight);
          }
        }
      }
    }
  }

  const nowIso = new Date(nowMs).toISOString();
  const rows: MuscleSideCacheRow[] = [];

  for (const item of acc.values()) {
    const hoursAgo = item.lastHitMs > 0 ? Math.max(0, (nowMs - item.lastHitMs) / 3600000) : 999;
    const targetHours = 48 + Math.min(24, item.weightedSetsRecent * 2);
    const recoveryPct = item.lastHitMs === 0 ? 100 : Math.min(100, Math.round((hoursAgo / targetHours) * 100));
    const fatigueIntensity = Number(Math.max(0, Math.min(1, 1 - recoveryPct / 100)).toFixed(3));
    const bodyAreaId = MUSCLE_TO_BODY_AREA[item.slug] ?? null;

    rows.push({
      muscleSlug: item.slug,
      side: item.side,
      bodyAreaId,
      recoveryPct,
      fatigueIntensity,
      volume7dG: Math.round(item.vol7),
      volume28dG: Math.round(item.vol28),
      score1000: bodyAreaId ? Math.round(areaScores[bodyAreaId] ?? 0) : 0,
      lastHitAt: item.lastHitMs > 0 ? new Date(item.lastHitMs).toISOString() : null,
      updatedAt: nowIso,
    });
  }

  // Flag unilateral tendon soreness directly onto structural/neighboring slugs if affectedSide is L or R
  const shoulderAffected = tendonStates.shoulder_complex?.affectedSide;
  if (shoulderAffected === 'left' || shoulderAffected === 'right') {
    const exists = rows.find((r) => r.muscleSlug === 'rotator-cuff' && r.side === shoulderAffected);
    if (!exists) {
      rows.push({
        muscleSlug: 'rotator-cuff',
        side: shoulderAffected,
        bodyAreaId: 'shoulders',
        recoveryPct: 35,
        fatigueIntensity: 0.65,
        volume7dG: 0,
        volume28dG: 0,
        score1000: Math.round(areaScores.shoulders ?? 0),
        lastHitAt: tendonStates.shoulder_complex?.lastStimulusAt ?? nowIso,
        updatedAt: nowIso,
      });
    }
  }

  return rows;
}

/** Builds normalized intensity (0..1) per MuscleMap slug strictly for a single workout session. */
export function buildSessionMuscleIntensityMap(
  session: MinimalSession,
  exerciseMap: Map<string, Exercise>
): Partial<Record<MuscleSlug, number>> {
  const raw = new Map<MuscleSlug, number>();
  for (const se of session.exercises) {
    const ex = exerciseMap.get(se.exerciseId);
    if (!ex) continue;
    const workingCount = se.sets.filter((s) => s.isCompleted && s.setType !== 'warmup').length;
    if (workingCount <= 0) continue;
    const targets = inferExerciseMuscleSlugs(ex);
    for (const t of targets) {
      raw.set(t.slug, (raw.get(t.slug) ?? 0) + workingCount * t.weight);
    }
  }
  let maxVal = 0;
  for (const v of raw.values()) {
    if (v > maxVal) maxVal = v;
  }
  const out: Partial<Record<MuscleSlug, number>> = {};
  if (maxVal <= 0) return out;
  for (const [slug, val] of raw.entries()) {
    out[slug] = Number(Math.min(1, Math.max(0.2, val / maxVal)).toFixed(3));
  }
  return out;
}

/** Computes new RankHistoryEntry items whenever an exercise, body area, or tendon crosses a tier/sub-tier. */
export function detectRankPromotions(params: {
  previous: Array<{ entityType: 'exercise' | 'body_area' | 'tendon'; entityId: string; score1000: number; tier: string; subTier: 1 | 2 | 3 }>;
  current: Array<{ entityType: 'exercise' | 'body_area' | 'tendon'; entityId: string; entityName: string; score1000: number; tier: string; subTier: 1 | 2 | 3 }>;
  triggerSessionId: string | null;
  nowIso: string;
}): RankHistoryEntry[] {
  const prevMap = new Map(params.previous.map((p) => [`${p.entityType}::${p.entityId}`, p]));
  const promotions: RankHistoryEntry[] = [];

  for (const cur of params.current) {
    if (cur.score1000 <= 0) continue;
    const prev = prevMap.get(`${cur.entityType}::${cur.entityId}`);
    const isHigherTier = !prev || cur.tier !== prev.tier || cur.subTier > prev.subTier;
    if (!isHigherTier) continue;
    if (prev && cur.score1000 <= prev.score1000) continue;

    promotions.push({
      id: `rh_${cur.entityType}_${cur.entityId}_${cur.tier}_${cur.subTier}_${Date.parse(params.nowIso) || 0}`,
      entityType: cur.entityType,
      entityId: cur.entityId,
      entityName: cur.entityName,
      prevScore1000: prev?.score1000 ?? null,
      newScore1000: Math.round(cur.score1000),
      prevTier: prev?.tier ?? null,
      newTier: cur.tier,
      subTier: cur.subTier,
      triggerSessionId: params.triggerSessionId,
      recordedAt: params.nowIso,
    } as RankHistoryEntry);
  }

  return promotions;
}

/** Detects L/R volume asymmetry (>15% delta) for callout chips & share posters. */
export function findTopSideAsymmetry(cache: MuscleSideCacheRow[]): {
  muscleSlug: MuscleSlug;
  dominant: 'left' | 'right';
  deltaPct: number;
} | null {
  const bySlug = new Map<string, { left: number; right: number }>();
  for (const row of cache) {
    if (row.side !== 'left' && row.side !== 'right') continue;
    const entry = bySlug.get(row.muscleSlug) ?? { left: 0, right: 0 };
    entry[row.side] += row.volume28dG;
    bySlug.set(row.muscleSlug, entry);
  }
  let best: { muscleSlug: MuscleSlug; dominant: 'left' | 'right'; deltaPct: number } | null = null;
  for (const [slug, vols] of bySlug.entries()) {
    const hi = Math.max(vols.left, vols.right);
    const lo = Math.min(vols.left, vols.right);
    if (hi < 50000) continue; // ignore negligible noise (<50 kg 28d vol)
    const pct = Math.round(((hi - lo) / hi) * 100);
    if (pct >= 15 && (!best || pct > best.deltaPct)) {
      best = {
        muscleSlug: slug as MuscleSlug,
        dominant: vols.left >= vols.right ? 'left' : 'right',
        deltaPct: pct,
      };
    }
  }
  return best;
}

const UNILATERAL_CATCHUP_MAP: Partial<Record<MuscleSlug, string>> = {
  chest: 'Single-Arm Cable Fly',
  'upper-chest': 'Single-Arm Incline DB Press',
  biceps: 'Single-Arm Incline DB Curl',
  triceps: 'Single-Arm Overhead Cable Extension',
  deltoids: 'Single-Arm Lateral Raise',
  'upper-back': 'Single-Arm Dumbbell Row',
  quadriceps: 'Bulgarian Split Squat',
  hamstring: 'Single-Leg Romanian Deadlift',
  gluteal: 'Single-Leg Hip Thrust',
  calves: 'Single-Leg Standing Calf Raise',
  forearm: 'Single-Arm Wrist Curl',
};

export interface SideAsymmetryItem {
  muscleSlug: MuscleSlug;
  dominant: 'left' | 'right';
  leftVolume28dG: number;
  rightVolume28dG: number;
  deltaPct: number;
  suggestedExercise: string;
}

/** Returns all meaningful L/R volume asymmetries sorted by delta descending. */
export function computeSideAsymmetryList(
  cache: MuscleSideCacheRow[],
  minDeltaPct = 10,
  minVolumeG = 25000
): SideAsymmetryItem[] {
  const bySlug = new Map<string, { left: number; right: number }>();
  for (const row of cache) {
    if (row.side !== 'left' && row.side !== 'right') continue;
    const entry = bySlug.get(row.muscleSlug) ?? { left: 0, right: 0 };
    entry[row.side] += row.volume28dG;
    bySlug.set(row.muscleSlug, entry);
  }
  const items: SideAsymmetryItem[] = [];
  for (const [slug, vols] of bySlug.entries()) {
    const hi = Math.max(vols.left, vols.right);
    const lo = Math.min(vols.left, vols.right);
    if (hi < minVolumeG) continue;
    const pct = Math.round(((hi - lo) / hi) * 100);
    if (pct >= minDeltaPct) {
      const ms = slug as MuscleSlug;
      items.push({
        muscleSlug: ms,
        dominant: vols.left >= vols.right ? 'left' : 'right',
        leftVolume28dG: Math.round(vols.left),
        rightVolume28dG: Math.round(vols.right),
        deltaPct: pct,
        suggestedExercise: UNILATERAL_CATCHUP_MAP[ms] ?? 'Unilateral Controlled Rep Set',
      });
    }
  }
  return items.sort((a, b) => b.deltaPct - a.deltaPct);
}

