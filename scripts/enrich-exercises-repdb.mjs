import fs from 'node:fs';
import path from 'node:path';

const CDN_BASE = 'https://cdn.jsdelivr.net/gh/RepDB/exercise-dataset@main/';
const EXISTING_PATH = path.resolve('src/db/seeds/exercises_v1.json');
const REPDB_PATH = '/tmp/repdb_exercises.json';

const existing = JSON.parse(fs.readFileSync(EXISTING_PATH, 'utf8'));
const repdbRaw = JSON.parse(fs.readFileSync(REPDB_PATH, 'utf8'));
const repdb = repdbRaw.exercises || [];

function norm(str = '') {
  return str
    .toLowerCase()
    .replace(/\bdb\b/g, 'dumbbell')
    .replace(/\bbb\b/g, 'barbell')
    .replace(/\bkb\b/g, 'kettlebell')
    .replace(/\bbw\b/g, 'bodyweight')
    .replace(/\bohp\b/g, 'overhead press')
    .replace(/\brdl\b/g, 'romanian deadlift')
    .replace(/\bez\b/g, 'ez bar')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokens(str = '') {
  const stop = new Set(['the', 'and', 'with', 'for', 'on', 'to', 'of', 'in', 'a', 'or']);
  return new Set(
    norm(str)
      .split(/\s+/)
      .filter((t) => t && !stop.has(t))
  );
}

function getRepdbMedia(r, matchQuality) {
  const flat = r?.images?.flat || {};
  const frames = [];
  if (flat.start) frames.push(CDN_BASE + flat.start);
  if (flat.peak) frames.push(CDN_BASE + flat.peak);
  if (frames.length === 0 && flat.main) frames.push(CDN_BASE + flat.main);
  if (frames.length === 0) {
    const firstKey = Object.keys(flat)[0];
    if (firstKey) frames.push(CDN_BASE + flat[firstKey]);
  }
  return {
    type: frames.length >= 2 ? 'dual_pose_webp' : 'single_pose_webp',
    frames,
    source: 'repdb',
    matchedId: r.id,
    matchQuality,
  };
}

function mapEquipment(repEq = '', isBodyweight = false) {
  const e = (repEq || '').toLowerCase();
  if (isBodyweight || ['pull_up_bar', 'dip_station', 'rings', 'suspension_trainer', 'ab_wheel', 'plyo_box', 'climbing_rope'].includes(e)) {
    return 'bodyweight';
  }
  if (e === 'barbell' || e === 'plates') return 'barbell';
  if (e === 'ez_bar') return 'ez_bar';
  if (e === 'trap_bar') return 'trap_bar';
  if (e === 'dumbbell') return 'dumbbell';
  if (e === 'kettlebell') return 'kettlebell';
  if (e === 'cable' || e === 'wrist_roller') return 'cable';
  if (e === 'smith_machine') return 'smith';
  if (e === 'resistance_band' || e === 'loop_band') return 'band';
  if (e.includes('machine') || ['pec_deck', 'leg_press', 'leg_extension', 'leg_curl', 'hack_squat', 'glute_ham_developer', 'donkey_calf_raise_machine'].includes(e)) {
    return 'machine';
  }
  if (['air_bike', 'bicycle', 'elliptical', 'rower', 'ski_erg', 'stair_climber', 'stationary_bike', 'treadmill', 'jump_rope', 'battle_rope', 'medicine_ball', 'slam_ball', 'wall_ball', 'sandbag', 'sled'].includes(e)) {
    return 'other';
  }
  return 'bodyweight';
}

const MUSCLE_TO_AREA = {
  pectoralis_major: 'chest',
  latissimus_dorsi: 'back',
  rhomboids: 'back',
  trapezius: 'back',
  erector_spinae: 'back',
  anterior_deltoid: 'shoulders',
  lateral_deltoid: 'shoulders',
  posterior_deltoid: 'shoulders',
  infraspinatus_teres_minor: 'shoulders',
  biceps_brachii: 'biceps',
  brachialis: 'biceps',
  triceps_brachii: 'triceps',
  brachioradialis: 'forearms',
  forearm_flexors: 'forearms',
  forearm_extensors: 'forearms',
  rectus_abdominis: 'core',
  obliques: 'core',
  transverse_abdominis: 'core',
  quadratus_lumborum: 'core',
  hip_flexors: 'core',
  quadriceps: 'quads',
  hamstrings: 'hamstrings',
  gluteus_maximus: 'glutes',
  gluteus_medius: 'glutes',
  abductors: 'glutes',
  adductors: 'quads',
  gastrocnemius: 'calves',
  soleus: 'calves',
  tibialis_anterior: 'calves',
};

const AREA_TO_TENDON = {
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

function mapMuscleWeights(r) {
  const weights = new Map();
  for (const m of r.primary_muscles || []) {
    const area = MUSCLE_TO_AREA[m];
    if (!area) continue;
    weights.set(area, Math.max(weights.get(area) || 0, 1.0));
  }
  for (const m of r.secondary_muscles || []) {
    const area = MUSCLE_TO_AREA[m];
    if (!area) continue;
    if (!weights.has(area)) weights.set(area, 0.45);
  }
  if (weights.size === 0) {
    const bp = (r.body_part || '').toLowerCase();
    if (bp === 'chest') weights.set('chest', 1.0);
    else if (bp === 'back') weights.set('back', 1.0);
    else if (bp === 'shoulders') weights.set('shoulders', 1.0);
    else if (bp === 'upper_arms') weights.set('biceps', 1.0);
    else if (bp === 'lower_arms') weights.set('forearms', 1.0);
    else if (bp === 'core') weights.set('core', 1.0);
    else if (bp === 'upper_legs') weights.set('quads', 1.0);
    else if (bp === 'lower_legs') weights.set('calves', 1.0);
    else weights.set('core', 1.0);
  }
  const entries = [...weights.entries()].sort((a, b) => b[1] - a[1]);
  return entries.slice(0, 4).map(([bodyAreaId, weight], idx) => ({
    bodyAreaId,
    weight,
    isPrimary: idx === 0,
  }));
}

function mapTendonWeights(muscleWeights, r) {
  const sideSens = r.is_unilateral ? 'unilateral' : 'symmetric';
  const out = [];
  const seen = new Set();
  for (const mw of muscleWeights) {
    const tid = AREA_TO_TENDON[mw.bodyAreaId];
    if (!tid || seen.has(tid)) continue;
    seen.add(tid);
    out.push({
      tendonId: tid,
      weight: mw.isPrimary ? 0.85 : 0.35,
      sideSensitivity: sideSens,
    });
  }
  // Distal elbow sensitivity for curls/pulls
  const n = (r.name_en || '').toLowerCase();
  if ((n.includes('row') || n.includes('pull-up') || n.includes('chin-up') || n.includes('pulldown')) && !seen.has('elbow_anterior_flexor')) {
    out.push({ tendonId: 'elbow_anterior_flexor', weight: 0.45, sideSensitivity: sideSens });
  }
  if (out.length === 0) {
    out.push({ tendonId: 'spine_core', weight: 0.6, sideSensitivity: sideSens });
  }
  return out.slice(0, 3);
}

function mapMovementPattern(r, primaryArea) {
  const n = (r.name_en || '').toLowerCase();
  if (r.category === 'stretching' || r.force_type === 'static') return 'isometric';
  if (n.includes('squat') || n.includes('lunge') || n.includes('step-up') || n.includes('leg press')) return 'squat';
  if (n.includes('deadlift') || n.includes('rdl') || n.includes('hinge') || n.includes('hip thrust') || n.includes('good morning') || n.includes('swing')) return 'hinge';
  if (n.includes('carry') || n.includes('farmer') || n.includes('walk')) return 'carry';
  if (n.includes('bench') || n.includes('push-up') || n.includes('chest press') || n.includes('dip')) return 'horizontal_push';
  if (n.includes('overhead') || n.includes('shoulder press') || n.includes('military') || n.includes('arnold')) return 'vertical_push';
  if (n.includes('pull-up') || n.includes('chin-up') || n.includes('pulldown')) return 'vertical_pull';
  if (n.includes('row')) return 'horizontal_pull';
  if (primaryArea === 'core') return 'core';
  return 'isolation';
}

function mapLoadMode(equipment, r) {
  const n = (r.name_en || '').toLowerCase();
  if (r.category === 'stretching' || r.force_type === 'static' || n.includes('plank') || n.includes('hold') || n.includes('wall sit') || n.includes('dead hang')) {
    return 'timed';
  }
  if (equipment === 'barbell' || equipment === 'ez_bar' || equipment === 'trap_bar' || equipment === 'smith') return 'barbell_total';
  if (equipment === 'dumbbell' || equipment === 'kettlebell') return r.is_unilateral || !n.includes('goblet') ? 'dumbbell_per_hand' : 'dumbbell_total';
  if (equipment === 'cable' || equipment === 'machine') return 'machine_stack';
  if (n.includes('assisted')) return 'bodyweight_assisted';
  if (equipment === 'bodyweight') return 'bodyweight_plus';
  return 'dumbbell_total';
}

function mapStressType(r) {
  const n = (r.name_en || '').toLowerCase();
  if (r.force_type === 'static' || r.category === 'stretching') return 'isometric';
  if (n.includes('eccentric') || n.includes('nordic') || n.includes('negative')) return 'eccentric_heavy';
  if (n.includes('incline curl') || n.includes('romanian') || n.includes('fly') || n.includes('pullover') || n.includes('stretch')) return 'long_length_tensile';
  if (n.includes('squat') || n.includes('press')) return 'compressive';
  if (n.includes('deadlift') || n.includes('row') || n.includes('good morning')) return 'shear';
  return 'dynamic';
}

// Build fast indexes for RepDB
const byNormName = new Map();
const byId = new Map();
const repdbMeta = repdb.map((r) => {
  const nn = norm(r.name_en);
  byNormName.set(nn, r);
  byId.set(r.id, r);
  const eq = mapEquipment(r.equipment, r.is_bodyweight);
  const mw = mapMuscleWeights(r);
  return { r, nn, toks: tokens(r.name_en), eq, primaryArea: mw[0]?.bodyAreaId || 'core' };
});

function bestMatchForExisting(ex) {
  const candidates = [ex.name, ...(ex.aliases || [])];
  for (const c of candidates) {
    const nn = norm(c);
    if (byNormName.has(nn)) {
      return { item: byNormName.get(nn), quality: 'exact' };
    }
  }

  const exToks = tokens(ex.name);
  const primaryArea = ex.muscleWeights?.[0]?.bodyAreaId || 'core';
  let best = null;
  let bestScore = -1;

  for (const m of repdbMeta) {
    let overlap = 0;
    for (const t of exToks) if (m.toks.has(t)) overlap++;
    if (overlap === 0 && m.primaryArea !== primaryArea) continue;
    const jaccard = overlap / Math.max(1, exToks.size + m.toks.size - overlap);
    let score = jaccard * 10;
    if (m.eq === ex.equipment) score += 2.2;
    if (m.primaryArea === primaryArea) score += 1.4;
    // Slight preference for dual-pose animated entries
    if (m.r.images?.flat?.start && m.r.images?.flat?.peak) score += 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }

  if (best && bestScore >= 4.2) {
    return { item: best.r, quality: 'fuzzy' };
  }

  // Fallback by matching equipment + primary muscle so 100% of exercises have a crisp illustration
  const fallback =
    repdbMeta.find((m) => m.eq === ex.equipment && m.primaryArea === primaryArea && m.r.images?.flat?.start) ||
    repdbMeta.find((m) => m.primaryArea === primaryArea && m.r.images?.flat?.start) ||
    repdbMeta.find((m) => m.primaryArea === primaryArea) ||
    repdbMeta[0];

  return { item: fallback.r, quality: 'fallback' };
}

const usedRepdbIds = new Set();
let exactCount = 0;
let fuzzyCount = 0;
let fallbackCount = 0;

// 1. Enrich all 320 existing Sinew exercises (preserving exact IDs, ranks, and weights!)
const enrichedExisting = existing.map((ex) => {
  const { item, quality } = bestMatchForExisting(ex);
  if (quality === 'exact') exactCount++;
  else if (quality === 'fuzzy') fuzzyCount++;
  else fallbackCount++;

  if (quality === 'exact' || quality === 'fuzzy') usedRepdbIds.add(item.id);

  const steps = Array.isArray(item.instructions_en) && item.instructions_en.length > 0
    ? item.instructions_en.join(' ')
    : '';
  const shouldEnrichText = (quality === 'exact' || quality === 'fuzzy') && steps.length > (ex.instructions || '').length;

  return {
    ...ex,
    instructions: shouldEnrichText ? steps : ex.instructions,
    tips:
      (quality === 'exact' || quality === 'fuzzy') && Array.isArray(item.tips_en) && item.tips_en.length > 0
        ? item.tips_en
        : ex.tips,
    media: getRepdbMedia(item, quality),
  };
});

// 2. Append remaining unique RepDB exercises to build out the FULL library (~800+ exercises!)
const existingIds = new Set(enrichedExisting.map((e) => e.id));
const addedExercises = [];

for (const { r, eq } of repdbMeta) {
  if (usedRepdbIds.has(r.id)) continue;
  const sysId = `sys_repdb_${r.id.replace(/[^a-z0-9]+/g, '_')}`;
  if (existingIds.has(sysId)) continue;
  existingIds.add(sysId);

  const mw = mapMuscleWeights(r);
  const tw = mapTendonWeights(mw, r);
  const primaryArea = mw[0]?.bodyAreaId || 'core';
  const loadMode = mapLoadMode(eq, r);
  const movementPattern = mapMovementPattern(r, primaryArea);
  const isCompound = r.mechanic === 'compound';
  const volumeMultiplier = loadMode === 'dumbbell_per_hand' ? 2 : 1;

  addedExercises.push({
    id: sysId,
    name: r.name_en,
    aliases: [],
    isSystem: true,
    catalogVersion: 2,
    equipment: eq,
    movementPattern,
    loadMode,
    volumeMultiplier,
    isUnilateral: Boolean(r.is_unilateral),
    bwCoefficient: r.is_bodyweight ? 0.65 : 0,
    defaultIncrementG: eq === 'dumbbell' || eq === 'kettlebell' ? 1134 : eq === 'barbell' ? 2268 : 2268,
    defaultBarWeightG: eq === 'barbell' ? 20412 : eq === 'ez_bar' ? 9072 : eq === 'trap_bar' ? 24948 : null,
    defaultRestSec: isCompound ? 120 : 75,
    isCompound,
    rankEligible: false,
    referenceCurveExerciseId: null,
    mappingConfidence: 'mapped',
    stressType: mapStressType(r),
    tendonMultiplier: isCompound ? 1.0 : 0.75,
    instructions: Array.isArray(r.instructions_en) ? r.instructions_en.join(' ') : r.description_en || '',
    tips: Array.isArray(r.tips_en) ? r.tips_en : undefined,
    media: getRepdbMedia(r, 'exact'),
    deprecatedAt: null,
    replacedById: null,
    clonedFromId: null,
    muscleWeights: mw,
    tendonWeights: tw,
  });
}

const combined = [...enrichedExisting, ...addedExercises];

// Ensure zero missing frames
const missingMedia = combined.filter((e) => !e.media || !Array.isArray(e.media.frames) || e.media.frames.length === 0).length;
const dualPoseCount = combined.filter((e) => e.media?.type === 'dual_pose_webp').length;
const singlePoseCount = combined.filter((e) => e.media?.type === 'single_pose_webp').length;

fs.writeFileSync(EXISTING_PATH, JSON.stringify(combined, null, 2) + '\n', 'utf8');

console.log({
  originalExisting: existing.length,
  matchedExact: exactCount,
  matchedFuzzy: fuzzyCount,
  matchedFallback: fallbackCount,
  addedFromRepDB: addedExercises.length,
  totalCatalog: combined.length,
  dualPoseAnimated: dualPoseCount,
  singlePoseStatic: singlePoseCount,
  missingMedia,
});
