// Repeatable seed builder: transforms public-domain yuhonas/free-exercise-db (Unlicense)
// into Sinew v3.0 curated + mapped SQLite seed JSON files under src/db/seeds/.

import fs from 'node:fs';
import path from 'node:path';

const INPUT_PATH = process.argv[2] || '/tmp/free-exercise-db.json';
const OUT_DIR = path.resolve('src/db/seeds');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CATALOG_VERSION = 1;
const LB_G = 453.59237;
const lbToG = (lb) => Math.round(lb * LB_G);

const rawExercises = JSON.parse(fs.readFileSync(INPUT_PATH, 'utf8'));

// 1. 8 Structural Tendon / Joint Anchors
const TENDON_ANCHORS = [
  {
    id: 'shoulder_complex',
    displayName: 'Shoulder Complex',
    anatomicalNote: 'Rotator cuff, long-head biceps tendon (LHBT), & pec tendon',
    benchmarkExerciseId: 'sys_active_scapular_hang',
    benchmarkSourceType: 'bw_coaching_benchmark',
    defaultCooldownHours: 36,
  },
  {
    id: 'elbow_anterior_flexor',
    displayName: 'Anterior Elbow & Flexors',
    anatomicalNote: 'Distal biceps tendon & common flexor origin (golfer’s elbow)',
    benchmarkExerciseId: 'sys_hammer_iso_hold_90',
    benchmarkSourceType: 'bw_coaching_benchmark',
    defaultCooldownHours: 36,
  },
  {
    id: 'elbow_posterior_extensor',
    displayName: 'Posterior Elbow & Extensors',
    anatomicalNote: 'Distal triceps tendon & common extensor origin (tennis elbow)',
    benchmarkExerciseId: 'sys_eccentric_wrist_extension',
    benchmarkSourceType: 'bw_coaching_benchmark',
    defaultCooldownHours: 36,
  },
  {
    id: 'wrist_grip',
    displayName: 'Wrists & Grip',
    anatomicalNote: 'Finger flexor tendons & forearm endurance',
    benchmarkExerciseId: 'sys_dead_hang',
    benchmarkSourceType: 'clinical_norm',
    defaultCooldownHours: 36,
  },
  {
    id: 'spine_core',
    displayName: 'Spine & Core',
    anatomicalNote: 'Thoracic mobility, lumbar stability, & trunk bracing',
    benchmarkExerciseId: 'sys_deep_squat_hold',
    benchmarkSourceType: 'bw_coaching_benchmark',
    defaultCooldownHours: 24,
  },
  {
    id: 'hip_posterior',
    displayName: 'Hips & Posterior Chain',
    anatomicalNote: 'Proximal hamstring tendon & hip capsule',
    benchmarkExerciseId: 'sys_deep_squat_hold',
    benchmarkSourceType: 'bw_coaching_benchmark',
    defaultCooldownHours: 36,
  },
  {
    id: 'knee_patellar_quad',
    displayName: 'Knees & Quads',
    anatomicalNote: 'Patellar tendon & quadriceps tendon',
    benchmarkExerciseId: 'sys_wall_sit_iso',
    benchmarkSourceType: 'bw_coaching_benchmark',
    defaultCooldownHours: 48,
  },
  {
    id: 'ankle_achilles',
    displayName: 'Ankles & Achilles',
    anatomicalNote: 'Achilles tendon, soleus, & ankle dorsiflexion',
    benchmarkExerciseId: 'sys_single_leg_calf_raise_hret',
    benchmarkSourceType: 'clinical_norm',
    defaultCooldownHours: 48,
  },
];

// 2. Curated flagship exercises (mappingConfidence = 'curated', full tendon impact = 1.0x)
//    Includes explicit biceps LHBT vs distal elbow differentiation!
const CURATED_EXERCISES = [
  {
    id: 'sys_barbell_bench_press',
    name: 'Barbell Bench Press',
    aliases: ['bench', 'flat bench', 'bb bench'],
    equipment: 'barbell',
    movementPattern: 'horizontal_push',
    loadMode: 'barbell_total',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 180,
    isCompound: true,
    stressType: 'dynamic',
    tendonMultiplier: 1.05,
    instructions: 'Retract scapulae, plant feet, lower controlled to mid-chest, press vertically.',
    muscles: [
      { bodyAreaId: 'chest', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'triceps', weight: 0.55, isPrimary: false },
      { bodyAreaId: 'shoulders', weight: 0.45, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'shoulder_complex', weight: 0.9, sideSensitivity: 'symmetric', note: 'Anterior capsule & pec insertion' },
      { tendonId: 'elbow_posterior_extensor', weight: 0.5, sideSensitivity: 'symmetric', note: 'Triceps lockout torque' },
      { tendonId: 'wrist_grip', weight: 0.25, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.55, 0.78, 1.05, 1.38, 1.72], female: [0.28, 0.42, 0.62, 0.85, 1.12], source: 'population_norm' },
  },
  {
    id: 'sys_incline_db_bench_press',
    name: 'Incline Dumbbell Bench Press',
    aliases: ['incline db press', 'incline dumbbell press'],
    equipment: 'dumbbell',
    movementPattern: 'horizontal_push',
    loadMode: 'dumbbell_per_hand',
    volumeMultiplier: 2,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 120,
    isCompound: true,
    stressType: 'long_length_tensile',
    tendonMultiplier: 1.05,
    instructions: 'Set bench 30°. Log weight of one dumbbell; volume counts both arms automatically.',
    muscles: [
      { bodyAreaId: 'chest', weight: 0.95, isPrimary: true },
      { bodyAreaId: 'shoulders', weight: 0.6, isPrimary: false },
      { bodyAreaId: 'triceps', weight: 0.45, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'shoulder_complex', weight: 0.95, sideSensitivity: 'symmetric', note: 'Deep bottom stretch loads anterior cuff' },
      { tendonId: 'elbow_posterior_extensor', weight: 0.45, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.2, 0.3, 0.42, 0.55, 0.68], female: [0.1, 0.17, 0.25, 0.35, 0.46], source: 'bw_parametric' },
  },
  {
    id: 'sys_barbell_overhead_press',
    name: 'Barbell Overhead Press',
    aliases: ['ohp', 'shoulder press', 'strict press', 'military press'],
    equipment: 'barbell',
    movementPattern: 'vertical_push',
    loadMode: 'barbell_total',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 150,
    isCompound: true,
    stressType: 'compressive',
    tendonMultiplier: 1.0,
    instructions: 'Brace glutes & ribs, press bar overhead keeping forearms stacked over elbows.',
    muscles: [
      { bodyAreaId: 'shoulders', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'triceps', weight: 0.6, isPrimary: false },
      { bodyAreaId: 'core', weight: 0.4, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'shoulder_complex', weight: 0.95, sideSensitivity: 'symmetric' },
      { tendonId: 'elbow_posterior_extensor', weight: 0.5, sideSensitivity: 'symmetric' },
      { tendonId: 'spine_core', weight: 0.45, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.35, 0.48, 0.68, 0.88, 1.12], female: [0.2, 0.3, 0.44, 0.6, 0.78], source: 'population_norm' },
  },
  {
    id: 'sys_barbell_back_squat',
    name: 'Barbell Back Squat',
    aliases: ['squat', 'back squat', 'high bar squat', 'low bar squat'],
    equipment: 'barbell',
    movementPattern: 'squat',
    loadMode: 'barbell_total',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 180,
    isCompound: true,
    stressType: 'dynamic',
    tendonMultiplier: 1.1,
    instructions: 'Brace trunk 360°, squat to comfortable full depth with knees tracking over toes.',
    muscles: [
      { bodyAreaId: 'quads', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'glutes', weight: 0.8, isPrimary: true },
      { bodyAreaId: 'hamstrings', weight: 0.4, isPrimary: false },
      { bodyAreaId: 'core', weight: 0.5, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'knee_patellar_quad', weight: 1.0, sideSensitivity: 'symmetric', note: 'Peak patellar tendon load at bottom' },
      { tendonId: 'hip_posterior', weight: 0.65, sideSensitivity: 'symmetric' },
      { tendonId: 'spine_core', weight: 0.75, sideSensitivity: 'symmetric' },
      { tendonId: 'ankle_achilles', weight: 0.35, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.75, 1.05, 1.45, 1.88, 2.35], female: [0.5, 0.75, 1.08, 1.42, 1.8], source: 'population_norm' },
  },
  {
    id: 'sys_conventional_deadlift',
    name: 'Conventional Deadlift',
    aliases: ['deadlift', 'bb deadlift', 'dl'],
    equipment: 'barbell',
    movementPattern: 'hinge',
    loadMode: 'barbell_total',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(10),
    defaultRestSec: 180,
    isCompound: true,
    stressType: 'shear',
    tendonMultiplier: 1.15,
    instructions: 'Wedge hips, keep lats tight and bar close. Note: mixed grip spikes distal biceps load on supinated arm.',
    muscles: [
      { bodyAreaId: 'hamstrings', weight: 0.9, isPrimary: true },
      { bodyAreaId: 'glutes', weight: 0.9, isPrimary: true },
      { bodyAreaId: 'back', weight: 0.8, isPrimary: true },
      { bodyAreaId: 'forearms', weight: 0.55, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'hip_posterior', weight: 0.95, sideSensitivity: 'symmetric' },
      { tendonId: 'spine_core', weight: 0.95, sideSensitivity: 'symmetric' },
      { tendonId: 'wrist_grip', weight: 0.85, sideSensitivity: 'symmetric' },
      { tendonId: 'elbow_anterior_flexor', weight: 0.45, sideSensitivity: 'mixed_grip_supinated', note: 'High distal biceps risk if mixed-grip' },
    ],
    curve: { male: [0.95, 1.32, 1.78, 2.28, 2.85], female: [0.65, 0.95, 1.32, 1.72, 2.18], source: 'population_norm' },
  },
  {
    id: 'sys_romanian_deadlift',
    name: 'Romanian Deadlift (RDL)',
    aliases: ['rdl', 'stiff leg deadlift', 'hip hinge'],
    equipment: 'barbell',
    movementPattern: 'hinge',
    loadMode: 'barbell_total',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 120,
    isCompound: true,
    stressType: 'long_length_tensile',
    tendonMultiplier: 1.15,
    instructions: 'Soft knee bend, push hips back slowly (3s eccentric) until deep hamstring stretch.',
    muscles: [
      { bodyAreaId: 'hamstrings', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'glutes', weight: 0.8, isPrimary: true },
      { bodyAreaId: 'back', weight: 0.45, isPrimary: false },
      { bodyAreaId: 'forearms', weight: 0.45, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'hip_posterior', weight: 1.0, sideSensitivity: 'symmetric', note: 'Proximal hamstring tensile load' },
      { tendonId: 'spine_core', weight: 0.7, sideSensitivity: 'symmetric' },
      { tendonId: 'wrist_grip', weight: 0.6, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.65, 0.92, 1.25, 1.62, 2.02], female: [0.45, 0.68, 0.95, 1.25, 1.6], source: 'bw_parametric' },
  },
  {
    id: 'sys_pull_up',
    name: 'Pull-Up',
    aliases: ['pullup', 'bodyweight pullup', 'weighted pullup'],
    equipment: 'bodyweight',
    movementPattern: 'vertical_pull',
    loadMode: 'bodyweight_plus',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0.95,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 150,
    isCompound: true,
    stressType: 'dynamic',
    tendonMultiplier: 1.05,
    instructions: 'Full hang to chin over bar. Enter 0 for bodyweight or added belt weight.',
    muscles: [
      { bodyAreaId: 'back', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'biceps', weight: 0.6, isPrimary: false },
      { bodyAreaId: 'forearms', weight: 0.55, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'elbow_anterior_flexor', weight: 0.75, sideSensitivity: 'symmetric' },
      { tendonId: 'wrist_grip', weight: 0.85, sideSensitivity: 'symmetric' },
      { tendonId: 'shoulder_complex', weight: 0.6, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.85, 1.0, 1.18, 1.4, 1.68], female: [0.6, 0.78, 0.98, 1.18, 1.42], source: 'population_norm' },
  },
  {
    id: 'sys_barbell_row',
    name: 'Barbell Bent-Over Row',
    aliases: ['bb row', 'bent row', 'pendlay row'],
    equipment: 'barbell',
    movementPattern: 'horizontal_pull',
    loadMode: 'barbell_total',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 120,
    isCompound: true,
    stressType: 'dynamic',
    tendonMultiplier: 0.95,
    instructions: 'Hinge ~45°, pull elbows to hips without jerking lumbar spine.',
    muscles: [
      { bodyAreaId: 'back', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'biceps', weight: 0.5, isPrimary: false },
      { bodyAreaId: 'shoulders', weight: 0.35, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'elbow_anterior_flexor', weight: 0.6, sideSensitivity: 'symmetric' },
      { tendonId: 'wrist_grip', weight: 0.6, sideSensitivity: 'symmetric' },
      { tendonId: 'spine_core', weight: 0.65, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.48, 0.68, 0.92, 1.18, 1.48], female: [0.28, 0.42, 0.6, 0.8, 1.05], source: 'population_norm' },
  },
  {
    id: 'sys_bulgarian_split_squat',
    name: 'Bulgarian Split Squat (DB)',
    aliases: ['bss', 'rear foot elevated split squat', 'split squat'],
    equipment: 'dumbbell',
    movementPattern: 'squat',
    loadMode: 'dumbbell_per_hand',
    volumeMultiplier: 2,
    isUnilateral: true,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 90,
    isCompound: true,
    stressType: 'long_length_tensile',
    tendonMultiplier: 1.1,
    instructions: 'Control descent. Optionally toggle Split L/R to track each leg independently.',
    muscles: [
      { bodyAreaId: 'quads', weight: 0.95, isPrimary: true },
      { bodyAreaId: 'glutes', weight: 0.85, isPrimary: true },
      { bodyAreaId: 'hamstrings', weight: 0.35, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'knee_patellar_quad', weight: 0.9, sideSensitivity: 'unilateral' },
      { tendonId: 'hip_posterior', weight: 0.6, sideSensitivity: 'unilateral' },
      { tendonId: 'ankle_achilles', weight: 0.4, sideSensitivity: 'unilateral' },
    ],
    curve: { male: [0.16, 0.25, 0.36, 0.5, 0.65], female: [0.1, 0.17, 0.26, 0.38, 0.5], source: 'bw_parametric' },
  },
  // BICEPS GRAY-AREA EXEMPLARS (Explicitly separated LHBT vs Distal Elbow!)
  {
    id: 'sys_preacher_curl_ez',
    name: 'EZ-Bar Preacher Curl',
    aliases: ['preacher curl', 'scott curl'],
    equipment: 'ez_bar',
    movementPattern: 'isolation',
    loadMode: 'barbell_total',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 90,
    isCompound: false,
    stressType: 'long_length_tensile',
    tendonMultiplier: 1.25,
    instructions: 'High stretch load on distal biceps tendon at bottom. Avoid snapping elbow straight.',
    muscles: [
      { bodyAreaId: 'biceps', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'forearms', weight: 0.25, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'elbow_anterior_flexor', weight: 1.0, sideSensitivity: 'symmetric', note: 'Peak distal biceps stretch torque at elbow' },
      { tendonId: 'shoulder_complex', weight: 0.1, sideSensitivity: 'symmetric', note: 'Minimal LHBT stress (arm in front)' },
      { tendonId: 'wrist_grip', weight: 0.3, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.22, 0.32, 0.44, 0.58, 0.72], female: [0.12, 0.18, 0.26, 0.36, 0.46], source: 'bw_parametric' },
  },
  {
    id: 'sys_incline_db_curl',
    name: 'Incline Dumbbell Curl',
    aliases: ['incline curl', 'incline biceps curl'],
    equipment: 'dumbbell',
    movementPattern: 'isolation',
    loadMode: 'dumbbell_per_hand',
    volumeMultiplier: 2,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 90,
    isCompound: false,
    stressType: 'long_length_tensile',
    tendonMultiplier: 1.15,
    instructions: 'Arm sits behind torso — targets both long head biceps tendon (shoulder) and elbow.',
    muscles: [
      { bodyAreaId: 'biceps', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'forearms', weight: 0.2, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'shoulder_complex', weight: 0.75, sideSensitivity: 'symmetric', note: 'High LHBT stretch at anterior shoulder' },
      { tendonId: 'elbow_anterior_flexor', weight: 0.65, sideSensitivity: 'symmetric', note: 'Distal biceps elbow load' },
      { tendonId: 'wrist_grip', weight: 0.25, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.1, 0.15, 0.22, 0.3, 0.38], female: [0.06, 0.09, 0.14, 0.2, 0.26], source: 'bw_parametric' },
  },
  {
    id: 'sys_db_hammer_curl',
    name: 'Dumbbell Hammer Curl',
    aliases: ['hammer curl', 'neutral curl'],
    equipment: 'dumbbell',
    movementPattern: 'isolation',
    loadMode: 'dumbbell_per_hand',
    volumeMultiplier: 2,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 75,
    isCompound: false,
    stressType: 'dynamic',
    tendonMultiplier: 0.85,
    instructions: 'Neutral grip shifts load toward brachioradialis — friendlier on irritated distal biceps.',
    muscles: [
      { bodyAreaId: 'biceps', weight: 0.85, isPrimary: true },
      { bodyAreaId: 'forearms', weight: 0.6, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'elbow_anterior_flexor', weight: 0.55, sideSensitivity: 'symmetric', note: 'Lower distal twist torque than supinated curls' },
      { tendonId: 'wrist_grip', weight: 0.45, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.12, 0.18, 0.26, 0.36, 0.46], female: [0.07, 0.11, 0.16, 0.23, 0.3], source: 'bw_parametric' },
  },
  // TENDON BENCHMARKS & LONGEVITY ARMOR (Curated Isometrics & Eccentrics)
  {
    id: 'sys_single_leg_calf_raise_hret',
    name: 'Single-Leg Calf Raise (HRET)',
    aliases: ['calf raise', 'heel rise', 'achilles test', 'hret'],
    equipment: 'bodyweight',
    movementPattern: 'isolation',
    loadMode: 'bodyweight_plus',
    volumeMultiplier: 2,
    isUnilateral: true,
    bwCoefficient: 1.0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 60,
    isCompound: false,
    stressType: 'eccentric_heavy',
    tendonMultiplier: 1.2,
    instructions: 'Full heel drop to full top height at 2s up / 2s down. Clinical Achilles capacity anchor (~32M / ~27F reps at age 30).',
    muscles: [{ bodyAreaId: 'calves', weight: 1.0, isPrimary: true }],
    tendons: [{ tendonId: 'ankle_achilles', weight: 1.0, sideSensitivity: 'unilateral', note: 'Clinical norm HRET test' }],
    curve: { male: [14, 22, 32, 42, 54], female: [12, 18, 27, 36, 48], source: 'clinical_norm', metric: 'bw_reps', bwScaled: false },
  },
  {
    id: 'sys_wall_sit_iso',
    name: 'Isometric Wall Sit',
    aliases: ['wall sit', 'patellar iso', 'knee hold'],
    equipment: 'bodyweight',
    movementPattern: 'isometric',
    loadMode: 'timed',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 90,
    isCompound: false,
    stressType: 'isometric',
    tendonMultiplier: 1.3,
    instructions: 'Back flat against wall, shins vertical, thighs near parallel. Hold smoothly with nasal breathing.',
    muscles: [
      { bodyAreaId: 'quads', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'glutes', weight: 0.35, isPrimary: false },
    ],
    tendons: [{ tendonId: 'knee_patellar_quad', weight: 1.0, sideSensitivity: 'symmetric', note: 'Analgesic patellar tendon iso' }],
    curve: { male: [25, 45, 75, 115, 165], female: [20, 38, 65, 100, 145], source: 'bw_coaching_benchmark', metric: 'hold_sec', bwScaled: false },
  },
  {
    id: 'sys_dead_hang',
    name: 'Dead Hang',
    aliases: ['bar hang', 'passive hang', 'grip hang'],
    equipment: 'bodyweight',
    movementPattern: 'isometric',
    loadMode: 'timed',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 90,
    isCompound: false,
    stressType: 'isometric',
    tendonMultiplier: 1.25,
    instructions: 'Double-overhand grip, arms straight, shoulders gently supported. Clinical longevity grip anchor.',
    muscles: [
      { bodyAreaId: 'forearms', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'back', weight: 0.3, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'wrist_grip', weight: 1.0, sideSensitivity: 'symmetric', note: 'Primary grip/flexor endurance test' },
      { tendonId: 'shoulder_complex', weight: 0.65, sideSensitivity: 'symmetric', note: 'Decompression & capsule traction' },
      { tendonId: 'elbow_anterior_flexor', weight: 0.35, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [20, 38, 60, 90, 125], female: [12, 26, 45, 72, 105], source: 'clinical_norm', metric: 'hold_sec', bwScaled: false },
  },
  {
    id: 'sys_active_scapular_hang',
    name: 'Active Scapular Hang',
    aliases: ['active hang', 'scapular pull hold'],
    equipment: 'bodyweight',
    movementPattern: 'isometric',
    loadMode: 'timed',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 75,
    isCompound: false,
    stressType: 'isometric',
    tendonMultiplier: 1.2,
    instructions: 'Hang with straight arms while drawing shoulders down away from ears.',
    muscles: [
      { bodyAreaId: 'back', weight: 0.65, isPrimary: true },
      { bodyAreaId: 'shoulders', weight: 0.55, isPrimary: false },
      { bodyAreaId: 'forearms', weight: 0.7, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'shoulder_complex', weight: 0.95, sideSensitivity: 'symmetric' },
      { tendonId: 'wrist_grip', weight: 0.65, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [15, 30, 50, 75, 105], female: [10, 22, 38, 60, 88], source: 'bw_coaching_benchmark', metric: 'hold_sec', bwScaled: false },
  },
  {
    id: 'sys_deep_squat_hold',
    name: 'Heels-Down Deep Squat Hold',
    aliases: ['deep squat', 'resting squat', 'asian squat'],
    equipment: 'bodyweight',
    movementPattern: 'mobility',
    loadMode: 'timed',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 60,
    isCompound: false,
    stressType: 'isometric',
    tendonMultiplier: 0.95,
    instructions: 'Sink into deepest comfortable squat with both heels grounded (hold doorframe lightly if needed).',
    muscles: [
      { bodyAreaId: 'glutes', weight: 0.5, isPrimary: false },
      { bodyAreaId: 'quads', weight: 0.45, isPrimary: false },
      { bodyAreaId: 'core', weight: 0.35, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'hip_posterior', weight: 0.9, sideSensitivity: 'symmetric' },
      { tendonId: 'spine_core', weight: 0.7, sideSensitivity: 'symmetric' },
      { tendonId: 'ankle_achilles', weight: 0.6, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [20, 40, 65, 110, 180], female: [25, 45, 75, 120, 190], source: 'bw_coaching_benchmark', metric: 'hold_sec', bwScaled: false },
  },
  {
    id: 'sys_hammer_iso_hold_90',
    name: 'Neutral-Grip 90° Isometric Hold',
    aliases: ['hammer iso', 'distal biceps iso', 'elbow iso'],
    equipment: 'dumbbell',
    movementPattern: 'isometric',
    loadMode: 'timed',
    volumeMultiplier: 2,
    isUnilateral: true,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 75,
    isCompound: false,
    stressType: 'isometric',
    tendonMultiplier: 1.25,
    instructions: 'Hold dumbbell at 90° elbow angle with neutral wrist for tendon conditioning.',
    muscles: [
      { bodyAreaId: 'biceps', weight: 0.7, isPrimary: true },
      { bodyAreaId: 'forearms', weight: 0.6, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'elbow_anterior_flexor', weight: 1.0, sideSensitivity: 'unilateral' },
      { tendonId: 'wrist_grip', weight: 0.5, sideSensitivity: 'unilateral' },
    ],
    curve: { male: [15, 28, 45, 65, 90], female: [12, 22, 36, 55, 80], source: 'bw_coaching_benchmark', metric: 'hold_sec', bwScaled: false },
  },
  {
    id: 'sys_eccentric_wrist_extension',
    name: 'Slow Eccentric Wrist Extension',
    aliases: ['tyler twist', 'wrist extensor', 'tennis elbow rehab'],
    equipment: 'dumbbell',
    movementPattern: 'isolation',
    loadMode: 'dumbbell_per_hand',
    volumeMultiplier: 2,
    isUnilateral: true,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 60,
    isCompound: false,
    stressType: 'eccentric_heavy',
    tendonMultiplier: 1.25,
    instructions: 'Assist wrist up with opposite hand, lower slowly for 4 seconds. Protects lateral elbow.',
    muscles: [{ bodyAreaId: 'forearms', weight: 1.0, isPrimary: true }],
    tendons: [
      { tendonId: 'elbow_posterior_extensor', weight: 1.0, sideSensitivity: 'unilateral' },
      { tendonId: 'wrist_grip', weight: 0.65, sideSensitivity: 'unilateral' },
    ],
    curve: { male: [0.04, 0.07, 0.11, 0.16, 0.22], female: [0.03, 0.05, 0.08, 0.12, 0.16], source: 'bw_coaching_benchmark' },
  },
  {
    id: 'sys_tibialis_raise',
    name: 'Wall Tibialis Raise',
    aliases: ['tib raise', 'shin raise', 'knees over toes'],
    equipment: 'bodyweight',
    movementPattern: 'isolation',
    loadMode: 'bodyweight_plus',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0.2,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 60,
    isCompound: false,
    stressType: 'eccentric_heavy',
    tendonMultiplier: 1.0,
    instructions: 'Back against wall, heels out 12–18 in, lift toes high and lower smoothly.',
    muscles: [{ bodyAreaId: 'calves', weight: 0.5, isPrimary: true }],
    tendons: [
      { tendonId: 'ankle_achilles', weight: 0.65, sideSensitivity: 'symmetric' },
      { tendonId: 'knee_patellar_quad', weight: 0.55, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [10, 18, 25, 35, 45], female: [10, 18, 25, 35, 45], source: 'bw_coaching_benchmark', metric: 'bw_reps', bwScaled: false },
  },
  {
    id: 'sys_seated_soleus_iso',
    name: 'Seated Bent-Knee Calf Iso Hold',
    aliases: ['soleus iso', 'bent knee calf hold'],
    equipment: 'machine',
    movementPattern: 'isometric',
    loadMode: 'timed',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 75,
    isCompound: false,
    stressType: 'isometric',
    tendonMultiplier: 1.3,
    instructions: 'Knees bent 90°, press balls of feet down firmly and hold midpoint height.',
    muscles: [{ bodyAreaId: 'calves', weight: 1.0, isPrimary: true }],
    tendons: [{ tendonId: 'ankle_achilles', weight: 1.0, sideSensitivity: 'symmetric' }],
    curve: { male: [20, 35, 55, 80, 110], female: [20, 35, 55, 80, 110], source: 'bw_coaching_benchmark', metric: 'hold_sec', bwScaled: false },
  },
  {
    id: 'sys_external_rotation_iso',
    name: 'Cable/Band External Rotation Hold',
    aliases: ['er hold', 'rotator cuff iso'],
    equipment: 'cable',
    movementPattern: 'isometric',
    loadMode: 'timed',
    volumeMultiplier: 2,
    isUnilateral: true,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 60,
    isCompound: false,
    stressType: 'isometric',
    tendonMultiplier: 1.15,
    instructions: 'Elbow pinned to ribs with towel roll, rotate forearm outward and hold steady.',
    muscles: [{ bodyAreaId: 'shoulders', weight: 0.7, isPrimary: true }],
    tendons: [{ tendonId: 'shoulder_complex', weight: 1.0, sideSensitivity: 'unilateral' }],
    curve: { male: [15, 25, 40, 60, 85], female: [15, 25, 40, 60, 85], source: 'bw_coaching_benchmark', metric: 'hold_sec', bwScaled: false },
  },
  {
    id: 'sys_db_lateral_raise',
    name: 'Dumbbell Lateral Raise',
    aliases: ['lat raise', 'side raise', 'lateral raise'],
    equipment: 'dumbbell',
    movementPattern: 'isolation',
    loadMode: 'dumbbell_per_hand',
    volumeMultiplier: 2,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 75,
    isCompound: false,
    stressType: 'dynamic',
    tendonMultiplier: 0.9,
    instructions: 'Lead with elbows slightly forward in scapular plane; control the lower.',
    muscles: [{ bodyAreaId: 'shoulders', weight: 1.0, isPrimary: true }],
    tendons: [{ tendonId: 'shoulder_complex', weight: 0.85, sideSensitivity: 'symmetric' }],
    curve: { male: [0.08, 0.13, 0.19, 0.27, 0.36], female: [0.04, 0.08, 0.12, 0.17, 0.23], source: 'bw_parametric' },
  },
  {
    id: 'sys_rope_tricep_pushdown',
    name: 'Cable Triceps Rope Pushdown',
    aliases: ['tricep pushdown', 'rope pushdown'],
    equipment: 'cable',
    movementPattern: 'isolation',
    loadMode: 'machine_stack',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 75,
    isCompound: false,
    stressType: 'dynamic',
    tendonMultiplier: 0.9,
    instructions: 'Keep elbows quiet beside torso, extend smoothly to full lockout.',
    muscles: [{ bodyAreaId: 'triceps', weight: 1.0, isPrimary: true }],
    tendons: [{ tendonId: 'elbow_posterior_extensor', weight: 0.9, sideSensitivity: 'symmetric' }],
    curve: { male: [0.25, 0.38, 0.55, 0.78, 1.05], female: [0.15, 0.24, 0.36, 0.5, 0.68], source: 'bw_parametric' },
  },
  {
    id: 'sys_lat_pulldown',
    name: 'Lat Pulldown',
    aliases: ['pulldown', 'cable pulldown'],
    equipment: 'cable',
    movementPattern: 'vertical_pull',
    loadMode: 'machine_stack',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 90,
    isCompound: true,
    stressType: 'dynamic',
    tendonMultiplier: 0.9,
    instructions: 'Pull bar smoothly to upper chest, control overhead stretch.',
    muscles: [
      { bodyAreaId: 'back', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'biceps', weight: 0.5, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'shoulder_complex', weight: 0.55, sideSensitivity: 'symmetric' },
      { tendonId: 'elbow_anterior_flexor', weight: 0.55, sideSensitivity: 'symmetric' },
      { tendonId: 'wrist_grip', weight: 0.5, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.45, 0.65, 0.9, 1.18, 1.5], female: [0.3, 0.45, 0.62, 0.85, 1.1], source: 'bw_parametric' },
  },
  {
    id: 'sys_chest_supported_row',
    name: 'Chest-Supported Dumbbell Row',
    aliases: ['supported row', 'incline db row'],
    equipment: 'dumbbell',
    movementPattern: 'horizontal_pull',
    loadMode: 'dumbbell_per_hand',
    volumeMultiplier: 2,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 90,
    isCompound: true,
    stressType: 'dynamic',
    tendonMultiplier: 0.85,
    instructions: 'Chest braced on incline pad removes lumbar shear while loading mid-back cleanly.',
    muscles: [
      { bodyAreaId: 'back', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'biceps', weight: 0.45, isPrimary: false },
      { bodyAreaId: 'shoulders', weight: 0.35, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'elbow_anterior_flexor', weight: 0.55, sideSensitivity: 'symmetric' },
      { tendonId: 'wrist_grip', weight: 0.5, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.18, 0.28, 0.4, 0.55, 0.72], female: [0.1, 0.17, 0.25, 0.36, 0.48], source: 'bw_parametric' },
  },
  {
    id: 'sys_leg_press',
    name: 'Leg Press',
    aliases: ['45 degree leg press', 'sled press'],
    equipment: 'machine',
    movementPattern: 'squat',
    loadMode: 'machine_stack',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(10),
    defaultRestSec: 120,
    isCompound: true,
    stressType: 'compressive',
    tendonMultiplier: 0.9,
    instructions: 'Lower sled until pelvis stays flush on pad; press smoothly without locking knees violently.',
    muscles: [
      { bodyAreaId: 'quads', weight: 1.0, isPrimary: true },
      { bodyAreaId: 'glutes', weight: 0.65, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'knee_patellar_quad', weight: 0.85, sideSensitivity: 'symmetric' },
      { tendonId: 'hip_posterior', weight: 0.45, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [1.3, 1.9, 2.7, 3.6, 4.6], female: [0.9, 1.4, 2.0, 2.7, 3.5], source: 'bw_parametric' },
  },
  {
    id: 'sys_seated_leg_curl',
    name: 'Seated Leg Curl',
    aliases: ['hamstring curl', 'leg curl'],
    equipment: 'machine',
    movementPattern: 'isolation',
    loadMode: 'machine_stack',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 90,
    isCompound: false,
    stressType: 'long_length_tensile',
    tendonMultiplier: 0.95,
    instructions: 'Longer muscle length at knee extension; control the eccentric return.',
    muscles: [{ bodyAreaId: 'hamstrings', weight: 1.0, isPrimary: true }],
    tendons: [
      { tendonId: 'hip_posterior', weight: 0.55, sideSensitivity: 'symmetric' },
      { tendonId: 'knee_patellar_quad', weight: 0.4, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.45, 0.68, 0.95, 1.25, 1.6], female: [0.32, 0.5, 0.72, 0.96, 1.25], source: 'bw_parametric' },
  },
  {
    id: 'sys_face_pull',
    name: 'Cable Face Pull',
    aliases: ['face pull', 'rear delt pull'],
    equipment: 'cable',
    movementPattern: 'horizontal_pull',
    loadMode: 'machine_stack',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 75,
    isCompound: false,
    stressType: 'dynamic',
    tendonMultiplier: 0.85,
    instructions: 'Pull rope toward forehead while externally rotating thumbs backward.',
    muscles: [
      { bodyAreaId: 'shoulders', weight: 0.85, isPrimary: true },
      { bodyAreaId: 'back', weight: 0.6, isPrimary: false },
    ],
    tendons: [{ tendonId: 'shoulder_complex', weight: 0.9, sideSensitivity: 'symmetric' }],
    curve: { male: [0.18, 0.28, 0.42, 0.6, 0.8], female: [0.12, 0.2, 0.3, 0.44, 0.6], source: 'bw_parametric' },
  },
  {
    id: 'sys_push_up',
    name: 'Push-Up',
    aliases: ['pushup', 'tempo pushup'],
    equipment: 'bodyweight',
    movementPattern: 'horizontal_push',
    loadMode: 'bodyweight_plus',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0.68,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 90,
    isCompound: true,
    stressType: 'dynamic',
    tendonMultiplier: 0.9,
    instructions: 'Rigid plank line, elbows ~45° from torso, lower smoothly to chest hover.',
    muscles: [
      { bodyAreaId: 'chest', weight: 0.9, isPrimary: true },
      { bodyAreaId: 'triceps', weight: 0.55, isPrimary: false },
      { bodyAreaId: 'shoulders', weight: 0.45, isPrimary: false },
      { bodyAreaId: 'core', weight: 0.4, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'shoulder_complex', weight: 0.65, sideSensitivity: 'symmetric' },
      { tendonId: 'elbow_posterior_extensor', weight: 0.45, sideSensitivity: 'symmetric' },
      { tendonId: 'wrist_grip', weight: 0.45, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.65, 0.85, 1.08, 1.32, 1.6], female: [0.42, 0.58, 0.78, 0.98, 1.2], source: 'population_norm' },
  },
  {
    id: 'sys_dead_bug',
    name: 'Dead Bug (Slow Tempo)',
    aliases: ['dead bug', 'core bracing'],
    equipment: 'bodyweight',
    movementPattern: 'core',
    loadMode: 'bodyweight_plus',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0.15,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 60,
    isCompound: false,
    stressType: 'isometric',
    tendonMultiplier: 0.75,
    instructions: 'Press lower back gently into floor while extending opposite arm and leg.',
    muscles: [{ bodyAreaId: 'core', weight: 1.0, isPrimary: true }],
    tendons: [
      { tendonId: 'spine_core', weight: 0.85, sideSensitivity: 'symmetric' },
      { tendonId: 'hip_posterior', weight: 0.35, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [8, 14, 22, 32, 42], female: [8, 14, 22, 32, 42], source: 'bw_coaching_benchmark', metric: 'bw_reps', bwScaled: false },
  },
  {
    id: 'sys_weighted_dip',
    name: 'Dip (Chest / Triceps)',
    aliases: ['dips', 'parallel bar dip', 'weighted dip'],
    equipment: 'bodyweight',
    movementPattern: 'horizontal_push',
    loadMode: 'bodyweight_plus',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0.95,
    defaultIncrementG: lbToG(2.5),
    defaultRestSec: 120,
    isCompound: true,
    stressType: 'long_length_tensile',
    tendonMultiplier: 1.15,
    instructions: 'Control bottom stretch without dropping shoulders forward excessively.',
    muscles: [
      { bodyAreaId: 'chest', weight: 0.85, isPrimary: true },
      { bodyAreaId: 'triceps', weight: 0.8, isPrimary: true },
      { bodyAreaId: 'shoulders', weight: 0.5, isPrimary: false },
    ],
    tendons: [
      { tendonId: 'shoulder_complex', weight: 0.95, sideSensitivity: 'symmetric', note: 'High LHBT & anterior capsule stretch' },
      { tendonId: 'elbow_posterior_extensor', weight: 0.65, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.85, 1.05, 1.28, 1.55, 1.88], female: [0.6, 0.78, 0.98, 1.22, 1.48], source: 'population_norm' },
  },
  {
    id: 'sys_overhead_cable_tricep_ext',
    name: 'Overhead Cable Triceps Extension',
    aliases: ['overhead tricep extension', 'katana extension'],
    equipment: 'cable',
    movementPattern: 'isolation',
    loadMode: 'machine_stack',
    volumeMultiplier: 1,
    isUnilateral: false,
    bwCoefficient: 0,
    defaultIncrementG: lbToG(5),
    defaultRestSec: 75,
    isCompound: false,
    stressType: 'long_length_tensile',
    tendonMultiplier: 1.1,
    instructions: 'Long-length triceps stimulus; keep elbows stable and control bottom stretch.',
    muscles: [{ bodyAreaId: 'triceps', weight: 1.0, isPrimary: true }],
    tendons: [
      { tendonId: 'elbow_posterior_extensor', weight: 0.95, sideSensitivity: 'symmetric', note: 'High distal triceps stretch load' },
      { tendonId: 'shoulder_complex', weight: 0.35, sideSensitivity: 'symmetric' },
    ],
    curve: { male: [0.22, 0.34, 0.5, 0.7, 0.94], female: [0.14, 0.22, 0.33, 0.46, 0.62], source: 'bw_parametric' },
  },
];

// Muscle string mapping from free-exercise-db -> 11 Sinew body areas
const MUSCLE_MAP = {
  chest: 'chest',
  lats: 'back',
  'middle back': 'back',
  'lower back': 'back',
  traps: 'back',
  shoulders: 'shoulders',
  neck: 'shoulders',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearms',
  abdominals: 'core',
  quadriceps: 'quads',
  hamstrings: 'hamstrings',
  glutes: 'glutes',
  abductors: 'glutes',
  adductors: 'glutes',
  calves: 'calves',
};

const EQUIPMENT_MAP = {
  barbell: 'barbell',
  'e-z curl bar': 'ez_bar',
  dumbbell: 'dumbbell',
  kettlebells: 'kettlebell',
  cable: 'cable',
  machine: 'machine',
  'body only': 'bodyweight',
  bands: 'band',
};

const BODY_AREA_TO_TENDON = {
  chest: 'shoulder_complex',
  shoulders: 'shoulder_complex',
  back: 'spine_core',
  biceps: 'elbow_anterior_flexor',
  triceps: 'elbow_posterior_extensor',
  forearms: 'wrist_grip',
  core: 'spine_core',
  quads: 'knee_patellar_quad',
  hamstrings: 'hip_posterior',
  glutes: 'hip_posterior',
  calves: 'ankle_achilles',
};

function slugify(str) {
  return 'sys_' + str.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

const curatedByName = new Set(CURATED_EXERCISES.map((e) => e.name.toLowerCase()));
const curatedIds = new Set(CURATED_EXERCISES.map((e) => e.id));

const exercisesOut = [];
const standardsOut = [];

// Emit curated exercises first
for (const c of CURATED_EXERCISES) {
  exercisesOut.push({
    id: c.id,
    name: c.name,
    aliases: c.aliases,
    isSystem: true,
    catalogVersion: CATALOG_VERSION,
    equipment: c.equipment,
    movementPattern: c.movementPattern,
    loadMode: c.loadMode,
    volumeMultiplier: c.volumeMultiplier,
    isUnilateral: c.isUnilateral,
    bwCoefficient: c.bwCoefficient,
    defaultIncrementG: c.defaultIncrementG,
    defaultBarWeightG: c.equipment === 'barbell' ? lbToG(45) : c.equipment === 'ez_bar' ? lbToG(25) : null,
    defaultRestSec: c.defaultRestSec,
    isCompound: c.isCompound,
    rankEligible: true,
    referenceCurveExerciseId: null,
    mappingConfidence: 'curated',
    stressType: c.stressType,
    tendonMultiplier: c.tendonMultiplier,
    instructions: c.instructions,
    muscleWeights: c.muscles,
    tendonWeights: c.tendons,
  });

  const metric = c.curve.metric || 'e1rm_g';
  const slope = c.curve.bwScaled === false ? 0 : 0.33;
  standardsOut.push(
    {
      exerciseId: c.id,
      sex: 'male',
      metric,
      curveParams: { bwRatios: c.curve.male, refBwKg: 78, allometricSlope: slope },
      sourceBadge: c.curve.source,
      version: 1,
    },
    {
      exerciseId: c.id,
      sex: 'female',
      metric,
      curveParams: { bwRatios: c.curve.female, refBwKg: 62, allometricSlope: slope },
      sourceBadge: c.curve.source,
      version: 1,
    }
  );
}

// Add top ~290 practical exercises from free-exercise-db to hit ~320 total
const sortedRaw = [...rawExercises].sort((a, b) => {
  const score = (x) =>
    (x.category === 'strength' ? 4 : x.category === 'powerlifting' ? 3 : x.category === 'stretching' ? 1 : 0) +
    (x.mechanic === 'compound' ? 2 : 0) +
    (EQUIPMENT_MAP[x.equipment] ? 2 : 0);
  return score(b) - score(a);
});

const TARGET_TOTAL = 320;
for (const raw of sortedRaw) {
  if (exercisesOut.length >= TARGET_TOTAL) break;
  const nameLower = (raw.name || '').toLowerCase();
  if (!nameLower || curatedByName.has(nameLower)) continue;
  const id = slugify(raw.id || raw.name);
  if (curatedIds.has(id)) continue;

  const equipment = EQUIPMENT_MAP[raw.equipment] || 'other';
  const isCompound = raw.mechanic === 'compound';
  const isBodyweight = equipment === 'bodyweight';
  const isDbLike = equipment === 'dumbbell' || equipment === 'kettlebell';
  const isUnilateral = /single|one[- ]arm|one[- ]leg|unilateral|alternate|split/i.test(raw.name);

  const loadMode = isBodyweight
    ? raw.category === 'stretching'
      ? 'timed'
      : 'bodyweight_plus'
    : isDbLike
      ? 'dumbbell_per_hand'
      : equipment === 'barbell' || equipment === 'ez_bar'
        ? 'barbell_total'
        : 'machine_stack';

  const volumeMultiplier = isDbLike || isUnilateral ? 2 : 1;

  // Map muscles deduplicating cleanly
  const mMap = new Map();
  for (const m of raw.primaryMuscles || []) {
    const area = MUSCLE_MAP[m];
    if (area) mMap.set(area, { bodyAreaId: area, weight: 1.0, isPrimary: true });
  }
  for (const m of raw.secondaryMuscles || []) {
    const area = MUSCLE_MAP[m];
    if (area && !mMap.has(area)) {
      mMap.set(area, { bodyAreaId: area, weight: 0.45, isPrimary: false });
    }
  }
  if (mMap.size === 0) continue;

  const muscleWeights = Array.from(mMap.values());
  const tMap = new Map();
  for (const mw of muscleWeights) {
    const tid = BODY_AREA_TO_TENDON[mw.bodyAreaId];
    if (!tid) continue;
    const prev = tMap.get(tid) || 0;
    tMap.set(tid, Math.max(prev, mw.isPrimary ? 0.8 : 0.4));
  }
  const tendonWeights = Array.from(tMap.entries()).map(([tendonId, weight]) => ({
    tendonId,
    weight,
    sideSensitivity: isUnilateral ? 'unilateral' : 'symmetric',
  }));

  const movementPattern =
    raw.category === 'stretching'
      ? 'mobility'
      : /squat|lunge|press/i.test(raw.name) && mMap.has('quads')
        ? 'squat'
        : /deadlift|hinge|good morning/i.test(raw.name)
          ? 'hinge'
          : raw.force === 'push'
            ? mMap.has('shoulders') && !mMap.has('chest')
              ? 'vertical_push'
              : 'horizontal_push'
            : raw.force === 'pull'
              ? /pull-?up|chin|pulldown/i.test(raw.name)
                ? 'vertical_pull'
                : 'horizontal_pull'
              : mMap.has('core')
                ? 'core'
                : 'isolation';

  curatedIds.add(id);
  exercisesOut.push({
    id,
    name: raw.name,
    aliases: [],
    isSystem: true,
    catalogVersion: CATALOG_VERSION,
    equipment,
    movementPattern,
    loadMode,
    volumeMultiplier,
    isUnilateral,
    bwCoefficient: isBodyweight ? 0.7 : 0,
    defaultIncrementG: lbToG(isCompound && !isDbLike ? 5 : 2.5),
    defaultBarWeightG: equipment === 'barbell' ? lbToG(45) : equipment === 'ez_bar' ? lbToG(25) : null,
    defaultRestSec: isCompound ? 120 : 75,
    isCompound,
    rankEligible: raw.category === 'strength' || raw.category === 'powerlifting',
    referenceCurveExerciseId: null,
    mappingConfidence: isCompound ? 'mapped' : 'generic',
    stressType: 'dynamic',
    tendonMultiplier: 0.9,
    instructions: (raw.instructions || []).slice(0, 3).join(' '),
    muscleWeights,
    tendonWeights,
  });

  // Parametric fallback standards scaled by movement type & load mode
  const baseM = isDbLike
    ? isCompound
      ? [0.16, 0.25, 0.36, 0.5, 0.65]
      : [0.08, 0.14, 0.22, 0.32, 0.42]
    : isCompound
      ? [0.45, 0.65, 0.92, 1.22, 1.55]
      : [0.22, 0.35, 0.5, 0.7, 0.92];
  const baseF = baseM.map((v) => Math.round(v * 0.66 * 100) / 100);

  if (loadMode !== 'timed') {
    standardsOut.push(
      {
        exerciseId: id,
        sex: 'male',
        metric: 'e1rm_g',
        curveParams: { bwRatios: baseM, refBwKg: 78, allometricSlope: 0.33 },
        sourceBadge: 'bw_parametric',
        version: 1,
      },
      {
        exerciseId: id,
        sex: 'female',
        metric: 'e1rm_g',
        curveParams: { bwRatios: baseF, refBwKg: 62, allometricSlope: 0.33 },
        sourceBadge: 'bw_parametric',
        version: 1,
      }
    );
  }
}

// 3. 10 Standard Declarative Progression Rules (user-editable, zero black box)
const PROGRESSION_RULES = [
  { id: 'rule_none', name: 'Manual (No Auto-Progression)', engine: 'none', params: { engine: 'none' } },
  {
    id: 'rule_linear_std',
    name: 'Linear Standard (+5 lb, 3-miss deload)',
    engine: 'linear',
    params: { engine: 'linear', incrementG: lbToG(5), failThreshold: 3, deloadPct: 0.1, minSetsRequired: 3 },
  },
  {
    id: 'rule_dp_6_8',
    name: 'Double Progression (6–8 reps)',
    engine: 'double_classic',
    params: { engine: 'double_classic', repMin: 6, repMax: 8, incrementG: lbToG(5), stallLimit: 3, deloadPct: 0.1 },
  },
  {
    id: 'rule_dp_8_12',
    name: 'Double Progression (8–12 reps)',
    engine: 'double_classic',
    params: { engine: 'double_classic', repMin: 8, repMax: 12, incrementG: lbToG(5), stallLimit: 3, deloadPct: 0.1 },
  },
  {
    id: 'rule_ddp_8_12',
    name: 'Dynamic Double (Per-Set, 8–12 reps)',
    engine: 'double_dynamic',
    params: { engine: 'double_dynamic', repMin: 8, repMax: 12, incrementG: lbToG(5), mode: 'per_set' },
  },
  {
    id: 'rule_triple_iso',
    name: 'Triple Progression (2–4 sets × 10–15)',
    engine: 'triple',
    params: { engine: 'triple', setsMin: 2, setsMax: 4, repMin: 10, repMax: 15, incrementG: lbToG(2.5) },
  },
  {
    id: 'rule_sum_30',
    name: 'Reps-Sum (≥30 total reps)',
    engine: 'reps_sum',
    params: { engine: 'reps_sum', totalRepsThreshold: 30, incrementG: lbToG(5) },
  },
  {
    id: 'rule_gzclp_t1',
    name: 'GZCLP T1 (5×3 → 6×2 → 10×1)',
    engine: 'stage_gzclp',
    params: { engine: 'stage_gzclp', tier: 'T1', incrementG: lbToG(5), resetPct: 0.85 },
  },
  {
    id: 'rule_gzclp_t2',
    name: 'GZCLP T2 (3×10 → 3×8 → 3×6)',
    engine: 'stage_gzclp',
    params: { engine: 'stage_gzclp', tier: 'T2', incrementG: lbToG(5), resetPct: 0.85 },
  },
  {
    id: 'rule_531_lower',
    name: '5/3/1 Wave (+10 lb TM / cycle)',
    engine: 'wave_531',
    params: { engine: 'wave_531', trainingMaxG: lbToG(200), stepG: lbToG(10), minWeek3AmrapReps: 5 },
  },
  {
    id: 'rule_rpe_8',
    name: 'RPE Autoregulated (Target RPE 8)',
    engine: 'rpe_autoreg',
    params: { engine: 'rpe_autoreg', targetRpe: 8, bumpThresholdPct: 0.02, pullbackPct: 0.05, incrementG: lbToG(5) },
  },
  {
    id: 'rule_apre_6',
    name: 'APRE 6RM Autoregulation',
    engine: 'apre',
    params: { engine: 'apre', mode: '6rm', stepG: lbToG(5) },
  },
  {
    id: 'rule_tendon_iso',
    name: 'Tendon Iso Ladder (25–45s, 24h gated)',
    engine: 'tendon_iso_eccentric',
    params: {
      engine: 'tendon_iso_eccentric',
      holdMinSec: 25,
      holdMaxSec: 45,
      holdStepSec: 5,
      loadStepG: lbToG(5),
      painGreenMax: 2,
      painRedMin: 5,
      redDeloadPct: 0.2,
    },
  },
];

// 4. Pre-coded Routines (Core Splits + 5 Tendon Armor Micro-Routines + Home)
const ROUTINES = [
  {
    id: 'rt_push',
    name: 'Push (Strength & Cuff)',
    goalTag: 'hypertrophy',
    estimatedMinutes: 50,
    exercises: [
      { exerciseId: 'sys_barbell_bench_press', tierLabel: 'T1', ruleId: 'rule_dp_6_8', sets: 3, repMin: 6, repMax: 8, restSec: 180 },
      { exerciseId: 'sys_incline_db_bench_press', tierLabel: 'T2', ruleId: 'rule_ddp_8_12', sets: 3, repMin: 8, repMax: 12, restSec: 120 },
      { exerciseId: 'sys_db_lateral_raise', tierLabel: 'T3', ruleId: 'rule_triple_iso', sets: 3, repMin: 10, repMax: 15, restSec: 75 },
      { exerciseId: 'sys_rope_tricep_pushdown', tierLabel: 'T3', ruleId: 'rule_ddp_8_12', sets: 3, repMin: 10, repMax: 15, restSec: 75 },
      { exerciseId: 'sys_external_rotation_iso', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 30, restSec: 60 },
    ],
  },
  {
    id: 'rt_pull',
    name: 'Pull (Back, Biceps & Grip)',
    goalTag: 'hypertrophy',
    estimatedMinutes: 50,
    exercises: [
      { exerciseId: 'sys_pull_up', tierLabel: 'T1', ruleId: 'rule_dp_6_8', sets: 3, repMin: 6, repMax: 10, restSec: 150 },
      { exerciseId: 'sys_chest_supported_row', tierLabel: 'T2', ruleId: 'rule_ddp_8_12', sets: 3, repMin: 8, repMax: 12, restSec: 90 },
      { exerciseId: 'sys_face_pull', tierLabel: 'T3', ruleId: 'rule_ddp_8_12', sets: 3, repMin: 12, repMax: 15, restSec: 75 },
      { exerciseId: 'sys_db_hammer_curl', tierLabel: 'T3', ruleId: 'rule_triple_iso', sets: 3, repMin: 10, repMax: 15, restSec: 75, tempo: '3-1-1-0' },
      { exerciseId: 'sys_dead_hang', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 30, restSec: 75 },
    ],
  },
  {
    id: 'rt_legs',
    name: 'Legs (Quads, Hinge & Knee Shield)',
    goalTag: 'hypertrophy',
    estimatedMinutes: 55,
    exercises: [
      { exerciseId: 'sys_barbell_back_squat', tierLabel: 'T1', ruleId: 'rule_dp_6_8', sets: 3, repMin: 5, repMax: 8, restSec: 180 },
      { exerciseId: 'sys_romanian_deadlift', tierLabel: 'T2', ruleId: 'rule_dp_8_12', sets: 3, repMin: 8, repMax: 10, restSec: 120, tempo: '3-1-1-0' },
      { exerciseId: 'sys_bulgarian_split_squat', tierLabel: 'T2', ruleId: 'rule_ddp_8_12', sets: 2, repMin: 8, repMax: 12, restSec: 90 },
      { exerciseId: 'sys_single_leg_calf_raise_hret', tierLabel: 'T3', ruleId: 'rule_dp_8_12', sets: 3, repMin: 10, repMax: 15, restSec: 60 },
      { exerciseId: 'sys_wall_sit_iso', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 35, restSec: 90 },
    ],
  },
  {
    id: 'rt_upper_a',
    name: 'Upper A (Strength)',
    goalTag: 'strength',
    estimatedMinutes: 55,
    exercises: [
      { exerciseId: 'sys_barbell_bench_press', tierLabel: 'T1', ruleId: 'rule_linear_std', sets: 3, repMin: 5, repMax: 5, restSec: 180 },
      { exerciseId: 'sys_barbell_row', tierLabel: 'T2', ruleId: 'rule_dp_6_8', sets: 3, repMin: 6, repMax: 8, restSec: 120 },
      { exerciseId: 'sys_barbell_overhead_press', tierLabel: 'T2', ruleId: 'rule_dp_6_8', sets: 3, repMin: 6, repMax: 8, restSec: 120 },
      { exerciseId: 'sys_incline_db_curl', tierLabel: 'T3', ruleId: 'rule_ddp_8_12', sets: 2, repMin: 8, repMax: 12, restSec: 75, tempo: '3-1-1-0' },
      { exerciseId: 'sys_dead_hang', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 30, restSec: 75 },
    ],
  },
  {
    id: 'rt_lower_a',
    name: 'Lower A (Quad & Patellar)',
    goalTag: 'strength',
    estimatedMinutes: 55,
    exercises: [
      { exerciseId: 'sys_barbell_back_squat', tierLabel: 'T1', ruleId: 'rule_linear_std', sets: 3, repMin: 5, repMax: 5, restSec: 180 },
      { exerciseId: 'sys_romanian_deadlift', tierLabel: 'T2', ruleId: 'rule_dp_8_12', sets: 3, repMin: 8, repMax: 10, restSec: 120 },
      { exerciseId: 'sys_seated_leg_curl', tierLabel: 'T3', ruleId: 'rule_ddp_8_12', sets: 3, repMin: 10, repMax: 12, restSec: 90 },
      { exerciseId: 'sys_single_leg_calf_raise_hret', tierLabel: 'T3', ruleId: 'rule_dp_8_12', sets: 3, repMin: 10, repMax: 15, restSec: 60 },
      { exerciseId: 'sys_wall_sit_iso', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 35, restSec: 90 },
    ],
  },
  {
    id: 'rt_upper_b',
    name: 'Upper B (Hypertrophy & Joints)',
    goalTag: 'hypertrophy',
    estimatedMinutes: 50,
    exercises: [
      { exerciseId: 'sys_incline_db_bench_press', tierLabel: 'T1', ruleId: 'rule_ddp_8_12', sets: 3, repMin: 8, repMax: 12, restSec: 120 },
      { exerciseId: 'sys_lat_pulldown', tierLabel: 'T2', ruleId: 'rule_ddp_8_12', sets: 3, repMin: 8, repMax: 12, restSec: 90 },
      { exerciseId: 'sys_chest_supported_row', tierLabel: 'T2', ruleId: 'rule_ddp_8_12', sets: 3, repMin: 8, repMax: 12, restSec: 90 },
      { exerciseId: 'sys_overhead_cable_tricep_ext', tierLabel: 'T3', ruleId: 'rule_ddp_8_12', sets: 2, repMin: 10, repMax: 15, restSec: 75 },
      { exerciseId: 'sys_eccentric_wrist_extension', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, repMin: 10, repMax: 12, restSec: 60, tempo: '4-1-1-0' },
    ],
  },
  {
    id: 'rt_lower_b',
    name: 'Lower B (Hinge & Achilles)',
    goalTag: 'hypertrophy',
    estimatedMinutes: 50,
    exercises: [
      { exerciseId: 'sys_conventional_deadlift', tierLabel: 'T1', ruleId: 'rule_linear_std', sets: 3, repMin: 5, repMax: 5, restSec: 180 },
      { exerciseId: 'sys_leg_press', tierLabel: 'T2', ruleId: 'rule_ddp_8_12', sets: 3, repMin: 8, repMax: 12, restSec: 120 },
      { exerciseId: 'sys_bulgarian_split_squat', tierLabel: 'T3', ruleId: 'rule_ddp_8_12', sets: 2, repMin: 8, repMax: 12, restSec: 90 },
      { exerciseId: 'sys_seated_soleus_iso', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 35, restSec: 75 },
      { exerciseId: 'sys_tibialis_raise', tierLabel: 'tendon', ruleId: 'rule_dp_8_12', sets: 2, repMin: 15, repMax: 20, restSec: 60 },
    ],
  },
  {
    id: 'rt_full_body_a',
    name: 'Full Body A',
    goalTag: 'hybrid',
    estimatedMinutes: 45,
    exercises: [
      { exerciseId: 'sys_barbell_back_squat', tierLabel: 'T1', ruleId: 'rule_linear_std', sets: 3, repMin: 5, repMax: 5, restSec: 180 },
      { exerciseId: 'sys_barbell_bench_press', tierLabel: 'T1', ruleId: 'rule_linear_std', sets: 3, repMin: 5, repMax: 5, restSec: 150 },
      { exerciseId: 'sys_barbell_row', tierLabel: 'T2', ruleId: 'rule_dp_8_12', sets: 3, repMin: 8, repMax: 10, restSec: 120 },
      { exerciseId: 'sys_single_leg_calf_raise_hret', tierLabel: 'tendon', ruleId: 'rule_dp_8_12', sets: 2, repMin: 10, repMax: 15, restSec: 60 },
    ],
  },
  {
    id: 'rt_full_body_b',
    name: 'Full Body B',
    goalTag: 'hybrid',
    estimatedMinutes: 45,
    exercises: [
      { exerciseId: 'sys_romanian_deadlift', tierLabel: 'T1', ruleId: 'rule_dp_6_8', sets: 3, repMin: 6, repMax: 8, restSec: 150 },
      { exerciseId: 'sys_barbell_overhead_press', tierLabel: 'T1', ruleId: 'rule_linear_std', sets: 3, repMin: 5, repMax: 5, restSec: 150 },
      { exerciseId: 'sys_pull_up', tierLabel: 'T2', ruleId: 'rule_dp_6_8', sets: 3, repMin: 6, repMax: 10, restSec: 120 },
      { exerciseId: 'sys_wall_sit_iso', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 35, restSec: 75 },
    ],
  },
  // 5 Tendon Armor Micro-Routines
  {
    id: 'rt_armor_knee',
    name: 'Knee & Patellar Shield',
    goalTag: 'tendon_armor',
    estimatedMinutes: 10,
    exercises: [
      { exerciseId: 'sys_wall_sit_iso', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 3, durationSec: 35, restSec: 90 },
      { exerciseId: 'sys_tibialis_raise', tierLabel: 'tendon', ruleId: 'rule_dp_8_12', sets: 3, repMin: 15, repMax: 20, restSec: 60 },
    ],
  },
  {
    id: 'rt_armor_achilles',
    name: 'Achilles & Ankle Armor',
    goalTag: 'tendon_armor',
    estimatedMinutes: 10,
    exercises: [
      { exerciseId: 'sys_seated_soleus_iso', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 3, durationSec: 35, restSec: 75 },
      { exerciseId: 'sys_single_leg_calf_raise_hret', tierLabel: 'tendon', ruleId: 'rule_dp_8_12', sets: 3, repMin: 10, repMax: 15, restSec: 60, tempo: '4-1-1-0' },
    ],
  },
  {
    id: 'rt_armor_elbow_grip',
    name: 'Elbow & Grip Bulletproof',
    goalTag: 'tendon_armor',
    estimatedMinutes: 10,
    exercises: [
      { exerciseId: 'sys_eccentric_wrist_extension', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 3, repMin: 10, repMax: 12, restSec: 60, tempo: '4-1-1-0' },
      { exerciseId: 'sys_hammer_iso_hold_90', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 30, restSec: 75 },
      { exerciseId: 'sys_dead_hang', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 30, restSec: 75 },
    ],
  },
  {
    id: 'rt_armor_shoulder',
    name: 'Shoulder & Cuff Durability',
    goalTag: 'tendon_armor',
    estimatedMinutes: 8,
    exercises: [
      { exerciseId: 'sys_external_rotation_iso', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 3, durationSec: 30, restSec: 60 },
      { exerciseId: 'sys_active_scapular_hang', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 25, restSec: 75 },
    ],
  },
  {
    id: 'rt_armor_hip_spine',
    name: 'Hip & Spine Longevity',
    goalTag: 'tendon_armor',
    estimatedMinutes: 8,
    exercises: [
      { exerciseId: 'sys_deep_squat_hold', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 3, durationSec: 45, restSec: 60 },
      { exerciseId: 'sys_dead_bug', tierLabel: 'tendon', ruleId: 'rule_dp_8_12', sets: 2, repMin: 10, repMax: 12, restSec: 60 },
    ],
  },
  {
    id: 'rt_home_zero_eq',
    name: 'Home Zero-Equipment Reset',
    goalTag: 'home',
    estimatedMinutes: 15,
    exercises: [
      { exerciseId: 'sys_push_up', tierLabel: 'T1', ruleId: 'rule_dp_8_12', sets: 3, repMin: 8, repMax: 15, restSec: 75, tempo: '3-1-1-0' },
      { exerciseId: 'sys_wall_sit_iso', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 35, restSec: 75 },
      { exerciseId: 'sys_single_leg_calf_raise_hret', tierLabel: 'tendon', ruleId: 'rule_dp_8_12', sets: 2, repMin: 12, repMax: 20, restSec: 60 },
      { exerciseId: 'sys_deep_squat_hold', tierLabel: 'tendon', ruleId: 'rule_tendon_iso', sets: 2, durationSec: 45, restSec: 60 },
    ],
  },
];

// 5. All 7 Flagship Plans
const PLANS = [
  {
    id: 'plan_bulletproof_hypertrophy',
    name: 'Bulletproof Hypertrophy (Signature)',
    description: '4-day Upper/Lower pairing dynamic double progression with built-in tendon armor slots and a scheduled Week 7 deload.',
    level: 'all',
    daysPerWeek: 4,
    cycleWeeks: 7,
    defaultScheduleMode: 'rolling',
    slots: [
      { dayIndex: 0, routineId: 'rt_upper_a', label: 'Upper A' },
      { dayIndex: 1, routineId: 'rt_lower_a', label: 'Lower A' },
      { dayIndex: 3, routineId: 'rt_upper_b', label: 'Upper B' },
      { dayIndex: 4, routineId: 'rt_lower_b', label: 'Lower B' },
    ],
    deloadWeek: 7,
  },
  {
    id: 'plan_foundational_3d_lp',
    name: 'Foundational 3-Day Full Body (LP)',
    description: 'Alternating Full Body A/B linear progression ideal for building your base cleanly.',
    level: 'beginner',
    daysPerWeek: 3,
    cycleWeeks: 1,
    defaultScheduleMode: 'rolling',
    slots: [
      { dayIndex: 0, routineId: 'rt_full_body_a', label: 'Full Body A' },
      { dayIndex: 2, routineId: 'rt_full_body_b', label: 'Full Body B' },
      { dayIndex: 4, routineId: 'rt_full_body_a', label: 'Full Body A' },
    ],
    deloadWeek: null,
  },
  {
    id: 'plan_gzclp_4d',
    name: 'GZCLP 4-Day Tiered Linear',
    description: 'Classic T1/T2/T3 rotation with built-in stage transitions (5×3 → 6×2 → 10×1) to handle stalls gracefully.',
    level: 'beginner',
    daysPerWeek: 4,
    cycleWeeks: 1,
    defaultScheduleMode: 'rolling',
    slots: [
      { dayIndex: 0, routineId: 'rt_upper_a', label: 'Day 1' },
      { dayIndex: 1, routineId: 'rt_lower_a', label: 'Day 2' },
      { dayIndex: 3, routineId: 'rt_upper_b', label: 'Day 3' },
      { dayIndex: 4, routineId: 'rt_lower_b', label: 'Day 4' },
    ],
    deloadWeek: null,
  },
  {
    id: 'plan_phul_4d',
    name: 'Upper / Lower (PHUL Style)',
    description: 'Two heavy strength days paired with two hypertrophy & joint-friendly days plus Week 9 deload.',
    level: 'intermediate',
    daysPerWeek: 4,
    cycleWeeks: 9,
    defaultScheduleMode: 'rolling',
    slots: [
      { dayIndex: 0, routineId: 'rt_upper_a', label: 'Upper Power' },
      { dayIndex: 1, routineId: 'rt_lower_a', label: 'Lower Power' },
      { dayIndex: 3, routineId: 'rt_upper_b', label: 'Upper Hypertrophy' },
      { dayIndex: 4, routineId: 'rt_lower_b', label: 'Lower Hypertrophy' },
    ],
    deloadWeek: 9,
  },
  {
    id: 'plan_531_wave',
    name: '5/3/1 Training Max Wave',
    description: 'Submaximal 4-week wave progression with built-in Week 4 deload — gentle on tendons long-term.',
    level: 'intermediate',
    daysPerWeek: 4,
    cycleWeeks: 4,
    defaultScheduleMode: 'rolling',
    slots: [
      { dayIndex: 0, routineId: 'rt_lower_a', label: 'Squat Wave' },
      { dayIndex: 1, routineId: 'rt_upper_a', label: 'Bench Wave' },
      { dayIndex: 3, routineId: 'rt_lower_b', label: 'Deadlift Wave' },
      { dayIndex: 4, routineId: 'rt_upper_b', label: 'OHP Wave' },
    ],
    deloadWeek: 4,
  },
  {
    id: 'plan_ppl_6d',
    name: 'Push / Pull / Legs (6-Day)',
    description: 'High-volume 6-day split. Watch elbow & shoulder ACWR closely on consecutive Push/Pull days.',
    level: 'advanced',
    daysPerWeek: 6,
    cycleWeeks: 7,
    defaultScheduleMode: 'rolling',
    slots: [
      { dayIndex: 0, routineId: 'rt_push', label: 'Push 1' },
      { dayIndex: 1, routineId: 'rt_pull', label: 'Pull 1' },
      { dayIndex: 2, routineId: 'rt_legs', label: 'Legs 1' },
      { dayIndex: 3, routineId: 'rt_push', label: 'Push 2' },
      { dayIndex: 4, routineId: 'rt_pull', label: 'Pull 2' },
      { dayIndex: 5, routineId: 'rt_legs', label: 'Legs 2' },
    ],
    deloadWeek: 7,
  },
  {
    id: 'plan_hybrid_2d',
    name: 'Hybrid Runner / Lifter (2×/wk)',
    description: 'Sustainable 2-day strength + Achilles/Patellar shield matching the top Strava longevity cadence.',
    level: 'all',
    daysPerWeek: 2,
    cycleWeeks: 1,
    defaultScheduleMode: 'rolling',
    slots: [
      { dayIndex: 0, routineId: 'rt_full_body_a', label: 'Full Body A' },
      { dayIndex: 3, routineId: 'rt_full_body_b', label: 'Full Body B' },
    ],
    deloadWeek: null,
  },
];

fs.writeFileSync(path.join(OUT_DIR, 'tendons_v1.json'), JSON.stringify(TENDON_ANCHORS, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'exercises_v1.json'), JSON.stringify(exercisesOut));
fs.writeFileSync(path.join(OUT_DIR, 'standards_v1.json'), JSON.stringify(standardsOut));
fs.writeFileSync(path.join(OUT_DIR, 'progression_rules_v1.json'), JSON.stringify(PROGRESSION_RULES, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'routines_v1.json'), JSON.stringify(ROUTINES, null, 2));
fs.writeFileSync(path.join(OUT_DIR, 'plans_v1.json'), JSON.stringify(PLANS, null, 2));

console.log(
  `Built seeds v${CATALOG_VERSION}: ${TENDON_ANCHORS.length} tendon anchors, ${exercisesOut.length} exercises (${CURATED_EXERCISES.length} curated), ${standardsOut.length} standards, ${PROGRESSION_RULES.length} rules, ${ROUTINES.length} routines, ${PLANS.length} plans.`
);
