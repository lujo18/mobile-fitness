// Pure store slice: computes 7-day Apple-Fitness-style Activity Ring strip data
// and Sunday Brief / Weekly Recap summary stats.

import type { TendonId, TendonState } from '@/types/domain';

export interface DailyRingPoint {
  dateStr: string;
  weekdayLabel: string;
  isToday: boolean;
  trained: boolean;
  workingSets: number;
  volumeG: number;
  strengthProgress: number; // 0..1
  tendonProgress: number; // 0..1
  recoveryProgress: number; // 0..1
}

export interface WeeklyRecapSummary {
  weekLabel: string;
  daysTrained: number;
  totalSessions: number;
  totalWorkingSets: number;
  totalVolumeG: number;
  totalPrs: number;
  avgTendonScore: number;
  flaggedCount: number;
  dailyRings: DailyRingPoint[];
}

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function toYmd(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function computeWeeklyRecap(params: {
  sessions: Array<{
    workoutDate: string;
    totalWorkingSets: number;
    totalVolumeG: number;
    exercises: Array<{ sets: Array<{ isPrE1rm: boolean; isPrVolume: boolean }> }>;
  }>;
  tendonStates: Record<TendonId, TendonState>;
  nowMs: number;
  weekStartDay?: number; // 0=Sun, 1=Mon
}): WeeklyRecapSummary {
  const { sessions, tendonStates, nowMs, weekStartDay = 1 } = params;
  const nowDate = new Date(nowMs);
  const dow = nowDate.getDay();
  const daysSinceStart = (dow - weekStartDay + 7) % 7;
  const startMs = nowMs - daysSinceStart * 86_400_000;
  const todayStr = toYmd(nowMs);

  const byDate = new Map<string, { sessions: number; sets: number; vol: number; prs: number }>();
  for (const s of sessions) {
    const prev = byDate.get(s.workoutDate) ?? { sessions: 0, sets: 0, vol: 0, prs: 0 };
    const prs = s.exercises.reduce(
      (sum, se) => sum + se.sets.filter((st) => st.isPrE1rm || st.isPrVolume).length,
      0
    );
    byDate.set(s.workoutDate, {
      sessions: prev.sessions + 1,
      sets: prev.sets + s.totalWorkingSets,
      vol: prev.vol + s.totalVolumeG,
      prs: prev.prs + prs,
    });
  }

  const tendons = Object.values(tendonStates);
  const avgTendonScore =
    tendons.length > 0 ? Math.round(tendons.reduce((a, t) => a + t.score, 0) / tendons.length) : 300;
  const flaggedCount = tendons.filter((t) => t.acwr >= 1.3 || (t.latestMorningPain ?? 0) >= 3).length;
  const safeTendonPct = Math.max(0.15, Math.min(1, (tendons.length - flaggedCount) / Math.max(1, tendons.length)));

  const dailyRings: DailyRingPoint[] = [];
  let daysTrained = 0;
  let totalSessions = 0;
  let totalWorkingSets = 0;
  let totalVolumeG = 0;
  let totalPrs = 0;

  for (let i = 0; i < 7; i++) {
    const dMs = startMs + i * 86_400_000;
    const dStr = toYmd(dMs);
    const dObj = new Date(dMs);
    const stat = byDate.get(dStr);
    const trained = Boolean(stat && stat.sessions > 0);
    if (trained && stat) {
      daysTrained += 1;
      totalSessions += stat.sessions;
      totalWorkingSets += stat.sets;
      totalVolumeG += stat.vol;
      totalPrs += stat.prs;
    }
    dailyRings.push({
      dateStr: dStr,
      weekdayLabel: WEEKDAY_INITIALS[dObj.getDay()],
      isToday: dStr === todayStr,
      trained,
      workingSets: stat?.sets ?? 0,
      volumeG: stat?.vol ?? 0,
      strengthProgress: trained ? Math.min(1, Math.max(0.35, (stat?.sets ?? 0) / 14)) : 0.04,
      tendonProgress: dMs <= nowMs + 1000 ? safeTendonPct : 0.04,
      recoveryProgress: dMs <= nowMs + 1000 ? (trained ? 0.55 : 0.95) : 0.04,
    });
  }

  const endStr = toYmd(startMs + 6 * 86_400_000);
  return {
    weekLabel: `${toYmd(startMs).slice(5)} – ${endStr.slice(5)}`,
    daysTrained,
    totalSessions,
    totalWorkingSets,
    totalVolumeG,
    totalPrs,
    avgTendonScore,
    flaggedCount,
    dailyRings,
  };
}
