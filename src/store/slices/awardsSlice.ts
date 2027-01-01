// Pure store slice: computes earned/locked Awards Cabinet status for all 15 metallic crests
// plus 5 longevity streak badges without React or SQLite coupling.

import type {
  BodyAreaId,
  MuscleRankTier,
  RankHistoryEntry,
  TendonId,
  TendonMaterialTier,
  TendonState,
} from '@/types/domain';
import { TENDON_TIERS } from '@/engines/ranking';
import { MUSCLE_TIERS } from '@/engines/standards';

export interface AwardBadgeStatus<T extends string = string> {
  tier: T;
  label: string;
  minScore: number;
  maxScore: number;
  earned: boolean;
  unlockedAt: string | null;
  progressPct: number; // 0..1 towards unlocking or completing this tier
  bestEntityName: string | null;
}

export interface BonusStreakBadge {
  id: string;
  title: string;
  subtitle: string;
  earned: boolean;
  progressText: string;
  progress: number; // 0..1
  accentColor: string;
}

export interface AwardsCabinetData {
  muscleAwards: AwardBadgeStatus<MuscleRankTier>[];
  tendonAwards: AwardBadgeStatus<TendonMaterialTier>[];
  bonusBadges: BonusStreakBadge[];
  earnedCount: number;
  totalCount: number;
}

export function buildAwardsCabinet(params: {
  areaRanks: Record<BodyAreaId, { label: string; rank: { score1000: number; tier: MuscleRankTier } }>;
  tendonStates: Record<TendonId, TendonState>;
  rankHistory: RankHistoryEntry[];
  totalSessions: number;
  totalPrCount: number;
  maxAsymmetryPct: number | null;
}): AwardsCabinetData {
  const { areaRanks, tendonStates, rankHistory, totalSessions, totalPrCount, maxAsymmetryPct } = params;

  const areas = Object.values(areaRanks);
  const topArea = [...areas].sort((a, b) => b.rank.score1000 - a.rank.score1000)[0] ?? null;
  const maxMuscleScore = topArea?.rank.score1000 ?? 0;

  const muscleAwards: AwardBadgeStatus<MuscleRankTier>[] = MUSCLE_TIERS.map((t) => {
    const historyMatch = rankHistory.find((r) => r.entityType !== 'tendon' && r.newTier === t.tier);
    const earned = maxMuscleScore >= t.min || Boolean(historyMatch);
    const progressPct =
      maxMuscleScore >= t.max ? 1 : maxMuscleScore <= 0 ? 0 : Math.max(0, Math.min(1, maxMuscleScore / t.min));
    return {
      tier: t.tier,
      label: t.label,
      minScore: t.min,
      maxScore: t.max,
      earned,
      unlockedAt: historyMatch?.recordedAt ?? null,
      progressPct: earned ? 1 : progressPct,
      bestEntityName: earned ? (historyMatch?.entityName ?? topArea?.label ?? null) : null,
    };
  });

  const tendons = Object.values(tendonStates);
  const maxTendonScore = tendons.reduce((m, t) => Math.max(m, t.score), 0);
  const tendonAwards: AwardBadgeStatus<TendonMaterialTier>[] = TENDON_TIERS.map((t) => {
    const historyMatch = rankHistory.find((r) => r.entityType === 'tendon' && r.newTier === t.tier);
    const earned = maxTendonScore >= t.min || Boolean(historyMatch);
    const progressPct =
      maxTendonScore >= t.max ? 1 : maxTendonScore <= 0 ? 0 : Math.max(0, Math.min(1, maxTendonScore / t.min));
    return {
      tier: t.tier,
      label: t.label,
      minScore: t.min,
      maxScore: t.max,
      earned,
      unlockedAt: historyMatch?.recordedAt ?? null,
      progressPct: earned ? 1 : progressPct,
      bestEntityName: earned ? (historyMatch?.entityName ?? 'Chassis Peak') : null,
    };
  });

  const maxCleanWeeks = tendons.reduce((m, t) => Math.max(m, t.cleanWeeksStreak), 0);
  const verifiedCount = tendons.filter((t) => t.confidence === 'verified' || t.confidence === 'calibrated').length;
  const isBalanced = maxAsymmetryPct === null || maxAsymmetryPct <= 10;

  const bonusBadges: BonusStreakBadge[] = [
    {
      id: 'first_pr',
      title: 'First PR Logged',
      subtitle: 'Break an all-time e1RM or volume record',
      earned: totalPrCount >= 1,
      progressText: `${Math.min(1, totalPrCount)}/1`,
      progress: Math.min(1, totalPrCount),
      accentColor: '#F7D154',
    },
    {
      id: 'clean_tendons_7d',
      title: 'Green Chassis Streak',
      subtitle: 'Hold 1+ pain-free clean week across anchors',
      earned: maxCleanWeeks >= 1,
      progressText: `${Math.min(1, maxCleanWeeks)}/1 wk`,
      progress: Math.min(1, maxCleanWeeks),
      accentColor: '#5EEAD4',
    },
    {
      id: 'first_calibrated',
      title: 'Verified Chassis',
      subtitle: 'Complete 1 tendon benchmark calibration test',
      earned: verifiedCount >= 1,
      progressText: `${Math.min(1, verifiedCount)}/1`,
      progress: Math.min(1, verifiedCount),
      accentColor: '#68A4FF',
    },
    {
      id: 'balanced_lr',
      title: 'Symmetric Engine',
      subtitle: 'Keep 28d L/R volume delta within 10%',
      earned: totalSessions >= 1 && isBalanced,
      progressText: maxAsymmetryPct === null ? 'Log sets' : `${maxAsymmetryPct}% delta`,
      progress: totalSessions >= 1 && isBalanced ? 1 : 0.4,
      accentColor: '#C084FC',
    },
    {
      id: 'consistency_12',
      title: '12-Session Iron Habit',
      subtitle: 'Log 12 completed workouts in Sinew',
      earned: totalSessions >= 12,
      progressText: `${Math.min(12, totalSessions)}/12`,
      progress: Math.min(1, totalSessions / 12),
      accentColor: '#E3FF1F',
    },
  ];

  const earnedCount =
    muscleAwards.filter((a) => a.earned).length +
    tendonAwards.filter((a) => a.earned).length +
    bonusBadges.filter((b) => b.earned).length;
  const totalCount = muscleAwards.length + tendonAwards.length + bonusBadges.length;

  return { muscleAwards, tendonAwards, bonusBadges, earnedCount, totalCount };
}
