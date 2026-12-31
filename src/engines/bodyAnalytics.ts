import { fromGrams } from '@/engines/calc';
import type { BodyAreaId, Exercise, WeightUnit } from '@/types/domain';

export interface SimpleMeasurementRow {
  id: string;
  metric: string;
  value: number;
  recordedAt: string;
}

export interface SimpleBodyweightRow {
  id: string;
  weightG: number;
  recordedAt: string;
}

export interface MinimalSet {
  isCompleted: boolean;
  setType: string;
  setVolumeG: number;
  e1rmG: number | null;
  weightG: number | null;
}

export interface MinimalSession {
  id: string;
  workoutDate: string;
  startedAt: string;
  completedAt: string | null;
  exercises: Array<{
    exerciseId: string;
    sets: MinimalSet[];
  }>;
}

export type BodyAreaDisplayMode = 'progression' | 'volume' | 'frequency';

export interface AreaSeriesPoint {
  date: string;
  label: string;
  progressionPct: number;
  topLoad: number;
  volume: number;
  frequency: number;
}

export interface BodyAreaAnalytics {
  areaId: BodyAreaId;
  sessionCount: number;
  sessionsPerWeek: number;
  totalVolume: number;
  latestTopLoad: number;
  baselineTopLoad: number;
  progressionPct: number;
  series: AreaSeriesPoint[];
}

export interface RelativeSeriesTrack {
  metricId: string;
  label: string;
  latestValue: number;
  latestDeltaPct: number;
  points: Array<{ label: string; pctChange: number; value: number; recordedAt: string }>;
}

/**
 * Computes relative % change from each metric's earliest logged value inside the timeframe
 * so disparate tape sizes (e.g. Waist 82cm vs Bicep 38cm) compare fairly on one area graph.
 */
export function computeRelativeSizeSeries(
  measurements: SimpleMeasurementRow[],
  metrics: Array<{ id: string; label: string }>,
  cutoffMs: number
): RelativeSeriesTrack[] {
  const tracks: RelativeSeriesTrack[] = [];
  for (const m of metrics) {
    const filtered = measurements
      .filter((row) => row.metric === m.id && Date.parse(row.recordedAt) >= cutoffMs && row.value > 0)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    if (filtered.length === 0) continue;
    const base = filtered[0].value;
    const points = filtered.map((row) => ({
      label: row.recordedAt.slice(5, 10),
      value: Math.round(row.value * 10) / 10,
      pctChange: Math.round(((row.value - base) / base) * 1000) / 10,
      recordedAt: row.recordedAt,
    }));
    tracks.push({
      metricId: m.id,
      label: m.label,
      latestValue: points[points.length - 1].value,
      latestDeltaPct: points[points.length - 1].pctChange,
      points,
    });
  }
  return tracks;
}

/**
 * Computes symmetry delta between paired left/right limb series.
 */
export function computeSymmetryGap(
  leftValues: number[],
  rightValues: number[]
): { leftLatest: number; rightLatest: number; diff: number; dominant: 'left' | 'right' | 'balanced' } | null {
  if (leftValues.length === 0 || rightValues.length === 0) return null;
  const leftLatest = Math.round(leftValues[leftValues.length - 1] * 10) / 10;
  const rightLatest = Math.round(rightValues[rightValues.length - 1] * 10) / 10;
  const diff = Math.round(Math.abs(rightLatest - leftLatest) * 10) / 10;
  const dominant = diff < 0.15 ? 'balanced' : rightLatest > leftLatest ? 'right' : 'left';
  return { leftLatest, rightLatest, diff, dominant };
}

/**
 * Computes 3 general body-area training metrics across sessions:
 * 1) Weight progression (% change in top e1RM / weight)
 * 2) Volume lifted (effective weighted tonnage via exercise muscleWeights)
 * 3) Frequency hit (unique sessions hitting the area + avg sessions/week)
 */
export function computeBodyAreaAnalytics(
  sessions: MinimalSession[],
  exerciseMap: Map<string, Exercise>,
  areaIds: BodyAreaId[],
  cutoffMs: number,
  weeksSpan: number,
  unit: WeightUnit
): Record<BodyAreaId, BodyAreaAnalytics> {
  const safeWeeks = Math.max(1, weeksSpan);
  const chronological = [...sessions]
    .filter((s) => {
      const t = Date.parse(s.completedAt ?? s.startedAt);
      return Number.isFinite(t) && t >= cutoffMs;
    })
    .sort((a, b) => (a.completedAt ?? a.startedAt).localeCompare(b.completedAt ?? b.startedAt));

  // Bucket per area per workoutDate
  const out = {} as Record<BodyAreaId, BodyAreaAnalytics>;
  for (const areaId of areaIds) {
    const byDate = new Map<string, { topLoadG: number; volumeG: number; sessions: Set<string> }>();
    let totalVolumeG = 0;
    const hitSessions = new Set<string>();

    for (const ses of chronological) {
      for (const se of ses.exercises) {
        const ex = exerciseMap.get(se.exerciseId);
        if (!ex) continue;
        const mw = ex.muscleWeights.find((w) => w.bodyAreaId === areaId);
        if (!mw || mw.weight <= 0) continue;

        const done = se.sets.filter((st) => st.isCompleted && st.setType !== 'warmup');
        if (done.length === 0) continue;

        let exTopG = 0;
        let exVolG = 0;
        for (const st of done) {
          exVolG += st.setVolumeG * mw.weight;
          const loadCandidate = st.e1rmG ?? st.weightG ?? 0;
          if (loadCandidate > exTopG) exTopG = loadCandidate;
        }

        if (exVolG <= 0 && exTopG <= 0) continue;

        const entry = byDate.get(ses.workoutDate) ?? {
          topLoadG: 0,
          volumeG: 0,
          sessions: new Set<string>(),
        };
        entry.volumeG += exVolG;
        if (exTopG > entry.topLoadG) entry.topLoadG = exTopG;
        entry.sessions.add(ses.id);
        byDate.set(ses.workoutDate, entry);

        totalVolumeG += exVolG;
        hitSessions.add(ses.id);
      }
    }

    const dates = [...byDate.keys()].sort();
    let baselineLoadG = 0;
    let latestLoadG = 0;
    let runningFreq = 0;
    const series: AreaSeriesPoint[] = [];

    for (const d of dates) {
      const b = byDate.get(d)!;
      if (baselineLoadG <= 0 && b.topLoadG > 0) baselineLoadG = b.topLoadG;
      if (b.topLoadG > 0) latestLoadG = b.topLoadG;
      runningFreq += b.sessions.size;
      const pct =
        baselineLoadG > 0 && b.topLoadG > 0
          ? Math.round(((b.topLoadG - baselineLoadG) / baselineLoadG) * 1000) / 10
          : 0;
      series.push({
        date: d,
        label: d.slice(5),
        progressionPct: pct,
        topLoad: Math.round(fromGrams(b.topLoadG, unit, 1)),
        volume: Math.round(fromGrams(b.volumeG, unit, 0)),
        frequency: runningFreq,
      });
    }

    const progressionPct =
      baselineLoadG > 0 && latestLoadG > 0
        ? Math.round(((latestLoadG - baselineLoadG) / baselineLoadG) * 1000) / 10
        : 0;

    out[areaId] = {
      areaId,
      sessionCount: hitSessions.size,
      sessionsPerWeek: Math.round((hitSessions.size / safeWeeks) * 10) / 10,
      totalVolume: Math.round(fromGrams(totalVolumeG, unit, 0)),
      latestTopLoad: Math.round(fromGrams(latestLoadG, unit, 1)),
      baselineTopLoad: Math.round(fromGrams(baselineLoadG, unit, 1)),
      progressionPct,
      series,
    };
  }
  return out;
}
