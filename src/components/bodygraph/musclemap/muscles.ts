/**
 * MuscleMap metadata & Sinew mapping — ported from melihcolpan/MuscleMap (MIT License)
 * Copyright (c) 2026 Melih Colpan.
 */

import type { BodyAreaId } from '@/types/domain';
import type { BodySlug, MuscleSlug } from './types';

export const ALL_MUSCLES: readonly MuscleSlug[] = [
  'abs',
  'biceps',
  'calves',
  'chest',
  'deltoids',
  'feet',
  'forearm',
  'gluteal',
  'hamstring',
  'hands',
  'head',
  'knees',
  'lower-back',
  'obliques',
  'quadriceps',
  'tibialis',
  'trapezius',
  'triceps',
  'upper-back',
  'rotator-cuff',
  'serratus',
  'rhomboids',
  'ankles',
  'adductors',
  'neck',
  'hip-flexors',
  'upper-chest',
  'lower-chest',
  'inner-quad',
  'outer-quad',
  'upper-abs',
  'lower-abs',
  'front-deltoid',
  'rear-deltoid',
  'upper-trapezius',
  'lower-trapezius',
] as const;

export const MUSCLE_DISPLAY_NAMES: Record<MuscleSlug, string> = {
  abs: 'Abs',
  adductors: 'Adductors',
  ankles: 'Ankles',
  biceps: 'Biceps',
  calves: 'Calves',
  chest: 'Chest',
  deltoids: 'Deltoids',
  feet: 'Feet',
  forearm: 'Forearm',
  gluteal: 'Gluteal',
  hamstring: 'Hamstring',
  hands: 'Hands',
  head: 'Head',
  knees: 'Knees',
  'lower-back': 'Lower Back',
  neck: 'Neck',
  obliques: 'Obliques',
  quadriceps: 'Quadriceps',
  tibialis: 'Tibialis',
  trapezius: 'Trapezius',
  triceps: 'Triceps',
  'upper-back': 'Upper Back',
  'rotator-cuff': 'Rotator Cuff',
  'hip-flexors': 'Hip Flexors',
  serratus: 'Serratus',
  rhomboids: 'Rhomboids',
  'upper-chest': 'Upper Chest',
  'lower-chest': 'Lower Chest',
  'inner-quad': 'Inner Quad',
  'outer-quad': 'Outer Quad',
  'upper-abs': 'Upper Abs',
  'lower-abs': 'Lower Abs',
  'front-deltoid': 'Front Deltoid',
  'rear-deltoid': 'Rear Deltoid',
  'upper-trapezius': 'Upper Trapezius',
  'lower-trapezius': 'Lower Trapezius',
};

export const MUSCLE_SUB_GROUPS: Partial<Record<MuscleSlug, readonly MuscleSlug[]>> = {
  chest: ['upper-chest', 'lower-chest'],
  quadriceps: ['inner-quad', 'outer-quad', 'hip-flexors'],
  abs: ['upper-abs', 'lower-abs'],
  deltoids: ['front-deltoid', 'rear-deltoid'],
  trapezius: ['upper-trapezius', 'lower-trapezius'],
  obliques: ['serratus'],
  feet: ['ankles'],
  hamstring: ['adductors'],
  head: ['neck'],
};

export const MUSCLE_PARENT_GROUP: Partial<Record<MuscleSlug, MuscleSlug>> = {
  'upper-chest': 'chest',
  'lower-chest': 'chest',
  'inner-quad': 'quadriceps',
  'outer-quad': 'quadriceps',
  'hip-flexors': 'quadriceps',
  'upper-abs': 'abs',
  'lower-abs': 'abs',
  'front-deltoid': 'deltoids',
  'rear-deltoid': 'deltoids',
  'upper-trapezius': 'trapezius',
  'lower-trapezius': 'trapezius',
  serratus: 'obliques',
  ankles: 'feet',
  adductors: 'hamstring',
  neck: 'head',
};

/** Carved or overlay regions hosted inside another muscle's artwork. */
export const MUSCLE_REGION_HOST: Partial<Record<MuscleSlug, MuscleSlug>> = {
  rhomboids: 'trapezius',
  'rotator-cuff': 'upper-back',
};

/** Drawn on top of its host only when highlighted or selected. */
export const OVERLAY_REGIONS: ReadonlySet<MuscleSlug> = new Set(['rhomboids']);

/** Sub-groups rendered even in default mode; resolve taps to their parentGroup when sub-groups are hidden. */
export const ALWAYS_VISIBLE_SUB_GROUPS: ReadonlySet<MuscleSlug> = new Set([
  'ankles',
  'adductors',
  'neck',
]);

export function slugToMuscle(slug: BodySlug): MuscleSlug | null {
  return slug === 'hair' ? null : slug;
}

export function isCosmeticPart(muscle: MuscleSlug): boolean {
  return muscle === 'head';
}

export function isSubGroup(muscle: MuscleSlug): boolean {
  return Boolean(MUSCLE_PARENT_GROUP[muscle]);
}

export function isOverlayRegion(muscle: MuscleSlug): boolean {
  return OVERLAY_REGIONS.has(muscle);
}

export function isAlwaysVisibleSubGroup(muscle: MuscleSlug): boolean {
  return ALWAYS_VISIBLE_SUB_GROUPS.has(muscle);
}

export function getDefaultModeHost(muscle: MuscleSlug): MuscleSlug | null {
  if (isAlwaysVisibleSubGroup(muscle)) return MUSCLE_PARENT_GROUP[muscle] ?? null;
  return MUSCLE_REGION_HOST[muscle] ?? null;
}

/**
 * Clean mapping from MuscleMap's 36 anatomical slugs to Sinew's 11 ranked BodyAreaIds.
 * Structural/cosmetic parts (head, knees, hands, feet, ankles, neck) return null so
 * they render subtly in base graphite while still staying inspectable in Tendon mode.
 */
export const MUSCLE_TO_BODY_AREA: Record<MuscleSlug, BodyAreaId | null> = {
  chest: 'chest',
  'upper-chest': 'chest',
  'lower-chest': 'chest',

  'upper-back': 'back',
  'lower-back': 'back',
  trapezius: 'back',
  'upper-trapezius': 'back',
  'lower-trapezius': 'back',
  rhomboids: 'back',
  'rotator-cuff': 'shoulders',

  deltoids: 'shoulders',
  'front-deltoid': 'shoulders',
  'rear-deltoid': 'shoulders',

  biceps: 'biceps',
  triceps: 'triceps',
  forearm: 'forearms',

  abs: 'core',
  'upper-abs': 'core',
  'lower-abs': 'core',
  obliques: 'core',
  serratus: 'core',

  quadriceps: 'quads',
  'inner-quad': 'quads',
  'outer-quad': 'quads',
  'hip-flexors': 'quads',

  hamstring: 'hamstrings',
  adductors: 'hamstrings',

  gluteal: 'glutes',

  calves: 'calves',
  tibialis: 'calves',

  // Non-ranked structural regions
  head: null,
  neck: null,
  hands: null,
  knees: null,
  ankles: null,
  feet: null,
};

export const BODY_AREA_TO_MUSCLES: Record<BodyAreaId, MuscleSlug[]> = {
  chest: ['chest', 'upper-chest', 'lower-chest'],
  back: ['upper-back', 'lower-back', 'trapezius', 'upper-trapezius', 'lower-trapezius', 'rhomboids'],
  shoulders: ['deltoids', 'front-deltoid', 'rear-deltoid', 'rotator-cuff'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  forearms: ['forearm'],
  core: ['abs', 'upper-abs', 'lower-abs', 'obliques', 'serratus'],
  quads: ['quadriceps', 'inner-quad', 'outer-quad', 'hip-flexors'],
  hamstrings: ['hamstring', 'adductors'],
  glutes: ['gluteal'],
  calves: ['calves', 'tibialis'],
};

/** Optional hint mapping non-ranked joint/tendon slugs directly to Sinew tendon anchors. */
export const STRUCTURAL_SLUG_TO_TENDON: Partial<Record<MuscleSlug, string>> = {
  knees: 'knee_patellar_quad',
  ankles: 'ankle_achilles',
  hands: 'wrist_grip',
  'rotator-cuff': 'shoulder_complex',
  'lower-back': 'spine_core',
};
