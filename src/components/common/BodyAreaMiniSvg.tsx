import React, { useMemo } from 'react';
import Svg, { G, Path } from 'react-native-svg';

import { getBodyDataset } from '@/components/bodygraph/musclemap/data';
import type {
  BodyGender,
  BodyPartPathData,
  BodySide,
  BodyViewBox,
  MuscleSide,
  MuscleSlug,
} from '@/components/bodygraph/musclemap/types';
import type { BodyAreaId } from '@/types/domain';

export type MiniBodyAreaId = BodyAreaId | 'neck';

export interface BodyAreaMiniSpec {
  id: MiniBodyAreaId;
  label: string;
  /** Default view that shows this muscle most clearly. */
  side: BodySide;
  /** Primary MuscleMap slug(s) highlighted in accent color. */
  highlightSlugs: readonly MuscleSlug[];
  /**
   * Normalized square crop relative to the dataset's own viewBox so both male
   * and female figures frame the target muscle identically without clipping.
   * cx: center X as fraction of viewBox.width (0..1)
   * cy: center Y as fraction of viewBox.height (0..1)
   * span: square edge length as fraction of viewBox.width
   */
  crop: { cx: number; cy: number; span: number };
}

/** Primary anatomical regions drawn for the clean miniature character silhouette. */
const PRIMARY_SILHOUETTE_SLUGS: ReadonlySet<string> = new Set([
  'head',
  'neck',
  'trapezius',
  'deltoids',
  'chest',
  'biceps',
  'triceps',
  'forearm',
  'hands',
  'abs',
  'obliques',
  'upper-back',
  'rhomboids',
  'lower-back',
  'gluteal',
  'quadriceps',
  'adductors',
  'hamstring',
  'knees',
  'calves',
  'tibialis',
  'ankles',
  'feet',
]);

export const BODY_AREA_MINI_SPECS: Record<MiniBodyAreaId, BodyAreaMiniSpec> = {
  neck: {
    id: 'neck',
    label: 'Neck',
    side: 'front',
    highlightSlugs: ['neck'],
    crop: { cx: 0.5, cy: 0.145, span: 0.44 },
  },
  shoulders: {
    id: 'shoulders',
    label: 'Shoulders',
    side: 'front',
    highlightSlugs: ['deltoids'],
    crop: { cx: 0.5, cy: 0.222, span: 0.66 },
  },
  chest: {
    id: 'chest',
    label: 'Chest',
    side: 'front',
    highlightSlugs: ['chest'],
    crop: { cx: 0.5, cy: 0.252, span: 0.62 },
  },
  biceps: {
    id: 'biceps',
    label: 'Biceps',
    side: 'front',
    highlightSlugs: ['biceps'],
    crop: { cx: 0.5, cy: 0.285, span: 0.68 },
  },
  forearms: {
    id: 'forearms',
    label: 'Forearms',
    side: 'front',
    highlightSlugs: ['forearm'],
    crop: { cx: 0.5, cy: 0.39, span: 0.78 },
  },
  core: {
    id: 'core',
    label: 'Core',
    side: 'front',
    highlightSlugs: ['abs', 'obliques'],
    crop: { cx: 0.5, cy: 0.355, span: 0.6 },
  },
  quads: {
    id: 'quads',
    label: 'Quads',
    side: 'front',
    highlightSlugs: ['quadriceps'],
    crop: { cx: 0.5, cy: 0.562, span: 0.64 },
  },
  back: {
    id: 'back',
    label: 'Back',
    side: 'back',
    highlightSlugs: ['upper-back', 'rhomboids', 'lower-back', 'trapezius'],
    crop: { cx: 0.5, cy: 0.295, span: 0.72 },
  },
  triceps: {
    id: 'triceps',
    label: 'Triceps',
    side: 'back',
    highlightSlugs: ['triceps'],
    crop: { cx: 0.5, cy: 0.295, span: 0.68 },
  },
  glutes: {
    id: 'glutes',
    label: 'Glutes',
    side: 'back',
    highlightSlugs: ['gluteal'],
    crop: { cx: 0.5, cy: 0.475, span: 0.64 },
  },
  hamstrings: {
    id: 'hamstrings',
    label: 'Hamstrings',
    side: 'back',
    highlightSlugs: ['hamstring'],
    crop: { cx: 0.5, cy: 0.608, span: 0.64 },
  },
  calves: {
    id: 'calves',
    label: 'Calves',
    side: 'back',
    highlightSlugs: ['calves'],
    crop: { cx: 0.5, cy: 0.79, span: 0.62 },
  },
};

export function resolveMiniViewBox(
  datasetViewBox: BodyViewBox,
  spec: BodyAreaMiniSpec,
  variant: 'crop' | 'full'
): { x: number; y: number; width: number; height: number } {
  if (variant === 'full') {
    return {
      x: datasetViewBox.x,
      y: datasetViewBox.y,
      width: datasetViewBox.width,
      height: datasetViewBox.height,
    };
  }
  const sideLen = Math.round(datasetViewBox.width * spec.crop.span);
  const cx = datasetViewBox.x + datasetViewBox.width * spec.crop.cx;
  const cy = datasetViewBox.y + datasetViewBox.height * spec.crop.cy;
  return {
    x: Math.round(cx - sideLen / 2),
    y: Math.round(cy - sideLen / 2),
    width: sideLen,
    height: sideLen,
  };
}

function getPathsForSide(part: BodyPartPathData, side: MuscleSide): string[] {
  if (side === 'left') return [...part.left];
  if (side === 'right') return [...part.right];
  return [...part.common, ...part.left, ...part.right];
}

function isDarkHex(hex: string): boolean {
  const clean = hex.trim().replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 60;
}

export interface BodyAreaMiniSvgProps {
  area: MiniBodyAreaId;
  size?: number;
  /** Highlight fill for the target muscle (defaults to Sinew citron green `#E3FF1F`). */
  color?: string;
  /** Silhouette base color for non-target body regions. Auto-adapts on dark icon tints. */
  baseColor?: string;
  strokeColor?: string;
  /** Optional L/R highlight filter for unilateral measurements & symmetry alerts. */
  highlightSide?: MuscleSide;
  gender?: BodyGender;
  /** `'crop'` zooms squarely onto the target muscle for crisp 16–40px badges; `'full'` shows the entire character. */
  variant?: 'crop' | 'full';
  viewOverride?: BodySide;
}

/**
 * Miniature SVG human figure highlighting a single Sinew body area in accent green (`#E3FF1F`).
 * Reuses the bundled MIT `melihcolpan/MuscleMap` vector geometry — zero extra raster assets,
 * infinitely sharp at any DPI, and runtime-recolorable for dark/light/vivid/mono themes.
 */
export function BodyAreaMiniSvg({
  area,
  size = 24,
  color = '#E3FF1F',
  baseColor,
  strokeColor,
  highlightSide = 'both',
  gender = 'male',
  variant = 'crop',
  viewOverride,
}: BodyAreaMiniSvgProps) {
  const spec = BODY_AREA_MINI_SPECS[area];
  const viewSide = viewOverride ?? spec.side;

  // Smart default polarity so the icon stays legible even when placed on a solid citron pill (`color="#0C0C0D"`).
  const onLightAccent = isDarkHex(color);
  const resolvedBase = baseColor ?? (onLightAccent ? 'rgba(12,12,13,0.24)' : '#32323B');
  const resolvedStroke = strokeColor ?? (onLightAccent ? 'rgba(12,12,13,0.12)' : '#121216');

  const { viewBoxStr, basePaths, highlightPaths, strokeWidth, glowStrokeWidth } = useMemo(() => {
    const dataset = getBodyDataset(gender, viewSide);
    const vb = resolveMiniViewBox(dataset.viewBox, spec, variant);
    const targetSet = new Set<string>(spec.highlightSlugs);

    const bPaths: string[] = [];
    const hPaths: string[] = [];

    for (const part of dataset.parts) {
      if (!PRIMARY_SILHOUETTE_SLUGS.has(part.slug)) continue;
      const isTarget = targetSet.has(part.slug);
      if (!isTarget) {
        bPaths.push(...part.common, ...part.left, ...part.right);
        continue;
      }

      if (highlightSide === 'both') {
        hPaths.push(...getPathsForSide(part, 'both'));
      } else {
        // Put the opposite side into base silhouette so the character stays whole.
        const oppSide: MuscleSide = highlightSide === 'left' ? 'right' : 'left';
        bPaths.push(...part.common, ...getPathsForSide(part, oppSide));
        hPaths.push(...getPathsForSide(part, highlightSide));
      }
    }

    const scaleUnit = vb.width / 100;
    return {
      viewBoxStr: `${vb.x} ${vb.y} ${vb.width} ${vb.height}`,
      basePaths: bPaths,
      highlightPaths: hPaths,
      strokeWidth: Math.max(2, Number((scaleUnit * 0.95).toFixed(2))),
      glowStrokeWidth: Math.max(4, Number((scaleUnit * 2.1).toFixed(2))),
    };
  }, [gender, viewSide, spec, variant, highlightSide]);

  return (
    <Svg
      width={size}
      height={size}
      viewBox={viewBoxStr}
      preserveAspectRatio="xMidYMid meet"
      accessibilityLabel={`${spec.label} muscle icon`}>
      {/* Base character silhouette */}
      <G>
        {basePaths.map((d, idx) => (
          <Path
            key={`b${idx}`}
            d={d}
            fill={resolvedBase}
            stroke={resolvedStroke}
            strokeWidth={strokeWidth}
            strokeLinejoin="round"
          />
        ))}
      </G>

      {/* Soft halo stroke behind target muscle for readability at 16–32px */}
      {!onLightAccent && (
        <G>
          {highlightPaths.map((d, idx) => (
            <Path
              key={`g${idx}`}
              d={d}
              fill="none"
              stroke={color}
              strokeOpacity={0.34}
              strokeWidth={glowStrokeWidth}
              strokeLinejoin="round"
            />
          ))}
        </G>
      )}

      {/* Highlighted target muscle */}
      <G>
        {highlightPaths.map((d, idx) => (
          <Path
            key={`h${idx}`}
            d={d}
            fill={color}
            stroke={resolvedStroke}
            strokeWidth={Math.max(1.5, strokeWidth * 0.65)}
            strokeLinejoin="round"
          />
        ))}
      </G>
    </Svg>
  );
}
