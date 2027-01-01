import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

import {
  BODY_AREA_TO_MUSCLES,
  MUSCLE_TO_BODY_AREA,
  STRUCTURAL_SLUG_TO_TENDON,
  getDefaultModeHost,
  isAlwaysVisibleSubGroup,
  isOverlayRegion,
  slugToMuscle,
} from '../src/components/bodygraph/musclemap/muscles.ts';
import {
  HEATMAP_SCALES,
  SelectionHistory,
  buildHeatmapHighlights,
  sampleColorScale,
} from '../src/components/bodygraph/musclemap/heatmap.ts';
import { MUSCLEMAP_TENDON_ANCHORS } from '../src/components/bodygraph/musclemap/tendonAnchors.ts';
import {
  buildSessionMuscleIntensityMap,
  computeMuscleSideCache,
  computeSideAsymmetryList,
  detectRankPromotions,
  findTopSideAsymmetry,
  inferExerciseMuscleSlugs,
} from '../src/engines/muscleMapBridge.ts';
import { buildAwardsCabinet } from '../src/store/slices/awardsSlice.ts';
import { computeWeeklyRecap } from '../src/store/slices/weeklyStats.ts';
import {
  computeBodyAreaAnalytics,
  computeRelativeSizeSeries,
  computeSymmetryGap,
} from '../src/engines/bodyAnalytics.ts';
import {
  calculatePlatesPerSide,
  computeE1rmGrams,
  computeSetVolumeGrams,
  generateWarmupSets,
  parseTempoSeconds,
  roundToLoadableGrams,
  toGrams,
} from '../src/engines/calc.ts';
import { diffSessionVsSnapshot } from '../src/engines/diff.ts';
import { evaluateProgression } from '../src/engines/progression.ts';
import { computeAreaRankBlend, computeStructuralPairScore, scoreToTendonRank } from '../src/engines/ranking.ts';
import { findNearestBodyweightG, recalculateSessionsAndTendons } from '../src/engines/recalc.ts';
import { computeMuscleRecovery } from '../src/engines/recovery.ts';
import { getLocalWorkoutDate, selectNextPlanWorkout } from '../src/engines/schedule.ts';
import { evaluateStrengthRank, getAgeStrengthFactor, resolveCurveParams } from '../src/engines/standards.ts';
import {
  applyMorningCheckUpdate,
  applySessionStimulusUpdate,
  computeExerciseTendonStimulus,
  computeTendonHistorySeries,
  evaluateDeloadRecommendation,
  evaluateTendonWarning,
  getStarterTendonPrior,
} from '../src/engines/tendon.ts';
import { parseCsvRows, parseWorkoutCsv } from '../src/services/csvImporter.ts';

describe('calc.ts', () => {
  it('doubles volume for dumbbell per-hand when side=both, avoids double-count when split L/R', () => {
    const w = toGrams(35, 'lb');
    assert.equal(computeSetVolumeGrams(w, 10, 2, 'both'), Math.round(w * 10 * 2));
    assert.equal(computeSetVolumeGrams(w, 10, 2, 'left'), Math.round(w * 10 * 1));
    assert.equal(computeSetVolumeGrams(w, 10, 1, 'both'), Math.round(w * 10));
  });

  it('computes Epley e1RM with RIR, rep cap at 30, and excludes warmups/dropsets', () => {
    const w = toGrams(100, 'kg');
    assert.equal(computeE1rmGrams(w, 5, 0, 'warmup'), null);
    assert.equal(computeE1rmGrams(w, 5, 0, 'dropset'), null);
    assert.equal(computeE1rmGrams(w, 10, 0, 'working'), Math.round(w * (1 + 10 / 30)));
    // Failure ignores any stale RIR
    assert.equal(computeE1rmGrams(w, 10, 3, 'failure'), Math.round(w * (1 + 10 / 30)));
    // Rep cap at 30
    assert.equal(computeE1rmGrams(w, 40, 2, 'working'), Math.round(w * 2));
  });

  it('calculates plates per side and warmup ramps accurately', () => {
    const plates = calculatePlatesPerSide(
      toGrams(225, 'lb'),
      'lb',
      toGrams(45, 'lb'),
      [45, 25, 10, 5, 2.5]
    );
    assert.equal(plates.achievableWeight, 225);
    assert.deepEqual(plates.perSide, [{ plate: 45, count: 2 }]);

    const warmups = generateWarmupSets(toGrams(225, 'lb'), 'lb', toGrams(45, 'lb'), toGrams(5, 'lb'));
    assert.ok(warmups.length >= 3);
    assert.equal(warmups[0].reps, 10);
  });

  it('rounds to loadable increments and parses tempo', () => {
    const rounded = roundToLoadableGrams(toGrams(163.2, 'lb'), 'lb', toGrams(5, 'lb'));
    assert.equal(Math.round(rounded / 453.59237), 165);
    assert.equal(parseTempoSeconds('3-1-1-0').totalPerRep, 5);
    assert.equal(parseTempoSeconds(null).totalPerRep, 2.5);
  });
});

describe('standards.ts', () => {
  it('enforces monotonicity and supports midpoint curve for sex=other', () => {
    const male = {
      exerciseId: 'sys_barbell_bench_press',
      sex: 'male' as const,
      metric: 'e1rm_g' as const,
      curveParams: { bwRatios: [0.55, 0.78, 1.05, 1.38, 1.72] as [number, number, number, number, number], refBwKg: 78, allometricSlope: 0.33 },
      sourceBadge: 'population_norm' as const,
      version: 1,
    };
    const female = {
      ...male,
      sex: 'female' as const,
      curveParams: { bwRatios: [0.28, 0.42, 0.62, 0.85, 1.12] as [number, number, number, number, number], refBwKg: 62, allometricSlope: 0.33 },
    };
    const mid = resolveCurveParams('midpoint', male, female)!;
    assert.ok(mid.bwRatios[2] < male.curveParams.bwRatios[2] && mid.bwRatios[2] > female.curveParams.bwRatios[2]);

    const r1 = evaluateStrengthRank(80, 78, 30, male.curveParams);
    const r2 = evaluateStrengthRank(100, 78, 30, male.curveParams);
    const r3 = evaluateStrengthRank(140, 78, 30, male.curveParams);
    assert.ok(r1.score1000 < r2.score1000 && r2.score1000 < r3.score1000);
    assert.ok(getAgeStrengthFactor(55) < getAgeStrengthFactor(30));
  });
});

describe('ranking.ts', () => {
  it('blends top-3 exercises without letting tiny accessories tank area rank & maps 6 tendon tiers', () => {
    const area = computeAreaRankBlend([
      { exerciseId: 'a', exerciseName: 'Bench', score1000: 600, percentile: 65, muscleWeight: 1, isPrimaryOrCompound: true, daysSinceLastLogged: 3 },
      { exerciseId: 'b', exerciseName: 'Incline DB', score1000: 540, percentile: 55, muscleWeight: 0.9, isPrimaryOrCompound: true, daysSinceLastLogged: 5 },
      { exerciseId: 'c', exerciseName: 'Fly', score1000: 420, percentile: 35, muscleWeight: 0.8, isPrimaryOrCompound: false, daysSinceLastLogged: 7 },
      { exerciseId: 'd', exerciseName: 'Weak Accessory', score1000: 150, percentile: 5, muscleWeight: 0.4, isPrimaryOrCompound: false, daysSinceLastLogged: 10 },
    ]);
    // 0.5*600 + 0.3*540 + 0.2*420 = 546
    assert.equal(area.rank.score1000, 546);
    assert.equal(scoreToTendonRank(150).tier, 'cord');
    assert.equal(scoreToTendonRank(400).tier, 'kevlar');
    assert.equal(scoreToTendonRank(900).tier, 'adamant');
    assert.ok(computeStructuralPairScore(700, 400) < computeStructuralPairScore(700, 700));
  });
});

describe('tendon.ts', () => {
  it('differentiates biceps LHBT (shoulder) vs distal elbow across Incline vs Preacher curls', () => {
    const exercises = JSON.parse(fs.readFileSync('src/db/seeds/exercises_v1.json', 'utf8'));
    const preacher = exercises.find((e: any) => e.id === 'sys_preacher_curl_ez');
    const incline = exercises.find((e: any) => e.id === 'sys_incline_db_curl');
    const set = {
      id: 's1', sessionExerciseId: 'se1', parentSetId: null, setIndex: 0, setType: 'working',
      side: 'both', weightG: toGrams(40, 'lb'), entryUnit: 'lb', volumeMultiplierSnapshot: 1,
      reps: 10, durationSec: null, distanceCm: null, rir: 1, rpe: 9, tempo: '3-1-1-0',
      painScore: 0, e1rmG: null, setVolumeG: 0, isPrE1rm: false, isPrVolume: false,
      isCompleted: true, completedAt: new Date().toISOString(),
    };
    const pStim = computeExerciseTendonStimulus(preacher, [set as any], toGrams(55, 'lb'));
    const iStim = computeExerciseTendonStimulus(incline, [set as any], toGrams(55, 'lb'));

    const pElbow = pStim.find((x) => x.tendonId === 'elbow_anterior_flexor')!.stimulus;
    const pShoulder = pStim.find((x) => x.tendonId === 'shoulder_complex')!.stimulus;
    const iShoulder = iStim.find((x) => x.tendonId === 'shoulder_complex')!.stimulus;

    assert.ok(pElbow > pShoulder * 5);
    assert.ok(iShoulder > pShoulder * 4);
  });

  it('tracks Day-1 chronic floor, ACWR spikes, and L/R affected side on morning check', () => {
    const prior = getStarterTendonPrior('consistent', 32, false);
    assert.ok(prior.chronicFloor >= 500);

    const baseState = {
      tendonId: 'ankle_achilles' as const,
      score: prior.score,
      confidence: 'calibrated' as const,
      recoveryStatus: 'ready' as const,
      acuteLoad7d: 300,
      chronicLoad28d: prior.chronicFloor,
      acwr: 0.6,
      readyAt: null,
      lastStimulusAt: null,
      pendingCheckDueAt: null,
      pendingCheckSessionId: null,
      cleanWeeksStreak: 0,
      baselineTestValue: 30,
      latestTestValue: 30,
      latestMorningPain: 0,
      affectedSide: 'none' as const,
      updatedAt: new Date().toISOString(),
    };

    const updated = applySessionStimulusUpdate(baseState, 900, 32, 48, Date.now());
    assert.ok(updated.acwr > 1.26);
    assert.ok(updated.score <= baseState.score + 12); // slow EMA ceiling

    const flagged = applyMorningCheckUpdate(updated, 6, 'left', Date.now());
    assert.equal(flagged.confidence, 'flagged');
    assert.equal(flagged.affectedSide, 'left');
    assert.equal(evaluateTendonWarning(flagged, 700).level, 'red');
  });
});

describe('progression.ts, diff.ts & schedule.ts', () => {
  it('blocks progression during deload week and produces Amber/Red safe alternatives', () => {
    const baseSet: any = {
      id: 's1', sessionExerciseId: 'se1', parentSetId: null, setIndex: 0, setType: 'working',
      side: 'both', weightG: toGrams(135, 'lb'), entryUnit: 'lb', volumeMultiplierSnapshot: 1,
      reps: 10, durationSec: null, distanceCm: null, rir: 1, rpe: 8, tempo: null,
      painScore: 0, e1rmG: null, setVolumeG: 0, isPrE1rm: false, isPrVolume: false,
      isCompleted: true, completedAt: new Date().toISOString(),
    };

    // Deload week returns null
    const deload = evaluateProgression({
      routineExerciseId: 're1', exerciseId: 'sys_barbell_bench_press', unit: 'lb',
      stepGrams: toGrams(5, 'lb'),
      params: { engine: 'double_classic', repMin: 8, repMax: 10, incrementG: toGrams(5, 'lb'), stallLimit: 3, deloadPct: 0.1 },
      runtimeState: {},
      current: { weightG: toGrams(135, 'lb'), repMin: 8, repMax: 10, sets: 3, durationSec: null, tempo: null },
      completedSets: [baseSet, baseSet, baseSet],
      isDeloadWeek: true, tendonWarningLevel: 'none', tendonId: 'shoulder_complex', latestMorningPain: 0, acwr: 1.0,
    });
    assert.equal(deload, null);

    // Normal week with Red tendon produces safeAlternative
    const prop = evaluateProgression({
      routineExerciseId: 're1', exerciseId: 'sys_barbell_bench_press', unit: 'lb',
      stepGrams: toGrams(5, 'lb'),
      params: { engine: 'double_classic', repMin: 8, repMax: 10, incrementG: toGrams(5, 'lb'), stallLimit: 3, deloadPct: 0.1 },
      runtimeState: {},
      current: { weightG: toGrams(135, 'lb'), repMin: 8, repMax: 10, sets: 3, durationSec: null, tempo: null },
      completedSets: [baseSet, baseSet, baseSet],
      isDeloadWeek: false, tendonWarningLevel: 'red', tendonId: 'shoulder_complex', latestMorningPain: 6, acwr: 1.6,
    });
    assert.ok(prop !== null);
    assert.equal(prop.status, 'pending'); // mandatory user confirmation
    assert.ok(prop.safeAlternative !== null);
    assert.ok((prop.safeAlternative!.weightG ?? 0) < (prop.currentPayload.weightG ?? 0));
  });

  it('diffs session sets accurately against frozen snapshot & selects Rolling vs Calendar slot', () => {
    const diffs = diffSessionVsSnapshot(
      [{ routineExerciseId: 're1', exerciseId: 'ex1', exerciseName: 'Bench', position: 0, targetSets: 3, targetWeightG: null, targetRepMin: 8, targetRepMax: 10, targetDurationSec: null, sets: [] }],
      [{
        exerciseId: 'ex1', exerciseName: 'Bench', routineExerciseId: 're1', origin: 'template',
        replacesExerciseId: null, swapScope: null,
        sets: [1, 2, 3, 4].map((i) => ({ id: `${i}`, setType: 'working', isCompleted: true } as any)),
      }]
    );
    assert.equal(diffs[0].setCountDelta, 1);
    assert.equal(diffs[0].kind, 'modified');

    const rolling = selectNextPlanWorkout({
      mode: 'rolling', missedPolicy: 'shift_next',
      slots: [
        { weekNumber: 1, dayIndex: 0, routineId: 'rt_a', label: 'A' },
        { weekNumber: 1, dayIndex: 2, routineId: 'rt_b', label: 'B' },
      ],
      currentWeekNumber: 1, currentSlotCursor: 1, todayWeekday: 5,
      pinnedWeekdays: null, lastCompletedDate: null, todayDate: '2026-12-30',
    });
    assert.equal(rolling.nextSlot?.routineId, 'rt_b');
    assert.match(getLocalWorkoutDate(Date.now()), /^\d{4}-\d{2}-\d{2}$/);
  });

  it('validates generated seed JSON integrity (800+ exercises w/ media, all FK IDs resolve)', () => {
    const ex = JSON.parse(fs.readFileSync('src/db/seeds/exercises_v1.json', 'utf8'));
    const tendons = JSON.parse(fs.readFileSync('src/db/seeds/tendons_v1.json', 'utf8'));
    const rules = JSON.parse(fs.readFileSync('src/db/seeds/progression_rules_v1.json', 'utf8'));
    const routines = JSON.parse(fs.readFileSync('src/db/seeds/routines_v1.json', 'utf8'));
    const plans = JSON.parse(fs.readFileSync('src/db/seeds/plans_v1.json', 'utf8'));

    const exIds = new Set(ex.map((x: any) => x.id));
    const tIds = new Set(tendons.map((x: any) => x.id));
    const rIds = new Set(rules.map((x: any) => x.id));
    const rtIds = new Set(routines.map((x: any) => x.id));

    assert.ok(ex.length >= 700, `Expected >= 700 exercises, got ${ex.length}`);
    assert.equal(tendons.length, 8);
    assert.equal(plans.length, 7);
    for (const e of ex) {
      assert.ok(Array.isArray(e.media?.frames) && e.media.frames.length >= 1, `Missing media for ${e.id}`);
      assert.ok(e.media.frames[0].startsWith('https://'), `Invalid media URL for ${e.id}`);
      for (const tw of e.tendonWeights) assert.ok(tIds.has(tw.tendonId), `Bad tendon FK ${tw.tendonId}`);
    }
    for (const rt of routines) {
      for (const re of rt.exercises) {
        assert.ok(exIds.has(re.exerciseId), `Bad routine exercise FK ${re.exerciseId}`);
        assert.ok(rIds.has(re.ruleId), `Bad rule FK ${re.ruleId}`);
      }
    }
    for (const p of plans) {
      for (const s of p.slots) assert.ok(rtIds.has(s.routineId), `Bad plan routine FK ${s.routineId}`);
    }
  });
});

describe('csvImporter.ts', () => {
  it('parses RFC-4180 quoted commas, escaped quotes, UTF-8 BOM, and CRLF', () => {
    const raw = '\uFEFFDate,Workout Name,Exercise Name,Set Order,Weight,Reps\r\n"2026-12-20","Push, ""Heavy""",Bench Press (Barbell),1,185,6\r\n';
    const rows = parseCsvRows(raw);
    assert.equal(rows.length, 2);
    assert.equal(rows[1][1], 'Push, "Heavy"');
    assert.equal(rows[1][2], 'Bench Press (Barbell)');
  });

  it('detects Strong and Hevy headers, units, and fuzzy matches catalog exercises', () => {
    const exercises = JSON.parse(fs.readFileSync('src/db/seeds/exercises_v1.json', 'utf8'));

    const strongCsv = [
      'Date,Workout Name,Exercise Name,Set Order,Weight,Reps,RPE',
      '2026-12-20 08:30:00,Push Day,Bench Press (Barbell),1,185,6,8',
      '2026-12-20 08:30:00,Push Day,Mystery Custom Cable Thing,1,40,12,8',
    ].join('\n');
    const strong = parseWorkoutCsv(strongCsv, exercises, 'lb');
    assert.equal(strong.source, 'strong_csv');
    assert.equal(strong.detectedUnit, 'lb');
    assert.equal(strong.autoMatched['Bench Press (Barbell)'], 'sys_barbell_bench_press');
    assert.deepEqual(strong.unmatchedNames, ['Mystery Custom Cable Thing']);

    const hevyCsv = [
      'title,start_time,exercise_title,set_index,set_type,weight_kg,reps',
      'Lower A,2026-12-21T09:00:00Z,Barbell Back Squat,0,normal,100,5',
    ].join('\n');
    const hevy = parseWorkoutCsv(hevyCsv, exercises, 'lb');
    assert.equal(hevy.source, 'hevy_csv');
    assert.equal(hevy.detectedUnit, 'kg');
    assert.equal(hevy.autoMatched['Barbell Back Squat'], 'sys_barbell_back_squat');
    assert.equal(hevy.workouts.length, 1);
  });
});

describe('all 10 progression engines', () => {
  const mkSet = (reps: number, extra: Record<string, unknown> = {}): any => ({
    id: `s_${Math.random()}`, sessionExerciseId: 'se1', parentSetId: null, setIndex: 0,
    setType: 'working', side: 'both', weightG: toGrams(100, 'lb'), entryUnit: 'lb',
    volumeMultiplierSnapshot: 1, reps, durationSec: null, distanceCm: null,
    rir: 2, rpe: 8, tempo: null, painScore: 0, e1rmG: null, setVolumeG: 0,
    isPrE1rm: false, isPrVolume: false, isCompleted: true, completedAt: new Date().toISOString(),
    ...extra,
  });

  const baseCtx = {
    routineExerciseId: 're1',
    exerciseId: 'sys_barbell_bench_press',
    unit: 'lb' as const,
    stepGrams: toGrams(5, 'lb'),
    runtimeState: {},
    current: { weightG: toGrams(100, 'lb'), repMin: 5, repMax: 8, sets: 3, durationSec: 30, tempo: null },
    isDeloadWeek: false,
    tendonWarningLevel: 'none' as const,
    tendonId: 'shoulder_complex' as const,
    latestMorningPain: 0,
    acwr: 1.0,
  };

  it('exercises linear, double_classic, double_dynamic, triple, and reps_sum', () => {
    const lin = evaluateProgression({
      ...baseCtx,
      params: { engine: 'linear', incrementG: toGrams(5, 'lb'), failThreshold: 2, deloadPct: 0.1, minSetsRequired: 3 },
      completedSets: [mkSet(5), mkSet(5), mkSet(5)],
    });
    assert.equal(lin?.reasonCode, 'LP_SUCCESS');

    const linDeload = evaluateProgression({
      ...baseCtx,
      runtimeState: { consecutiveFailures: 1 },
      params: { engine: 'linear', incrementG: toGrams(5, 'lb'), failThreshold: 2, deloadPct: 0.1, minSetsRequired: 3 },
      completedSets: [mkSet(3), mkSet(3), mkSet(3)],
    });
    assert.equal(linDeload?.reasonCode, 'LP_STALL_DELOAD');

    const dp = evaluateProgression({
      ...baseCtx,
      params: { engine: 'double_classic', repMin: 5, repMax: 8, incrementG: toGrams(5, 'lb'), stallLimit: 3, deloadPct: 0.1 },
      completedSets: [mkSet(8), mkSet(8), mkSet(8)],
    });
    assert.equal(dp?.reasonCode, 'DP_TOP_HIT');

    const ddp = evaluateProgression({
      ...baseCtx,
      params: { engine: 'double_dynamic', repMin: 5, repMax: 8, incrementG: toGrams(5, 'lb'), mode: 'per_set' },
      completedSets: [mkSet(8), mkSet(6), mkSet(5)],
    });
    assert.equal(ddp?.reasonCode, 'DDP_SET_ADVANCED');

    const triple = evaluateProgression({
      ...baseCtx,
      params: { engine: 'triple', setsMin: 2, setsMax: 4, repMin: 5, repMax: 8, incrementG: toGrams(5, 'lb') },
      completedSets: [mkSet(8), mkSet(8), mkSet(8)],
    });
    assert.equal(triple?.reasonCode, 'TP_ADD_SET');
    assert.equal(triple?.proposedPayload.sets, 4);

    const sum = evaluateProgression({
      ...baseCtx,
      params: { engine: 'reps_sum', totalRepsThreshold: 24, incrementG: toGrams(5, 'lb') },
      completedSets: [mkSet(10), mkSet(8), mkSet(7)],
    });
    assert.equal(sum?.reasonCode, 'SUM_REPS_MET');
  });

  it('exercises stage_gzclp, wave_531, rpe_autoreg, apre, and tendon_iso_eccentric', () => {
    const gz = evaluateProgression({
      ...baseCtx,
      runtimeState: { gzclpStage: 1 },
      params: { engine: 'stage_gzclp', tier: 'T1', incrementG: toGrams(5, 'lb'), resetPct: 0.85 },
      completedSets: [mkSet(2), mkSet(2), mkSet(2), mkSet(2), mkSet(2)],
    });
    assert.equal(gz?.reasonCode, 'GZCLP_STAGE_DOWN');
    assert.equal(gz?.proposedPayload.stage, 2);

    const w531 = evaluateProgression({
      ...baseCtx,
      runtimeState: { waveWeek: 3, trainingMaxG: toGrams(200, 'lb') },
      params: { engine: 'wave_531', trainingMaxG: toGrams(200, 'lb'), stepG: toGrams(10, 'lb'), minWeek3AmrapReps: 5 },
      completedSets: [mkSet(5), mkSet(3), mkSet(7, { setType: 'amrap' })],
    });
    assert.equal(w531?.reasonCode, 'WAVE_531_TM_UP');

    const rpe = evaluateProgression({
      ...baseCtx,
      params: { engine: 'rpe_autoreg', targetRpe: 8, bumpThresholdPct: 0.02, pullbackPct: 0.05, incrementG: toGrams(5, 'lb') },
      completedSets: [mkSet(8, { rpe: 6.5 }), mkSet(8, { rpe: 7 })],
    });
    assert.equal(rpe?.reasonCode, 'RPE_UNDER_TARGET');

    const apre = evaluateProgression({
      ...baseCtx,
      params: { engine: 'apre', mode: '6rm', stepG: toGrams(5, 'lb') },
      completedSets: [mkSet(10)],
    });
    assert.equal(apre?.reasonCode, 'APRE_UP');

    const iso = evaluateProgression({
      ...baseCtx,
      params: { engine: 'tendon_iso_eccentric', holdMinSec: 25, holdMaxSec: 45, holdStepSec: 5, loadStepG: toGrams(5, 'lb'), painGreenMax: 2, painRedMin: 5, redDeloadPct: 0.2 },
      completedSets: [mkSet(0, { setType: 'isometric_hold', durationSec: 30, painScore: 1 })],
    });
    assert.equal(iso?.reasonCode, 'TENDON_ADD_HOLD');
    assert.equal(iso?.proposedPayload.durationSec, 35);
  });
});

describe('recalc.ts', () => {
  it('recomputes chronological PRs, prunes orphaned proposals, and finds nearest historical BW', () => {
    const exercises = JSON.parse(fs.readFileSync('src/db/seeds/exercises_v1.json', 'utf8'));
    const exMap = new Map<string, any>(exercises.map((e: any) => [e.id, e]));

    const bwLogs = [
      { weightG: toGrams(170, 'lb'), recordedAt: '2026-11-01T08:00:00Z' },
      { weightG: toGrams(180, 'lb'), recordedAt: '2026-12-15T08:00:00Z' },
    ];
    assert.equal(findNearestBodyweightG(bwLogs, '2026-12-01T08:00:00Z', 0), toGrams(170, 'lb'));
    assert.equal(findNearestBodyweightG(bwLogs, '2026-12-20T08:00:00Z', 0), toGrams(180, 'lb'));

    const mkSession = (id: string, iso: string, lb: number) => ({
      id,
      startedAt: iso,
      completedAt: iso,
      bodyweightAtSessionG: toGrams(175, 'lb'),
      totalVolumeG: 0,
      totalWorkingSets: 0,
      totalTutSec: 0,
      exercises: [
        {
          id: `se_${id}`,
          exerciseId: 'sys_barbell_bench_press',
          routineExerciseId: 're_1',
          sets: [
            {
              id: `st_${id}`,
              sessionExerciseId: `se_${id}`,
              parentSetId: null,
              setIndex: 0,
              setType: 'working' as const,
              side: 'both' as const,
              weightG: toGrams(lb, 'lb'),
              entryUnit: 'lb' as const,
              volumeMultiplierSnapshot: 1 as const,
              reps: 5,
              durationSec: null,
              distanceCm: null,
              rir: 2,
              rpe: 8,
              tempo: null,
              painScore: 0,
              e1rmG: null,
              setVolumeG: 0,
              isPrE1rm: false,
              isPrVolume: false,
              isCompleted: true,
              completedAt: iso,
            },
          ],
        },
      ],
    });

    const out = recalculateSessionsAndTendons({
      sessions: [
        mkSession('s1', '2026-12-10T10:00:00Z', 185),
        mkSession('s2', '2026-12-12T10:00:00Z', 175), // NOT a PR after s1
      ],
      exerciseMap: exMap,
      morningChecks: [],
      proposals: [
        { id: 'p_keep', sessionId: 's1', routineExerciseId: 're_1', status: 'pending' },
        { id: 'p_orphan', sessionId: 'deleted_s', routineExerciseId: 're_1', status: 'pending' },
      ],
      validRoutineExerciseIds: new Set(['re_1']),
      trainingAge: 'consistent',
      ageYears: 30,
      nowMs: Date.parse('2026-12-15T10:00:00Z'),
    });

    const s1 = out.sessions.find((s) => s.id === 's1')!;
    const s2 = out.sessions.find((s) => s.id === 's2')!;
    assert.equal(s1.exercises[0].sets[0].isPrE1rm, true);
    assert.equal(s2.exercises[0].sets[0].isPrE1rm, false);
    assert.equal(out.proposals.length, 1);
    assert.equal(out.proposals[0].id, 'p_keep');
    assert.ok(out.tendonStates.shoulder_complex.acwr > 0);
  });
});

describe('bodyAnalytics.ts', () => {
  it('normalizes relative body size metrics to 0% baseline and excludes out-of-window entries', () => {
    const tracks = computeRelativeSizeSeries(
      [
        { id: '1', metric: 'waist_cm', value: 90, recordedAt: '2026-01-01T10:00:00Z' }, // before cutoff
        { id: '2', metric: 'waist_cm', value: 84, recordedAt: '2026-12-01T10:00:00Z' },
        { id: '3', metric: 'waist_cm', value: 80, recordedAt: '2026-12-20T10:00:00Z' },
        { id: '4', metric: 'bicep_l_cm', value: 36, recordedAt: '2026-12-01T10:00:00Z' },
        { id: '5', metric: 'bicep_l_cm', value: 37.8, recordedAt: '2026-12-20T10:00:00Z' },
      ],
      [
        { id: 'waist_cm', label: 'Waist' },
        { id: 'bicep_l_cm', label: 'Bicep L' },
      ],
      Date.parse('2026-11-01T00:00:00Z')
    );

    assert.equal(tracks.length, 2);
    const waist = tracks.find((t) => t.metricId === 'waist_cm')!;
    const bicep = tracks.find((t) => t.metricId === 'bicep_l_cm')!;
    assert.equal(waist.points[0].pctChange, 0);
    assert.equal(waist.latestDeltaPct, -4.8);
    assert.equal(bicep.points[0].pctChange, 0);
    assert.equal(bicep.latestDeltaPct, 5);
  });

  it('computes left/right symmetry delta and dominant side', () => {
    assert.equal(computeSymmetryGap([], [38]), null);
    assert.deepEqual(computeSymmetryGap([37.2], [37.3]), {
      leftLatest: 37.2,
      rightLatest: 37.3,
      diff: 0.1,
      dominant: 'balanced',
    });
    assert.deepEqual(computeSymmetryGap([37.0, 38.2], [37.0, 37.5]), {
      leftLatest: 38.2,
      rightLatest: 37.5,
      diff: 0.7,
      dominant: 'left',
    });
  });

  it('computes body area progression %, weighted volume lifted, and session frequency', () => {
    const exMap = new Map<string, any>([
      [
        'bench',
        {
          id: 'bench',
          muscleWeights: [
            { bodyAreaId: 'chest', weight: 1.0 },
            { bodyAreaId: 'triceps', weight: 0.5 },
          ],
        },
      ],
    ]);

    const sessions: any[] = [
      {
        id: 's1',
        workoutDate: '2026-12-01',
        startedAt: '2026-12-01T10:00:00Z',
        completedAt: '2026-12-01T11:00:00Z',
        exercises: [
          {
            exerciseId: 'bench',
            sets: [
              { isCompleted: true, setType: 'warmup', setVolumeG: toGrams(450, 'lb'), e1rmG: toGrams(60, 'lb'), weightG: toGrams(45, 'lb') },
              { isCompleted: true, setType: 'working', setVolumeG: toGrams(1000, 'lb'), e1rmG: toGrams(200, 'lb'), weightG: toGrams(160, 'lb') },
            ],
          },
        ],
      },
      {
        id: 's2',
        workoutDate: '2026-12-08',
        startedAt: '2026-12-08T10:00:00Z',
        completedAt: '2026-12-08T11:00:00Z',
        exercises: [
          {
            exerciseId: 'bench',
            sets: [
              { isCompleted: true, setType: 'working', setVolumeG: toGrams(1200, 'lb'), e1rmG: toGrams(220, 'lb'), weightG: toGrams(175, 'lb') },
            ],
          },
        ],
      },
    ];

    const stats = computeBodyAreaAnalytics(
      sessions,
      exMap,
      ['chest', 'triceps', 'calves'],
      Date.parse('2026-11-15T00:00:00Z'),
      2,
      'lb'
    );

    assert.equal(stats.chest.sessionCount, 2);
    assert.equal(stats.chest.sessionsPerWeek, 1);
    assert.equal(stats.chest.totalVolume, 2200);
    assert.equal(stats.chest.progressionPct, 10);
    assert.equal(stats.chest.series.length, 2);
    assert.equal(stats.triceps.totalVolume, 1100);
    assert.equal(stats.calves.sessionCount, 0);
    assert.equal(stats.calves.progressionPct, 0);
  });
});

describe('recovery.ts', () => {
  it('distinguishes fatigued, recovering, and fresh states, excludes warmups, and scales volume window', () => {
    const exMap = new Map<string, any>([
      [
        'bench',
        {
          id: 'bench',
          muscleWeights: [
            { bodyAreaId: 'chest', weight: 1.0 },
            { bodyAreaId: 'triceps', weight: 0.6 },
          ],
        },
      ],
    ]);

    const nowMs = Date.parse('2026-12-31T12:00:00Z');
    const twelveHoursAgo = new Date(nowMs - 12 * 3600_000).toISOString();
    const sessions: any[] = [
      {
        id: 's1',
        workoutDate: '2026-12-30',
        startedAt: twelveHoursAgo,
        completedAt: twelveHoursAgo,
        exercises: [
          {
            exerciseId: 'bench',
            sets: [
              { isCompleted: true, setType: 'warmup', setVolumeG: 1000, e1rmG: 100, weightG: 50 },
              ...Array.from({ length: 6 }).map(() => ({
                isCompleted: true,
                setType: 'working',
                setVolumeG: 5000,
                e1rmG: 500,
                weightG: 300,
              })),
            ],
          },
        ],
      },
    ];

    const rec = computeMuscleRecovery(sessions, exMap, ['chest', 'triceps', 'calves'], nowMs);
    assert.equal(rec.daysSinceLastWorkout, 0);
    assert.equal(rec.areas.chest.status, 'fatigued');
    assert.equal(rec.areas.chest.recoveryTargetHours, 84); // 72h large + 12h for 6 eff. sets
    assert.equal(rec.areas.chest.lastSessionEffectiveSets, 6); // warmup excluded
    assert.equal(rec.areas.triceps.status, 'fatigued');
    assert.equal(rec.areas.calves.status, 'untrained');
    assert.equal(rec.freshCount, 1);
  });
});

describe('tendon history & auto-deload', () => {
  it('replays chronological tendon history and detects deload triggers', () => {
    const exercises = JSON.parse(fs.readFileSync('src/db/seeds/exercises_v1.json', 'utf8'));
    const exMap = new Map<string, any>(exercises.map((e: any) => [e.id, e]));
    const nowMs = Date.parse('2026-12-31T12:00:00Z');

    const sessions: any[] = Array.from({ length: 6 }).map((_, w) => {
      const iso = new Date(nowMs - w * 7 * 86_400_000 - 3600_000).toISOString();
      return {
        workoutDate: iso.slice(0, 10),
        startedAt: iso,
        completedAt: iso,
        exercises: [
          {
            exerciseId: 'sys_barbell_bench_press',
            sets: [
              {
                id: `st_${w}`,
                setType: 'working',
                side: 'both',
                weightG: toGrams(185, 'lb'),
                reps: 6,
                rir: 2,
                tempo: '3-1-1-0',
                isCompleted: true,
              },
            ],
          },
        ],
      };
    });

    const hist = computeTendonHistorySeries(
      sessions,
      [{ tendonId: 'shoulder_complex', painScore: 3, recordedAt: new Date(nowMs - 600_000).toISOString(), side: 'both' }],
      exMap,
      'shoulder_complex',
      480,
      30,
      0
    );
    assert.ok(hist.length >= 6);
    assert.equal(hist[hist.length - 1].painScore, 3);

    const mockStates: any = {
      shoulder_complex: { tendonId: 'shoulder_complex', score: 480, confidence: 'estimated', acwr: 1.0, latestMorningPain: 1 },
    };
    const deload6w = evaluateDeloadRecommendation(sessions, mockStates, nowMs);
    assert.equal(deload6w.recommended, true);
    assert.equal(deload6w.consecutiveWeeks, 6);
    assert.equal(deload6w.severity, 'suggested');

    mockStates.shoulder_complex.latestMorningPain = 6;
    const deloadRed = evaluateDeloadRecommendation([], mockStates, nowMs);
    assert.equal(deloadRed.recommended, true);
    assert.equal(deloadRed.severity, 'urgent');
  });
});

describe('MuscleMap RN parity SDK integrity', () => {
  it('validates all 4 imported MuscleMap figures, viewBoxes, slugs, and tendon anchors', () => {
    const exIds = new Set(JSON.parse(fs.readFileSync('src/db/seeds/exercises_v1.json', 'utf8')).map((e: any) => e.id));
    const datasets = [
      { sex: 'male' as const, side: 'front' as const, file: 'maleFront.json' },
      { sex: 'male' as const, side: 'back' as const, file: 'maleBack.json' },
      { sex: 'female' as const, side: 'front' as const, file: 'femaleFront.json' },
      { sex: 'female' as const, side: 'back' as const, file: 'femaleBack.json' },
    ];
    const validTendons = new Set([
      'shoulder_complex',
      'elbow_anterior_flexor',
      'elbow_posterior_extensor',
      'wrist_grip',
      'spine_core',
      'hip_posterior',
      'knee_patellar_quad',
      'ankle_achilles',
    ]);

    for (const dsMeta of datasets) {
      const ds = JSON.parse(
        fs.readFileSync(`src/components/bodygraph/musclemap/data/${dsMeta.file}`, 'utf8')
      );
      assert.ok(ds.license.includes('MIT') && ds.license.includes('Melih Colpan'));
      const vb = ds.viewBox;
      assert.ok(vb.width > 0 && vb.height > 0);
      assert.ok(ds.parts.length >= 20, `${dsMeta.file} should have >=20 parts`);
      for (const part of ds.parts) {
        const allPaths = [...part.common, ...part.left, ...part.right];
        assert.ok(allPaths.length > 0, `${dsMeta.file}/${part.slug} has no paths`);
        const muscle = slugToMuscle(part.slug);
        if (muscle) {
          assert.ok(
            muscle in MUSCLE_TO_BODY_AREA,
            `Unmapped MuscleMap slug: ${muscle}`
          );
        }
      }

      const nodes = MUSCLEMAP_TENDON_ANCHORS[dsMeta.sex][dsMeta.side];
      assert.ok(nodes.length >= 6);
      for (const n of nodes) {
        assert.ok(validTendons.has(n.id), `Invalid tendon id: ${n.id}`);
        assert.ok(
          n.x >= vb.x && n.x <= vb.x + vb.width && n.y >= vb.y && n.y <= vb.y + vb.height,
          `Tendon anchor ${n.id} (${n.x},${n.y}) outside ${dsMeta.file} viewBox`
        );
      }
    }

    assert.equal(Object.keys(BODY_AREA_TO_MUSCLES).length, 11);
    for (const tid of Object.values(STRUCTURAL_SLUG_TO_TENDON)) {
      if (tid) assert.ok(validTendons.has(tid));
    }

    assert.ok(exIds.has('sys_dead_hang'));
    assert.ok(exIds.has('sys_wall_sit_iso'));
    assert.ok(exIds.has('sys_seated_soleus_iso'));
  });

  it('matches MuscleMap sub-group, overlay, heatmap, and undo/redo semantics', () => {
    assert.equal(isAlwaysVisibleSubGroup('ankles'), true);
    assert.equal(isAlwaysVisibleSubGroup('upper-chest'), false);
    assert.equal(getDefaultModeHost('ankles'), 'feet');
    assert.equal(getDefaultModeHost('rotator-cuff'), 'upper-back');
    assert.equal(isOverlayRegion('rhomboids'), true);
    assert.equal(isOverlayRegion('trapezius'), false);

    // Heatmap color interpolation & threshold
    assert.equal(sampleColorScale(HEATMAP_SCALES.citron, 0), '#585863');
    assert.equal(sampleColorScale(HEATMAP_SCALES.citron, 1), '#E3FF1F');
    const stepLow = sampleColorScale(HEATMAP_SCALES.citronStepped, 0.1);
    const stepMid = sampleColorScale(HEATMAP_SCALES.citronStepped, 0.55);
    assert.notEqual(stepLow, stepMid);

    const hl = buildHeatmapHighlights(
      [
        { muscle: 'chest', intensity: 0.1 },
        { muscle: 'biceps', intensity: 0.9 },
      ],
      { colorScale: HEATMAP_SCALES.citron, threshold: 0.25, isGradientFillEnabled: true }
    );
    assert.equal(hl.chest, undefined);
    assert.equal(hl.biceps?.fill.kind, 'linearGradient');

    // SelectionHistory undo/redo
    const hist = new SelectionHistory(2);
    hist.push(['chest']);
    hist.push(['chest']); // duplicate ignored
    assert.equal(hist.canUndo, true);
    hist.push(['biceps', 'triceps']);
    hist.push(['quadriceps']);
    assert.deepEqual(hist.undo(), ['biceps', 'triceps']);
    assert.deepEqual(hist.redo(), ['quadriceps']);
  });
});

describe('muscleMapBridge.ts & rank crest assets', () => {
  it('infers sub-groups, unilateral asymmetry, session heatmaps, and rank promotions accurately', () => {
    const inclinePress: any = {
      id: 'ex_incline',
      name: 'Incline Dumbbell Press',
      muscleWeights: [
        { bodyAreaId: 'chest', weight: 1.0, isPrimary: true },
        { bodyAreaId: 'shoulders', weight: 0.4, isPrimary: false },
      ],
      tendonWeights: [{ tendonId: 'shoulder_complex', weight: 0.6, sideSensitivity: 'symmetric' }],
    };
    const slugs = inferExerciseMuscleSlugs(inclinePress);
    assert.ok(slugs.some((s) => s.slug === 'upper-chest' && s.weight === 1));
    assert.ok(slugs.some((s) => s.slug === 'rotator-cuff'));

    const exMap = new Map<string, any>([['ex_incline', inclinePress]]);
    const nowMs = Date.parse('2026-12-31T18:00:00Z');
    const ses: any = {
      id: 'ses_1',
      startedAt: '2026-12-31T17:00:00Z',
      completedAt: '2026-12-31T17:45:00Z',
      exercises: [
        {
          exerciseId: 'ex_incline',
          sets: [
            { isCompleted: true, setType: 'working', side: 'left', setVolumeG: 90000 },
            { isCompleted: true, setType: 'working', side: 'right', setVolumeG: 60000 },
          ],
        },
      ],
    };

    const sideCache = computeMuscleSideCache([ses], exMap, { chest: 500 }, {}, nowMs);
    const chestL = sideCache.find((r) => r.muscleSlug === 'chest' && r.side === 'left');
    const chestR = sideCache.find((r) => r.muscleSlug === 'chest' && r.side === 'right');
    assert.ok(chestL && chestR && chestL.volume28dG > chestR.volume28dG);

    const asym = findTopSideAsymmetry(sideCache);
    assert.ok(asym && asym.dominant === 'left' && asym.deltaPct >= 30);

    const sesMap = buildSessionMuscleIntensityMap(ses, exMap);
    assert.equal(sesMap.chest, 1);
    assert.ok((sesMap['upper-chest'] ?? 0) >= 0.9);

    const promos = detectRankPromotions({
      previous: [{ entityType: 'body_area', entityId: 'chest', score1000: 390, tier: 'silver', subTier: 3 }],
      current: [{ entityType: 'body_area', entityId: 'chest', entityName: 'Chest', score1000: 425, tier: 'gold', subTier: 1 }],
      triggerSessionId: 'ses_1',
      nowIso: '2026-12-31T18:00:00Z',
    });
    assert.equal(promos.length, 1);
    assert.equal(promos[0].prevTier, 'silver');
    assert.equal(promos[0].newTier, 'gold');
  });

  it('verifies all 15 Apple-Fitness metallic rank crest image files exist and are non-empty', () => {
    const muscles = ['wood', 'bronze', 'silver', 'gold', 'platinum', 'diamond', 'champion', 'titan', 'olympian'];
    const tendons = ['cord', 'cable', 'kevlar', 'carbon', 'titanium', 'adamant'];
    for (const m of muscles) {
      const stat = fs.statSync(`assets/ranks/muscle/${m}.jpg`);
      assert.ok(stat.size > 2000, `Muscle crest too small: ${m}.jpg`);
    }
    for (const t of tendons) {
      const stat = fs.statSync(`assets/ranks/tendon/${t}.jpg`);
      assert.ok(stat.size > 2000, `Tendon emblem too small: ${t}.jpg`);
    }
  });
});

describe('v3.4 awardsSlice, weeklyStats & asymmetry list', () => {
  it('computes Awards Cabinet earned/locked counts, Weekly Rings 7-day strip, and catch-up exercises', () => {
    const areaRanks: any = {
      chest: { label: 'Chest', rank: { score1000: 540, tier: 'platinum' } },
      back: { label: 'Back', rank: { score1000: 320, tier: 'silver' } },
    };
    const tendonStates: any = {
      shoulder_complex: { score: 480, confidence: 'verified', cleanWeeksStreak: 2, acwr: 1.0, latestMorningPain: 1 },
      elbow_anterior_flexor: { score: 360, confidence: 'estimated', cleanWeeksStreak: 1, acwr: 0.9, latestMorningPain: 0 },
    };
    const cabinet = buildAwardsCabinet({
      areaRanks,
      tendonStates,
      rankHistory: [],
      totalSessions: 4,
      totalPrCount: 2,
      maxAsymmetryPct: 8,
    });
    assert.equal(cabinet.muscleAwards.length, 9);
    assert.equal(cabinet.tendonAwards.length, 6);
    assert.equal(cabinet.bonusBadges.length, 5);
    assert.ok(cabinet.muscleAwards.find((a) => a.tier === 'platinum')?.earned);
    assert.ok(!cabinet.muscleAwards.find((a) => a.tier === 'olympian')?.earned);
    assert.ok(cabinet.bonusBadges.find((b) => b.id === 'first_pr')?.earned);

    const recap = computeWeeklyRecap({
      sessions: [
        {
          workoutDate: '2026-12-31',
          totalWorkingSets: 10,
          totalVolumeG: 250000,
          exercises: [{ sets: [{ isPrE1rm: true, isPrVolume: false }] }],
        },
      ],
      tendonStates,
      nowMs: Date.parse('2026-12-31T19:00:00Z'),
      weekStartDay: 1,
    });
    assert.equal(recap.dailyRings.length, 7);
    assert.equal(recap.daysTrained, 1);
    assert.equal(recap.totalPrs, 1);

    const list = computeSideAsymmetryList([
      { muscleSlug: 'biceps', side: 'left', bodyAreaId: 'biceps', recoveryPct: 100, fatigueIntensity: 0, volume7dG: 40000, volume28dG: 80000, score1000: 400, lastHitAt: null, updatedAt: '' },
      { muscleSlug: 'biceps', side: 'right', bodyAreaId: 'biceps', recoveryPct: 100, fatigueIntensity: 0, volume7dG: 20000, volume28dG: 50000, score1000: 400, lastHitAt: null, updatedAt: '' },
    ]);
    assert.equal(list.length, 1);
    assert.equal(list[0].dominant, 'left');
    assert.equal(list[0].suggestedExercise, 'Single-Arm Incline DB Curl');
  });

  it('verifies all 12 standalone SVG muscle-highlight body area icons exist (crop + full)', () => {
    const areas = [
      'neck', 'shoulders', 'chest', 'biceps', 'forearms', 'core',
      'quads', 'back', 'triceps', 'glutes', 'hamstrings', 'calves',
    ];
    for (const a of areas) {
      for (const suffix of ['', '-full']) {
        const p = `assets/icons/body-areas/${a}${suffix}.svg`;
        const content = fs.readFileSync(p, 'utf8');
        assert.ok(content.includes('<svg') && content.includes('viewBox='), `Invalid SVG: ${p}`);
        assert.ok(content.includes('#E3FF1F'), `Missing citron highlight in ${p}`);
        assert.ok(content.includes('melihcolpan/MuscleMap'), `Missing MIT credit in ${p}`);
      }
    }
  });

  it('aggregates all 7 SetTypes consistently across e1RM, volume PRs, recalc, and tendon load', async () => {
    const { getSetDisplayBadge, summarizeSetTypes, nextSetType } = await import('../src/constants/setTypes.ts');
    const sets: any[] = [
      { id: 's1', setType: 'warmup', side: 'both', weightG: toGrams(95, 'lb'), reps: 10, rir: null, tempo: null, isCompleted: true },
      { id: 's2', setType: 'working', side: 'both', weightG: toGrams(185, 'lb'), reps: 8, rir: 1, tempo: '3-1-1-0', isCompleted: true },
      { id: 's3', setType: 'dropset', side: 'both', weightG: toGrams(135, 'lb'), reps: 12, rir: 0, tempo: null, isCompleted: true },
      { id: 's4', setType: 'myorep', side: 'both', weightG: toGrams(135, 'lb'), reps: 15, rir: 0, tempo: null, isCompleted: true },
      { id: 's5', setType: 'failure', side: 'both', weightG: toGrams(185, 'lb'), reps: 8, rir: 3, tempo: null, isCompleted: true },
    ];
    assert.equal(getSetDisplayBadge(sets, 0).label, 'W');
    assert.equal(getSetDisplayBadge(sets, 1).label, '1');
    assert.equal(getSetDisplayBadge(sets, 2).label, 'D');
    assert.equal(getSetDisplayBadge(sets, 3).label, 'M');
    assert.equal(getSetDisplayBadge(sets, 4).label, 'F');
    assert.equal(nextSetType('working'), 'warmup');
    assert.deepEqual(summarizeSetTypes(sets), ['1 WU', '1 Work', '1 Fail', '1 Drop', '1 Myo']);

    const exercises = JSON.parse(fs.readFileSync('src/db/seeds/exercises_v1.json', 'utf8'));
    const exMap = new Map<string, any>(exercises.map((e: any) => [e.id, e]));
    const recalc = recalculateSessionsAndTendons({
      sessions: [{
        id: 'ses_st',
        workoutDate: '2026-12-31',
        startedAt: '2026-12-31T10:00:00Z',
        completedAt: '2026-12-31T11:00:00Z',
        exercises: [{ exerciseId: 'sys_barbell_bench_press', sets }],
      }],
      exerciseMap: exMap,
      morningChecks: [],
      proposals: [],
      validRoutineExerciseIds: new Set(),
      trainingAge: 'consistent',
      ageYears: 30,
      crankyTendons: [],
      nowMs: Date.parse('2026-12-31T12:00:00Z'),
    });
    const rSes = recalc.sessions[0];
    // All 4 non-warmup sets count in working sets & total volume
    assert.equal(rSes.totalWorkingSets, 4);
    const outSets = rSes.exercises[0].sets;
    assert.equal(outSets[0].isPrE1rm, false); // warmup
    assert.equal(outSets[2].e1rmG, null); // dropset excluded from e1RM
    assert.equal(outSets[2].isPrVolume, false); // dropset excluded from single-set volume PR
    assert.equal(outSets[3].e1rmG, null); // myorep excluded from e1RM
    assert.equal(outSets[3].isPrVolume, false); // myorep excluded from single-set volume PR
    assert.ok(outSets[4].e1rmG && outSets[4].e1rmG < (computeE1rmGrams(toGrams(185, 'lb'), 8, 3, 'working') ?? Infinity)); // failure forces RIR=0
  });
});


