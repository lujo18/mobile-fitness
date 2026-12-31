// Pure ranking blends: Body Area top-3 blend + 6 Tendon Material Tiers (Cord -> Adamant).

import { scoreToMuscleRank } from '@/engines/standards';
import type { RankResult, TendonMaterialTier, TendonRankResult } from '@/types/domain';

export const TENDON_TIERS: Array<{ tier: TendonMaterialTier; min: number; max: number; label: string }> = [
  { tier: 'cord', min: 1, max: 199, label: 'Cord' },
  { tier: 'cable', min: 200, max: 349, label: 'Cable' },
  { tier: 'kevlar', min: 350, max: 499, label: 'Kevlar' },
  { tier: 'carbon', min: 500, max: 699, label: 'Carbon' },
  { tier: 'titanium', min: 700, max: 849, label: 'Titanium' },
  { tier: 'adamant', min: 850, max: 1000, label: 'Adamant' },
];

export function scoreToTendonRank(score1000: number): TendonRankResult {
  const clamped = Math.round(Math.min(1000, Math.max(1, score1000)));
  const band =
    TENDON_TIERS.find((t) => clamped >= t.min && clamped <= t.max) ??
    TENDON_TIERS[TENDON_TIERS.length - 1];
  return { score1000: clamped, tier: band.tier };
}

export interface ExerciseAreaContribution {
  exerciseId: string;
  exerciseName: string;
  score1000: number;
  percentile: number;
  muscleWeight: number;
  isPrimaryOrCompound: boolean;
  daysSinceLastLogged: number;
}

export interface AreaRankBlendResult {
  rank: RankResult;
  topContributors: Array<{ exerciseId: string; exerciseName: string; score1000: number; blendWeight: number }>;
}

/**
 * Top-3 weighted accumulation blend favoring top primary lifts so adding tiny accessories
 * never tanks a Body Area rank.
 * - 1 exercise:  0.85 * r1  (small breadth nudge)
 * - 2 exercises: 0.65 * r1 + 0.35 * r2
 * - 3+ lifts:    0.50 * r1 + 0.30 * r2 + 0.20 * r3
 * Only exercises with muscleWeight >= 0.4 contribute; stale (>90d) lifts decay smoothly.
 */
export function computeAreaRankBlend(entries: ExerciseAreaContribution[]): AreaRankBlendResult {
  const eligible = entries
    .filter((e) => e.muscleWeight >= 0.4 && e.score1000 > 0)
    .map((e) => {
      // Gentle staleness decay after 90 days (floors at 0.70 so returning lifters aren't wiped)
      const stalenessMult =
        e.daysSinceLastLogged <= 90
          ? 1.0
          : Math.max(0.7, 1.0 - ((e.daysSinceLastLogged - 90) / 180) * 0.3);
      return {
        ...e,
        effectiveScore: e.score1000 * stalenessMult,
      };
    })
    .sort((a, b) => {
      // Prefer primary/compound lifts for the top slot if scores are within 60 pts
      if (Math.abs(b.effectiveScore - a.effectiveScore) < 60 && a.isPrimaryOrCompound !== b.isPrimaryOrCompound) {
        return a.isPrimaryOrCompound ? -1 : 1;
      }
      return b.effectiveScore - a.effectiveScore;
    });

  if (eligible.length === 0) {
    return {
      rank: scoreToMuscleRank(0, 0.1),
      topContributors: [],
    };
  }

  let score = 0;
  let pct = 0;
  let weights: number[] = [];

  if (eligible.length === 1) {
    weights = [0.85];
    score = eligible[0].effectiveScore * 0.85;
    pct = eligible[0].percentile * 0.85;
  } else if (eligible.length === 2) {
    weights = [0.65, 0.35];
    score = eligible[0].effectiveScore * 0.65 + eligible[1].effectiveScore * 0.35;
    pct = eligible[0].percentile * 0.65 + eligible[1].percentile * 0.35;
  } else {
    weights = [0.5, 0.3, 0.2];
    score =
      eligible[0].effectiveScore * 0.5 +
      eligible[1].effectiveScore * 0.3 +
      eligible[2].effectiveScore * 0.2;
    pct =
      eligible[0].percentile * 0.5 +
      eligible[1].percentile * 0.3 +
      eligible[2].percentile * 0.2;
  }

  const topContributors = weights.map((w, i) => ({
    exerciseId: eligible[i].exerciseId,
    exerciseName: eligible[i].exerciseName,
    score1000: Math.round(eligible[i].effectiveScore),
    blendWeight: w,
  }));

  return {
    rank: scoreToMuscleRank(score, pct),
    topContributors,
  };
}

/**
 * Overall Structural Longevity Rank: 0.7 * Tendon + 0.3 * Muscle when Muscle outpaces Tendon,
 * rewarding balanced progression between the engine and the chassis.
 */
export function computeStructuralPairScore(muscleScore: number, tendonScore: number): number {
  if (muscleScore <= tendonScore) {
    return Math.round(muscleScore * 0.5 + tendonScore * 0.5);
  }
  return Math.round(tendonScore * 0.7 + muscleScore * 0.3);
}
