// Pure calculation utilities — ZERO React, SQLite, or implicit clock dependencies.

import type { EquipmentProfile, Exercise, LoadMode, SetType, Side, WeightUnit } from '@/types/domain';

export const GRAMS_PER_LB = 453.59237;
export const GRAMS_PER_KG = 1000;

export function toGrams(value: number, unit: WeightUnit): number {
  return Math.round(value * (unit === 'lb' ? GRAMS_PER_LB : GRAMS_PER_KG));
}

export function fromGrams(grams: number, unit: WeightUnit, precision = 1): number {
  const raw = grams / (unit === 'lb' ? GRAMS_PER_LB : GRAMS_PER_KG);
  const factor = 10 ** precision;
  return Math.round(raw * factor) / factor;
}

export function formatWeight(grams: number, unit: WeightUnit): string {
  const val = fromGrams(grams, unit, 1);
  const formatted = Number.isInteger(val) ? String(val) : val.toFixed(1).replace(/\.0$/, '');
  return `${formatted} ${unit}`;
}

/**
 * Computes set volume in canonical grams.
 * Rule: when side === 'both' and volumeMultiplier === 2 (e.g., Dumbbell Curl logged per hand),
 * reps are NOT doubled in UI, but volume IS doubled to reflect both limbs.
 * When user splits Left and Right into separate rows (side !== 'both'), multiplier is forced to 1.
 */
export function computeSetVolumeGrams(
  weightG: number,
  reps: number,
  volumeMultiplier: 1 | 2,
  side: Side
): number {
  if (weightG <= 0 || reps <= 0) return 0;
  const effectiveMult = side === 'both' ? volumeMultiplier : 1;
  return Math.round(weightG * reps * effectiveMult);
}

/**
 * Computes effective moved load (incorporating bodyweight for BW+ / BW-assisted movements).
 */
export function computeEffectiveLoadGrams(
  loadMode: LoadMode,
  bwCoefficient: number,
  loggedWeightG: number,
  bodyweightG: number
): number {
  switch (loadMode) {
    case 'bodyweight_plus':
      return Math.max(0, Math.round(bodyweightG * bwCoefficient + loggedWeightG));
    case 'bodyweight_assisted':
      return Math.max(0, Math.round(bodyweightG * bwCoefficient - loggedWeightG));
    default:
      return Math.max(0, Math.round(loggedWeightG));
  }
}

/**
 * Epley e1RM with RIR adjustment and 30-rep ceiling (matches Liftoff parity).
 * Returns null for warmups, dropsets, myoreps, isometrics, or invalid inputs.
 */
export function computeE1rmGrams(
  effectiveLoadG: number,
  reps: number,
  rir: number | null,
  setType: SetType
): number | null {
  if (!['working', 'amrap', 'failure'].includes(setType)) return null;
  if (effectiveLoadG <= 0 || reps <= 0) return null;

  // Explicit 'failure' always means RIR 0. Null RIR uses conservative 0 adjustment for rank consistency.
  const adjRir = setType === 'failure' ? 0 : rir !== null ? Math.min(5, Math.max(0, rir)) : 0;
  const effectiveReps = Math.min(30, reps + adjRir);
  if (effectiveReps === 1) return Math.round(effectiveLoadG);
  return Math.round(effectiveLoadG * (1 + effectiveReps / 30));
}

/**
 * Computes load increment step for a given current weight & equipment profile.
 */
export function resolveIncrementGrams(
  currentWeightG: number,
  exercise: Pick<Exercise, 'equipment' | 'defaultIncrementG'>,
  profile?: EquipmentProfile | null
): number {
  if (profile) {
    if (exercise.equipment === 'dumbbell') {
      const unit = profile.dbIncrements.unit;
      const currentVal = fromGrams(currentWeightG, unit, 1);
      for (const tier of profile.dbIncrements.steps) {
        if (currentVal < tier.upTo) {
          return toGrams(tier.step, unit);
        }
      }
      const last = profile.dbIncrements.steps[profile.dbIncrements.steps.length - 1];
      if (last) return toGrams(last.step, unit);
    }
    if (exercise.equipment === 'cable' || exercise.equipment === 'machine') {
      return profile.cableIncrementG;
    }
  }
  return exercise.defaultIncrementG;
}

/**
 * Rounds an exact algorithmic weight (e.g. 164.5 lb) to the nearest physically loadable weight.
 */
export function roundToLoadableGrams(
  exactWeightG: number,
  unit: WeightUnit,
  stepGrams: number,
  barWeightG?: number
): number {
  if (exactWeightG <= 0) return 0;
  if (barWeightG && exactWeightG < barWeightG) return Math.round(barWeightG);
  const safeStep = stepGrams > 0 ? stepGrams : toGrams(unit === 'lb' ? 5 : 2.5, unit);
  const rounded = Math.round(exactWeightG / safeStep) * safeStep;
  return Math.max(0, Math.round(rounded));
}

export interface PlateBreakdown {
  unit: WeightUnit;
  barWeight: number;
  targetWeight: number;
  achievableWeight: number;
  perSide: Array<{ plate: number; count: number }>;
  remainder: number;
}

/**
 * Visual barbell plate calculator returning plates per side (greedy largest-first).
 */
export function calculatePlatesPerSide(
  targetWeightG: number,
  unit: WeightUnit,
  barWeightG: number,
  availablePlates: number[]
): PlateBreakdown {
  const barWeight = fromGrams(barWeightG, unit, 1);
  const targetWeight = fromGrams(targetWeightG, unit, 1);
  const sorted = [...availablePlates].filter((p) => p > 0).sort((a, b) => b - a);

  if (targetWeight <= barWeight || sorted.length === 0) {
    return {
      unit,
      barWeight,
      targetWeight,
      achievableWeight: barWeight,
      perSide: [],
      remainder: Math.max(0, Math.round((targetWeight - barWeight) * 100) / 100),
    };
  }

  let sideRemaining = (targetWeight - barWeight) / 2;
  const perSide: Array<{ plate: number; count: number }> = [];

  for (const plate of sorted) {
    const count = Math.floor((sideRemaining + 1e-6) / plate);
    if (count > 0) {
      perSide.push({ plate, count });
      sideRemaining -= count * plate;
    }
  }

  const loadedPerSide = perSide.reduce((sum, p) => sum + p.plate * p.count, 0);
  const achievableWeight = Math.round((barWeight + loadedPerSide * 2) * 100) / 100;
  const remainder = Math.round(Math.max(0, targetWeight - achievableWeight) * 100) / 100;

  return {
    unit,
    barWeight,
    targetWeight,
    achievableWeight,
    perSide,
    remainder,
  };
}

export interface WarmupSetSuggestion {
  setType: 'warmup';
  weightG: number;
  reps: number;
  pctOfWorking: number;
}

/**
 * Generates standard warm-up ramp sets from the first working set weight.
 */
export function generateWarmupSets(
  workingWeightG: number,
  unit: WeightUnit,
  barWeightG: number | null,
  stepGrams: number
): WarmupSetSuggestion[] {
  if (workingWeightG <= 0) return [];
  const barG = barWeightG ?? toGrams(unit === 'lb' ? 45 : 20, unit);

  // For very light weights (<= bar or tiny DBs), only offer 1 light feeder set
  if (workingWeightG <= barG * 1.15) {
    return [
      {
        setType: 'warmup',
        weightG: roundToLoadableGrams(workingWeightG * 0.5, unit, stepGrams),
        reps: 10,
        pctOfWorking: 50,
      },
    ];
  }

  const scheme: Array<{ pct: number; reps: number }> = [
    { pct: 0, reps: 10 }, // empty bar
    { pct: 0.5, reps: 5 },
    { pct: 0.7, reps: 3 },
    { pct: 0.85, reps: 1 },
  ];

  const out: WarmupSetSuggestion[] = [];
  for (const s of scheme) {
    const raw = s.pct === 0 ? barG : Math.max(barG, workingWeightG * s.pct);
    const weightG = roundToLoadableGrams(raw, unit, stepGrams, barG);
    const prev = out[out.length - 1];
    if (prev && prev.weightG === weightG && s.pct !== 0) continue; // skip duplicate rounded weight
    if (weightG >= workingWeightG && s.pct !== 0) continue;
    out.push({
      setType: 'warmup',
      weightG,
      reps: s.reps,
      pctOfWorking: s.pct === 0 ? 0 : Math.round(s.pct * 100),
    });
  }
  return out;
}

/**
 * Parses tempo notation like "3-1-1-0" into total seconds per rep.
 * Defaults to 2.5s/rep if null or malformed.
 */
export function parseTempoSeconds(tempo: string | null | undefined): {
  eccentric: number;
  bottomPause: number;
  concentric: number;
  topPause: number;
  totalPerRep: number;
  isValid: boolean;
} {
  if (!tempo) {
    return { eccentric: 1.5, bottomPause: 0, concentric: 1, topPause: 0, totalPerRep: 2.5, isValid: false };
  }
  const parts = tempo.split('-').map((n) => Number(n.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0)) {
    return { eccentric: 1.5, bottomPause: 0, concentric: 1, topPause: 0, totalPerRep: 2.5, isValid: false };
  }
  const [eccentric, bottomPause, concentric, topPause] = parts;
  return {
    eccentric,
    bottomPause,
    concentric,
    topPause,
    totalPerRep: Math.max(1, eccentric + bottomPause + concentric + topPause),
    isValid: true,
  };
}
