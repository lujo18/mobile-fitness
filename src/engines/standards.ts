// Pure parametric strength standards engine (offline age + bodyweight + sex).
// Anchored to published open percentile breakpoints (5th/20th/50th/80th/95th) + allometric BW + McCulloch-style age scaling.

import type {
  MuscleRankTier,
  RankCurveSex,
  RankResult,
  StrengthCurveParams,
  StrengthStandardCurve,
} from '@/types/domain';

export const MUSCLE_TIERS: Array<{ tier: MuscleRankTier; min: number; max: number; label: string }> = [
  { tier: 'wood', min: 0, max: 119, label: 'Wood' },
  { tier: 'bronze', min: 120, max: 239, label: 'Bronze' },
  { tier: 'silver', min: 240, max: 359, label: 'Silver' },
  { tier: 'gold', min: 360, max: 479, label: 'Gold' },
  { tier: 'platinum', min: 480, max: 599, label: 'Platinum' },
  { tier: 'diamond', min: 600, max: 719, label: 'Diamond' },
  { tier: 'champion', min: 720, max: 839, label: 'Champion' },
  { tier: 'titan', min: 840, max: 919, label: 'Titan' },
  { tier: 'olympian', min: 920, max: 1000, label: 'Olympian' },
];

/**
 * Continuous McCulloch-style age performance factor (relative to prime 23-39 = 1.0).
 * Lifters <23 or 40+ get fair age-normalized comparisons (e.g. ~0.92 at 45, ~0.83 at 55, ~0.72 at 65).
 */
export function getAgeStrengthFactor(ageYears: number): number {
  const age = Math.min(95, Math.max(13, ageYears));
  if (age >= 23 && age <= 39) return 1.0;
  if (age < 23) {
    // Smooth ramp from 0.80 at age 13 to 1.00 at age 23
    return 0.8 + ((age - 13) / 10) * 0.2;
  }
  if (age <= 50) return 1.0 - ((age - 39) / 11) * 0.11; // 1.00 -> 0.89
  if (age <= 65) return 0.89 - ((age - 50) / 15) * 0.17; // 0.89 -> 0.72
  return Math.max(0.48, 0.72 - ((age - 65) / 25) * 0.24);
}

/**
 * Resolves a sex curve, cleanly handling 'midpoint' by averaging male & female breakpoints.
 */
export function resolveCurveParams(
  rankCurveSex: RankCurveSex,
  maleCurve: StrengthStandardCurve | undefined,
  femaleCurve: StrengthStandardCurve | undefined
): StrengthCurveParams | null {
  if (rankCurveSex === 'male') return maleCurve?.curveParams ?? null;
  if (rankCurveSex === 'female') return femaleCurve?.curveParams ?? null;

  // 'midpoint' interpolation for sex='other'
  if (maleCurve && femaleCurve) {
    const m = maleCurve.curveParams;
    const f = femaleCurve.curveParams;
    return {
      bwRatios: [
        (m.bwRatios[0] + f.bwRatios[0]) / 2,
        (m.bwRatios[1] + f.bwRatios[1]) / 2,
        (m.bwRatios[2] + f.bwRatios[2]) / 2,
        (m.bwRatios[3] + f.bwRatios[3]) / 2,
        (m.bwRatios[4] + f.bwRatios[4]) / 2,
      ],
      refBwKg: (m.refBwKg + f.refBwKg) / 2,
      allometricSlope: (m.allometricSlope + f.allometricSlope) / 2,
    };
  }
  return maleCurve?.curveParams ?? femaleCurve?.curveParams ?? null;
}

/**
 * Maps a 1-1000 score onto Liftoff-parity 9-tier ladder (sub-tiers I, II, III).
 */
export function scoreToMuscleRank(score1000: number, percentile: number): RankResult {
  const clamped = Math.round(Math.min(1000, Math.max(0, score1000)));
  const band =
    MUSCLE_TIERS.find((t) => clamped >= t.min && clamped <= t.max) ?? MUSCLE_TIERS[MUSCLE_TIERS.length - 1];
  const width = band.max - band.min + 1;
  const rel = Math.min(0.999, Math.max(0, (clamped - band.min) / width));
  const subTier = (Math.floor(rel * 3) + 1) as 1 | 2 | 3;

  return {
    score1000: clamped,
    percentile: Math.round(Math.min(99.9, Math.max(0.1, percentile)) * 10) / 10,
    tier: band.tier,
    subTier,
  };
}

// Piecewise anchor knots mapping Strength Level percentiles [p05, p20, p50, p80, p95]
const PERCENTILE_KNOTS = [5, 20, 50, 80, 95] as const;
const SCORE_KNOTS = [160, 320, 520, 740, 900] as const;

/**
 * Evaluates a lift's e1RM (or hold seconds / reps) against its age/BW/sex parametric curve.
 * Enforces strict monotonicity: higher value at same BW/age/sex can NEVER score lower.
 */
export function evaluateStrengthRank(
  measuredValue: number,
  bodyweightKg: number,
  ageYears: number,
  params: StrengthCurveParams,
  isBodyweightScaled = true
): RankResult {
  if (measuredValue <= 0) {
    return scoreToMuscleRank(0, 0.1);
  }

  const safeBw = Math.max(35, Math.min(200, bodyweightKg));
  const ageFactor = getAgeStrengthFactor(ageYears);
  const allometricMult = isBodyweightScaled
    ? Math.pow(safeBw / params.refBwKg, -params.allometricSlope)
    : 1.0;

  // Threshold values (in same unit as measuredValue) for [p05, p20, p50, p80, p95]
  const thresholds = params.bwRatios.map((ratio) => {
    const base = isBodyweightScaled ? ratio * safeBw * allometricMult : ratio;
    return base * ageFactor;
  });

  // Below p05
  if (measuredValue <= thresholds[0]) {
    const frac = thresholds[0] > 0 ? measuredValue / thresholds[0] : 0;
    return scoreToMuscleRank(frac * SCORE_KNOTS[0], Math.max(0.5, frac * PERCENTILE_KNOTS[0]));
  }

  // Piecewise linear across [p05..p95]
  for (let i = 0; i < thresholds.length - 1; i++) {
    const lo = thresholds[i];
    const hi = thresholds[i + 1];
    if (measuredValue <= hi) {
      const t = hi > lo ? (measuredValue - lo) / (hi - lo) : 1;
      const score = SCORE_KNOTS[i] + t * (SCORE_KNOTS[i + 1] - SCORE_KNOTS[i]);
      const pct = PERCENTILE_KNOTS[i] + t * (PERCENTILE_KNOTS[i + 1] - PERCENTILE_KNOTS[i]);
      return scoreToMuscleRank(score, pct);
    }
  }

  // Above p95 -> smooth asymptotic climb toward 1000 / 99.9th percentile
  const overRatio = (measuredValue - thresholds[4]) / Math.max(1e-6, thresholds[4]);
  const bonusScore = 100 * (1 - Math.exp(-overRatio * 2.5));
  const bonusPct = 4.9 * (1 - Math.exp(-overRatio * 2.5));
  return scoreToMuscleRank(SCORE_KNOTS[4] + bonusScore, PERCENTILE_KNOTS[4] + bonusPct);
}
