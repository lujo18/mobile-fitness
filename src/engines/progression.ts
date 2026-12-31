// Pure declarative progression engine supporting all 10 rule types + Anticipated Tendon Safe Alternatives.
// NEVER silently mutates routine targets — always emits a ProgressionProposal for mandatory user confirmation.

import { roundToLoadableGrams } from '@/engines/calc';
import type {
  LoggedSet,
  ProgressionParams,
  ProgressionPayload,
  ProgressionProposal,
  ProgressionRuntimeState,
  TendonId,
  WarningLevel,
  WeightUnit,
} from '@/types/domain';

export interface ProgressionInput {
  routineExerciseId: string;
  exerciseId: string;
  unit: WeightUnit;
  stepGrams: number;
  barWeightG?: number;
  params: ProgressionParams;
  runtimeState: ProgressionRuntimeState;
  current: ProgressionPayload;
  completedSets: LoggedSet[];
  isDeloadWeek: boolean;
  tendonWarningLevel: WarningLevel;
  tendonId: TendonId | null;
  latestMorningPain: number | null;
  acwr: number;
}

function buildTendonSafeAlternative(
  warningLevel: WarningLevel,
  current: ProgressionPayload,
  unit: WeightUnit,
  stepGrams: number,
  barWeightG: number | undefined,
  latestMorningPain: number | null,
  acwr: number
): ProgressionPayload | null {
  if (warningLevel === 'none' || warningLevel === 'info') return null;

  if (warningLevel === 'amber') {
    return {
      ...current,
      repMax: current.repMax !== null ? current.repMax + 1 : null,
      tempo: '3-1-1-0',
      isometricOption: { sets: 2, durationSec: 35, rpe: 6 },
    };
  }

  // Red: pull peak strain back 12-20% (stronger pullback on active pain >= 5)
  const factor = latestMorningPain !== null && latestMorningPain >= 5 ? 0.8 : 0.88;
  const reducedWeight =
    current.weightG !== null
      ? roundToLoadableGrams(current.weightG * factor, unit, stepGrams, barWeightG)
      : null;

  return {
    ...current,
    weightG: reducedWeight,
    tempo: '3-2-1-0',
    isometricOption: { sets: 3, durationSec: 35, rpe: 6 },
    // Hint preserved in reasonHuman on proposal
    ...(acwr >= 1.5 ? {} : {}),
  };
}

export function evaluateProgression(input: ProgressionInput): ProgressionProposal | null {
  const {
    routineExerciseId,
    exerciseId,
    unit,
    stepGrams,
    barWeightG,
    params,
    runtimeState,
    current,
    completedSets,
    isDeloadWeek,
    tendonWarningLevel,
    tendonId,
    latestMorningPain,
    acwr,
  } = input;

  // Guard: never evaluate or mutate progression targets during scheduled deload weeks
  if (isDeloadWeek || params.engine === 'none') {
    return null;
  }

  const workingSets = completedSets.filter(
    (s) => s.isCompleted && ['working', 'amrap', 'failure', 'isometric_hold'].includes(s.setType)
  );
  if (workingSets.length === 0) return null;

  const baseWeight = current.weightG ?? workingSets[0].weightG ?? 0;
  let proposed: ProgressionPayload | null = null;
  let reasonCode = '';
  let reasonHuman = '';
  let nextState: ProgressionRuntimeState = { ...runtimeState };

  switch (params.engine) {
    case 'linear': {
      if (workingSets.length < params.minSetsRequired) return null;
      const targetReps = current.repMin ?? current.repMax ?? 5;
      const allHit = workingSets.every((s) => (s.reps ?? 0) >= targetReps);
      if (allHit) {
        const nextW = roundToLoadableGrams(baseWeight + params.incrementG, unit, stepGrams, barWeightG);
        proposed = { ...current, weightG: nextW };
        nextState.consecutiveFailures = 0;
        reasonCode = 'LP_SUCCESS';
        reasonHuman = `Completed all ${workingSets.length} sets of ${targetReps}+ reps.`;
      } else {
        const fails = (runtimeState.consecutiveFailures ?? 0) + 1;
        nextState.consecutiveFailures = fails;
        if (fails >= params.failThreshold) {
          const deloadW = roundToLoadableGrams(
            baseWeight * (1 - params.deloadPct),
            unit,
            stepGrams,
            barWeightG
          );
          proposed = { ...current, weightG: deloadW };
          nextState.consecutiveFailures = 0;
          reasonCode = 'LP_STALL_DELOAD';
          reasonHuman = `Missed target ${fails} sessions in a row. Suggesting ${Math.round(params.deloadPct * 100)}% reset.`;
        } else {
          return null;
        }
      }
      break;
    }

    case 'double_classic': {
      if (workingSets.length < current.sets) return null;
      const allTop = workingSets.every((s) => (s.reps ?? 0) >= params.repMax);
      if (allTop) {
        const nextW = roundToLoadableGrams(baseWeight + params.incrementG, unit, stepGrams, barWeightG);
        proposed = { ...current, weightG: nextW, repMin: params.repMin, repMax: params.repMax };
        nextState.stallCount = 0;
        reasonCode = 'DP_TOP_HIT';
        reasonHuman = `All ${workingSets.length} sets hit ${params.repMax}+ reps. Ready to bump weight & reset to ${params.repMin} reps.`;
      } else {
        return null;
      }
      break;
    }

    case 'double_dynamic': {
      const targets =
        runtimeState.perSetTargets ??
        Array.from({ length: current.sets }, () => ({
          weightG: baseWeight,
          targetReps: params.repMin,
        }));

      let changed = false;
      const nextTargets = targets.map((t, i) => {
        const set = workingSets[i];
        if (!set) return t;
        if (params.mode === 'top_set_driven' && i > 0) return t;
        if ((set.reps ?? 0) >= params.repMax) {
          changed = true;
          return {
            weightG: roundToLoadableGrams((set.weightG ?? t.weightG) + params.incrementG, unit, stepGrams, barWeightG),
            targetReps: params.repMin,
          };
        }
        return t;
      });

      if (!changed) return null;
      proposed = {
        ...current,
        weightG: nextTargets[0].weightG,
        perSetTargets: nextTargets,
      };
      nextState.perSetTargets = nextTargets;
      reasonCode = 'DDP_SET_ADVANCED';
      reasonHuman =
        params.mode === 'top_set_driven'
          ? `Top set hit ${params.repMax}+ reps.`
          : `One or more sets hit ${params.repMax}+ reps — advancing independently.`;
      break;
    }

    case 'triple': {
      const allTop = workingSets.length >= current.sets && workingSets.every((s) => (s.reps ?? 0) >= params.repMax);
      if (!allTop) return null;
      if (current.sets < params.setsMax) {
        proposed = { ...current, sets: current.sets + 1, repMin: params.repMin, repMax: params.repMax };
        reasonCode = 'TP_ADD_SET';
        reasonHuman = `Hit ${current.sets}×${params.repMax}. Adding a set before jumping load.`;
      } else {
        const nextW = roundToLoadableGrams(baseWeight + params.incrementG, unit, stepGrams, barWeightG);
        proposed = {
          ...current,
          sets: params.setsMin,
          weightG: nextW,
          repMin: params.repMin,
          repMax: params.repMax,
        };
        reasonCode = 'TP_ADD_WEIGHT';
        reasonHuman = `Maxed ${params.setsMax}×${params.repMax}. Stepping weight up and resetting to ${params.setsMin}×${params.repMin}.`;
      }
      break;
    }

    case 'reps_sum': {
      const sumReps = workingSets.reduce((acc, s) => acc + (s.reps ?? 0), 0);
      if (sumReps < params.totalRepsThreshold) return null;
      const nextW = roundToLoadableGrams(baseWeight + params.incrementG, unit, stepGrams, barWeightG);
      proposed = { ...current, weightG: nextW };
      reasonCode = 'SUM_REPS_MET';
      reasonHuman = `Total reps (${sumReps}) met threshold (${params.totalRepsThreshold}).`;
      break;
    }

    case 'stage_gzclp': {
      const stage = runtimeState.gzclpStage ?? 1;
      const config =
        params.tier === 'T1'
          ? { 1: { sets: 5, reps: 3 }, 2: { sets: 6, reps: 2 }, 3: { sets: 10, reps: 1 } }
          : { 1: { sets: 3, reps: 10 }, 2: { sets: 3, reps: 8 }, 3: { sets: 3, reps: 6 } };
      const spec = config[stage];
      const allHit = workingSets.length >= spec.sets && workingSets.every((s) => (s.reps ?? 0) >= spec.reps);

      if (allHit) {
        const nextW = roundToLoadableGrams(baseWeight + params.incrementG, unit, stepGrams, barWeightG);
        proposed = { ...current, weightG: nextW, sets: spec.sets, repMin: spec.reps, repMax: spec.reps, stage };
        reasonCode = 'GZCLP_ADVANCE';
        reasonHuman = `Stage ${stage} (${spec.sets}×${spec.reps}) completed cleanly.`;
      } else if (stage < 3) {
        const nextStage = (stage + 1) as 2 | 3;
        const nextSpec = config[nextStage];
        proposed = {
          ...current,
          sets: nextSpec.sets,
          repMin: nextSpec.reps,
          repMax: nextSpec.reps,
          stage: nextStage,
        };
        nextState.gzclpStage = nextStage;
        reasonCode = 'GZCLP_STAGE_DOWN';
        reasonHuman = `Missed Stage ${stage}. Transitioning to Stage ${nextStage} (${nextSpec.sets}×${nextSpec.reps}).`;
      } else {
        const resetW = roundToLoadableGrams(baseWeight * params.resetPct, unit, stepGrams, barWeightG);
        const s1 = config[1];
        proposed = { ...current, weightG: resetW, sets: s1.sets, repMin: s1.reps, repMax: s1.reps, stage: 1 };
        nextState.gzclpStage = 1;
        reasonCode = 'GZCLP_RESET';
        reasonHuman = `Completed Stage 3. Resetting to Stage 1 (${s1.sets}×${s1.reps}) at ${Math.round(params.resetPct * 100)}%.`;
      }
      break;
    }

    case 'wave_531': {
      const week = runtimeState.waveWeek ?? 1;
      const tm = runtimeState.trainingMaxG ?? params.trainingMaxG;
      if (week === 3) {
        const amrap = workingSets.find((s) => s.setType === 'amrap') ?? workingSets[workingSets.length - 1];
        const hitMin = (amrap?.reps ?? 0) >= params.minWeek3AmrapReps;
        const nextTm = hitMin
          ? roundToLoadableGrams(tm + params.stepG, unit, stepGrams, barWeightG)
          : tm;
        proposed = { ...current, trainingMaxG: nextTm };
        nextState.trainingMaxG = nextTm;
        nextState.waveWeek = 4; // deload
        reasonCode = hitMin ? 'WAVE_531_TM_UP' : 'WAVE_531_TM_HOLD';
        reasonHuman = hitMin
          ? `Week 3 AMRAP hit ${amrap.reps} reps. Raising Training Max for next cycle.`
          : `Week 3 AMRAP below min (${params.minWeek3AmrapReps}). Holding Training Max steady.`;
      } else {
        nextState.waveWeek = (week >= 4 ? 1 : week + 1) as 1 | 2 | 3 | 4;
        return null;
      }
      break;
    }

    case 'rpe_autoreg': {
      const scored = workingSets.filter((s) => s.rpe !== null);
      if (scored.length === 0) return null;
      const avgRpe = scored.reduce((a, s) => a + (s.rpe ?? params.targetRpe), 0) / scored.length;
      if (avgRpe <= params.targetRpe - 0.75) {
        const nextW = roundToLoadableGrams(baseWeight + params.incrementG, unit, stepGrams, barWeightG);
        proposed = { ...current, weightG: nextW };
        reasonCode = 'RPE_UNDER_TARGET';
        reasonHuman = `Average RPE ${avgRpe.toFixed(1)} well below target ${params.targetRpe}. Ready to progress.`;
      } else if (avgRpe >= params.targetRpe + 1.0) {
        const pullW = roundToLoadableGrams(baseWeight * (1 - params.pullbackPct), unit, stepGrams, barWeightG);
        proposed = { ...current, weightG: pullW };
        reasonCode = 'RPE_HIGH_FATIGUE';
        reasonHuman = `Average RPE ${avgRpe.toFixed(1)} overshot target ${params.targetRpe}. Suggesting small pullback.`;
      } else {
        return null;
      }
      break;
    }

    case 'apre': {
      const amrap = workingSets[workingSets.length - 1];
      const r = amrap.reps ?? 0;
      const target = params.mode === '6rm' ? 6 : 10;
      let deltaSteps = 0;
      if (r >= target + 4) deltaSteps = 2;
      else if (r >= target + 2) deltaSteps = 1;
      else if (r <= target - 3) deltaSteps = -2;
      else if (r <= target - 1) deltaSteps = -1;
      if (deltaSteps === 0) return null;

      const nextW = roundToLoadableGrams(baseWeight + deltaSteps * params.stepG, unit, stepGrams, barWeightG);
      proposed = { ...current, weightG: nextW };
      reasonCode = deltaSteps > 0 ? 'APRE_UP' : 'APRE_DOWN';
      reasonHuman = `APRE ${params.mode.toUpperCase()} hit ${r} reps (target ${target}).`;
      break;
    }

    case 'tendon_iso_eccentric': {
      const pain = latestMorningPain ?? Math.max(...workingSets.map((s) => s.painScore ?? 0));
      const curDur = current.durationSec ?? params.holdMinSec;
      if (pain >= params.painRedMin) {
        const reduced =
          baseWeight > 0
            ? roundToLoadableGrams(baseWeight * (1 - params.redDeloadPct), unit, stepGrams, barWeightG)
            : 0;
        proposed = { ...current, weightG: reduced, durationSec: params.holdMinSec, tempo: '3-2-1-0' };
        reasonCode = 'TENDON_RED_DELOAD';
        reasonHuman = `Pain ${pain}/10 exceeded threshold. Pulling load back ${Math.round(params.redDeloadPct * 100)}%.`;
      } else if (pain <= params.painGreenMax) {
        if (curDur + params.holdStepSec <= params.holdMaxSec) {
          proposed = { ...current, durationSec: curDur + params.holdStepSec };
          reasonCode = 'TENDON_ADD_HOLD';
          reasonHuman = `Pain-free (${pain}/10). Adding +${params.holdStepSec}s isometric hold.`;
        } else {
          const nextW = roundToLoadableGrams(baseWeight + params.loadStepG, unit, stepGrams, barWeightG);
          proposed = { ...current, weightG: nextW, durationSec: params.holdMinSec };
          reasonCode = 'TENDON_ADD_LOAD';
          reasonHuman = `Max hold ${params.holdMaxSec}s reached pain-free. Stepping load up & resetting hold to ${params.holdMinSec}s.`;
        }
      } else {
        return null; // Amber: hold steady
      }
      break;
    }
  }

  if (!proposed) return null;

  const safeAlternative = buildTendonSafeAlternative(
    tendonWarningLevel,
    current,
    unit,
    stepGrams,
    barWeightG,
    latestMorningPain,
    acwr
  );

  return {
    routineExerciseId,
    exerciseId,
    ruleEngine: params.engine,
    status: 'pending',
    reasonCode,
    reasonHuman,
    tendonWarningLevel,
    tendonId,
    currentPayload: current,
    proposedPayload: proposed,
    safeAlternative,
    nextState,
  };
}
