/**
 * MuscleMap SVG dataset registry — MIT License, Copyright (c) 2026 Melih Colpan
 * Source: https://github.com/melihcolpan/MuscleMap
 */

import femaleBackRaw from './data/femaleBack.json';
import femaleFrontRaw from './data/femaleFront.json';
import maleBackRaw from './data/maleBack.json';
import maleFrontRaw from './data/maleFront.json';
import type { BodyDataset, BodyGender, BodySide, BodyViewBox } from './types';

export const MUSCLEMAP_DATASETS: Record<BodyGender, Record<BodySide, BodyDataset>> = {
  male: {
    front: maleFrontRaw as BodyDataset,
    back: maleBackRaw as BodyDataset,
  },
  female: {
    front: femaleFrontRaw as BodyDataset,
    back: femaleBackRaw as BodyDataset,
  },
};

export function getBodyDataset(gender: BodyGender, side: BodySide): BodyDataset {
  return MUSCLEMAP_DATASETS[gender][side];
}

export function formatViewBox(vb: BodyViewBox): string {
  return `${vb.x} ${vb.y} ${vb.width} ${vb.height}`;
}
