/**
 * MuscleMap — React Native port of melihcolpan/MuscleMap
 * Copyright (c) 2026 Melih Colpan. Licensed under the MIT License.
 * https://github.com/melihcolpan/MuscleMap
 */

export type BodyGender = 'male' | 'female';
export type BodySide = 'front' | 'back';
export type MuscleSide = 'left' | 'right' | 'both';

export type MuscleSlug =
  | 'abs'
  | 'biceps'
  | 'calves'
  | 'chest'
  | 'deltoids'
  | 'feet'
  | 'forearm'
  | 'gluteal'
  | 'hamstring'
  | 'hands'
  | 'head'
  | 'knees'
  | 'lower-back'
  | 'obliques'
  | 'quadriceps'
  | 'tibialis'
  | 'trapezius'
  | 'triceps'
  | 'upper-back'
  // Extended groups
  | 'rotator-cuff'
  | 'serratus'
  | 'rhomboids'
  // Sub-groups
  | 'ankles'
  | 'adductors'
  | 'neck'
  | 'hip-flexors'
  | 'upper-chest'
  | 'lower-chest'
  | 'inner-quad'
  | 'outer-quad'
  | 'upper-abs'
  | 'lower-abs'
  | 'front-deltoid'
  | 'rear-deltoid'
  | 'upper-trapezius'
  | 'lower-trapezius';

export type BodySlug = MuscleSlug | 'hair';

export interface BodyViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BodyPartPathData {
  slug: BodySlug;
  common: string[];
  left: string[];
  right: string[];
}

export interface BodyDataset {
  license: string;
  viewBox: BodyViewBox;
  parts: BodyPartPathData[];
}

export type GradientDirection = 'topToBottom' | 'bottomToTop' | 'leftToRight' | 'rightToLeft';

export type MuscleFill =
  | { kind: 'color'; color: string }
  | { kind: 'linearGradient'; colors: string[]; direction?: GradientDirection }
  | {
      kind: 'radialGradient';
      colors: string[];
      cx?: string;
      cy?: string;
      r?: string;
    };

export interface MuscleHighlight {
  muscle: MuscleSlug;
  fill: MuscleFill;
  /** Optional side filter; defaults to `'both'` (applies to left, right, and common paths). */
  side?: MuscleSide;
  opacity?: number;
}

export interface MuscleIntensity {
  muscle: MuscleSlug;
  /** Normalized intensity in range 0..1. */
  intensity: number;
  side?: MuscleSide;
  /** Optional explicit color override ignoring the heatmap scale. */
  color?: string;
}

export type ColorInterpolation =
  | { kind: 'linear' }
  | { kind: 'easeIn' }
  | { kind: 'easeOut' }
  | { kind: 'easeInOut' }
  | { kind: 'step'; count: number }
  | { kind: 'custom'; curve: (t: number) => number };

export interface HeatmapColorScale {
  id: string;
  colors: string[];
  interpolation: ColorInterpolation;
}

export interface HeatmapConfiguration {
  colorScale: HeatmapColorScale;
  interpolation?: ColorInterpolation;
  /** Minimum intensity (0..1) below which muscles stay unhighlighted. */
  threshold?: number;
  /** Fill muscles with an intra-muscle linear gradient based on intensity. */
  isGradientFillEnabled?: boolean;
  gradientDirection?: GradientDirection;
  gradientLowIntensityFactor?: number;
}

export interface BodyViewStyle {
  defaultFillColor: string;
  strokeColor: string;
  strokeWidth: number;
  selectionColor: string;
  selectionStrokeColor: string;
  selectionStrokeWidth: number;
  headColor: string;
  hairColor: string;
  cosmeticColor?: string;
  backgroundColor?: string;
  shadowColor?: string;
  shadowOpacity?: number;
}

export interface BodyTendonAnchor {
  id: string;
  x: number;
  y: number;
  short: string;
}
