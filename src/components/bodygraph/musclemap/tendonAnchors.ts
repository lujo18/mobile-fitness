/**
 * Tendon anchor coordinates calibrated mathematically to melihcolpan/MuscleMap
 * exact BodyViewBox coordinate spaces (maleFront, maleBack, femaleFront, femaleBack).
 */

import type { BodyGender, BodySide, BodyTendonAnchor } from './types';

export const MUSCLEMAP_TENDON_ANCHORS: Record<
  BodyGender,
  Record<BodySide, BodyTendonAnchor[]>
> = {
  male: {
    front: [
      { id: 'shoulder_complex', x: 244, y: 342, short: 'Shldr L' },
      { id: 'shoulder_complex', x: 486, y: 342, short: 'Shldr R' },
      { id: 'elbow_anterior_flexor', x: 207, y: 502, short: 'Elbow L' },
      { id: 'elbow_anterior_flexor', x: 520, y: 502, short: 'Elbow R' },
      { id: 'wrist_grip', x: 134, y: 688, short: 'Wrist L' },
      { id: 'wrist_grip', x: 594, y: 688, short: 'Wrist R' },
      { id: 'knee_patellar_quad', x: 296, y: 1012, short: 'Knee L' },
      { id: 'knee_patellar_quad', x: 432, y: 1012, short: 'Knee R' },
    ],
    back: [
      { id: 'elbow_posterior_extensor', x: 920, y: 528, short: 'Tri L' },
      { id: 'elbow_posterior_extensor', x: 1247, y: 528, short: 'Tri R' },
      { id: 'spine_core', x: 1083, y: 566, short: 'Spine' },
      { id: 'hip_posterior', x: 1083, y: 704, short: 'Hip' },
      { id: 'ankle_achilles', x: 1006, y: 1290, short: 'Achilles L' },
      { id: 'ankle_achilles', x: 1161, y: 1290, short: 'Achilles R' },
    ],
  },
  female: {
    front: [
      { id: 'shoulder_complex', x: 206, y: 325, short: 'Shldr L' },
      { id: 'shoulder_complex', x: 435, y: 325, short: 'Shldr R' },
      { id: 'elbow_anterior_flexor', x: 180, y: 484, short: 'Elbow L' },
      { id: 'elbow_anterior_flexor', x: 461, y: 484, short: 'Elbow R' },
      { id: 'wrist_grip', x: 76, y: 650, short: 'Wrist L' },
      { id: 'wrist_grip', x: 564, y: 650, short: 'Wrist R' },
      { id: 'knee_patellar_quad', x: 265, y: 1026, short: 'Knee L' },
      { id: 'knee_patellar_quad', x: 376, y: 1026, short: 'Knee R' },
    ],
    back: [
      { id: 'elbow_posterior_extensor', x: 999, y: 490, short: 'Tri L' },
      { id: 'elbow_posterior_extensor', x: 1286, y: 490, short: 'Tri R' },
      { id: 'spine_core', x: 1143, y: 562, short: 'Spine' },
      { id: 'hip_posterior', x: 1143, y: 696, short: 'Hip' },
      { id: 'ankle_achilles', x: 1092, y: 1372, short: 'Achilles L' },
      { id: 'ankle_achilles', x: 1193, y: 1372, short: 'Achilles R' },
    ],
  },
};
