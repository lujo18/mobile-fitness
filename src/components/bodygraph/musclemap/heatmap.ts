/**
 * MuscleMap heatmap color scales, interpolation curves, and undo/redo selection history.
 * Ported from melihcolpan/MuscleMap (MIT License, Copyright (c) 2026 Melih Colpan).
 */

import type {
  BodyViewStyle,
  ColorInterpolation,
  HeatmapColorScale,
  HeatmapConfiguration,
  MuscleHighlight,
  MuscleIntensity,
  MuscleSlug,
} from './types';

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

export function applyInterpolation(interp: ColorInterpolation, t: number): number {
  const c = clamp01(t);
  switch (interp.kind) {
    case 'linear':
      return c;
    case 'easeIn':
      return c * c;
    case 'easeOut':
      return 1 - (1 - c) * (1 - c);
    case 'easeInOut':
      return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
    case 'step': {
      if (interp.count <= 0) return c;
      // Match SwiftUI stepped curve: floor(c * count) / count, clamped to [0, 1]
      return Math.min(1, Math.floor(c * interp.count) / interp.count);
    }
    case 'custom':
      return clamp01(interp.curve(c));
  }
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

export function parseHexColor(hex: string): RGB {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean.slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return { r: 128, g: 128, b: 128 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex({ r, g, b }: RGB): string {
  const to2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`.toUpperCase();
}

export function interpolateHex(fromHex: string, toHex: string, fraction: number): string {
  const f = clamp01(fraction);
  const a = parseHexColor(fromHex);
  const b = parseHexColor(toHex);
  return rgbToHex({
    r: a.r + (b.r - a.r) * f,
    g: a.g + (b.g - a.g) * f,
    b: a.b + (b.b - a.b) * f,
  });
}

export function sampleColorScale(
  scale: HeatmapColorScale,
  intensity: number,
  overrideInterpolation?: ColorInterpolation
): string {
  if (scale.colors.length === 0) return '#666670';
  if (scale.colors.length === 1) return scale.colors[0];

  const interp =
    overrideInterpolation && overrideInterpolation.kind !== 'linear'
      ? overrideInterpolation
      : scale.interpolation;
  const curved = applyInterpolation(interp, intensity);
  const scaledIndex = curved * (scale.colors.length - 1);
  const lowerIndex = Math.floor(scaledIndex);
  const upperIndex = Math.min(lowerIndex + 1, scale.colors.length - 1);
  const fraction = scaledIndex - lowerIndex;

  if (fraction < 0.01) return scale.colors[lowerIndex];
  return interpolateHex(scale.colors[lowerIndex], scale.colors[upperIndex], fraction);
}

/** Preset color scales (Citron Cadre default + full MuscleMap parity scales). */
export const HEATMAP_SCALES: Record<
  'citron' | 'citronStepped' | 'workout' | 'workoutStepped' | 'thermal' | 'thermalSmooth' | 'medical' | 'monochrome',
  HeatmapColorScale
> = {
  /** Sinew Citron Cadre freshness/load ramp: graphite -> olive -> bright citron. */
  citron: {
    id: 'citron',
    colors: ['#585863', '#7E8F2C', '#B6CC22', '#E3FF1F'],
    interpolation: { kind: 'linear' },
  },
  citronStepped: {
    id: 'citronStepped',
    colors: ['#585863', '#96AB24', '#C4DC20', '#E3FF1F'],
    interpolation: { kind: 'step', count: 4 },
  },
  workout: {
    id: 'workout',
    colors: ['#C7C7CC', '#FFD60A', '#FF9F0A', '#FF453A'],
    interpolation: { kind: 'linear' },
  },
  workoutStepped: {
    id: 'workoutStepped',
    colors: ['#C7C7CC', '#FFD60A', '#FF9F0A', '#FF453A'],
    interpolation: { kind: 'step', count: 5 },
  },
  thermal: {
    id: 'thermal',
    colors: ['#0A84FF', '#30D158', '#FFD60A', '#FF453A'],
    interpolation: { kind: 'linear' },
  },
  thermalSmooth: {
    id: 'thermalSmooth',
    colors: ['#0A84FF', '#30D158', '#FFD60A', '#FF453A'],
    interpolation: { kind: 'easeInOut' },
  },
  medical: {
    id: 'medical',
    colors: ['#30D158', '#FFD60A', '#FF453A'],
    interpolation: { kind: 'linear' },
  },
  monochrome: {
    id: 'monochrome',
    colors: ['#D9D9DF', '#262629'],
    interpolation: { kind: 'linear' },
  },
};

export function buildHeatmapHighlights(
  data: MuscleIntensity[],
  config: HeatmapConfiguration
): Partial<Record<MuscleSlug, MuscleHighlight>> {
  const result: Partial<Record<MuscleSlug, MuscleHighlight>> = {};
  const lowFactor = config.gradientLowIntensityFactor ?? 0.3;

  for (const entry of data) {
    if (config.threshold !== undefined && entry.intensity < config.threshold) continue;
    if (entry.color) {
      result[entry.muscle] = {
        muscle: entry.muscle,
        fill: { kind: 'color', color: entry.color },
        side: entry.side,
        opacity: 1,
      };
      continue;
    }
    if (config.isGradientFillEnabled) {
      const highColor = sampleColorScale(config.colorScale, entry.intensity, config.interpolation);
      const lowColor = sampleColorScale(
        config.colorScale,
        entry.intensity * lowFactor,
        config.interpolation
      );
      result[entry.muscle] = {
        muscle: entry.muscle,
        fill: {
          kind: 'linearGradient',
          colors: [lowColor, highColor],
          direction: config.gradientDirection ?? 'topToBottom',
        },
        side: entry.side,
        opacity: 1,
      };
    } else {
      const color = sampleColorScale(config.colorScale, entry.intensity, config.interpolation);
      result[entry.muscle] = {
        muscle: entry.muscle,
        fill: { kind: 'color', color },
        side: entry.side,
        opacity: 1,
      };
    }
  }
  return result;
}

/** Convenience mapper for discrete 0..4 intensity levels (MuscleMap `.intensities(...)` parity). */
export function buildDiscreteIntensityHighlights(
  levels: Partial<Record<MuscleSlug, number>>,
  colorScale: HeatmapColorScale = HEATMAP_SCALES.workout
): Partial<Record<MuscleSlug, MuscleHighlight>> {
  const entries: MuscleIntensity[] = [];
  for (const [slug, level] of Object.entries(levels)) {
    if (level === undefined) continue;
    entries.push({
      muscle: slug as MuscleSlug,
      intensity: Math.min(4, Math.max(0, level)) / 4,
    });
  }
  return buildHeatmapHighlights(entries, { colorScale });
}

/** Preset visual styles matching MuscleMap `BodyViewStyle` + Sinew Citron Cadre default. */
export const BODY_VIEW_STYLES: Record<
  'citronCadre' | 'default' | 'minimal' | 'neon' | 'medical',
  BodyViewStyle
> = {
  citronCadre: {
    defaultFillColor: '#484852',
    strokeColor: '#121216',
    strokeWidth: 2,
    selectionColor: '#E3FF1F',
    selectionStrokeColor: '#E3FF1F',
    selectionStrokeWidth: 4.5,
    headColor: '#2A2A31',
    hairColor: '#1F1F24',
    cosmeticColor: '#303038',
    backgroundColor: '#121214',
    shadowColor: '#E3FF1F',
    shadowOpacity: 0.2,
  },
  default: {
    defaultFillColor: '#C7C7C7',
    strokeColor: 'transparent',
    strokeWidth: 0,
    selectionColor: '#34C759',
    selectionStrokeColor: '#34C759',
    selectionStrokeWidth: 3.5,
    headColor: '#BFBFBF',
    hairColor: '#404040',
  },
  minimal: {
    defaultFillColor: '#E0E0E0',
    strokeColor: '#B3B3B3',
    strokeWidth: 1.5,
    selectionColor: '#34C759',
    selectionStrokeColor: '#34C759',
    selectionStrokeWidth: 3,
    headColor: '#D4D4D8',
    hairColor: '#52525B',
  },
  neon: {
    defaultFillColor: '#262626',
    strokeColor: '#4D4D4D',
    strokeWidth: 1.5,
    selectionColor: '#00E5FF',
    selectionStrokeColor: '#00E5FF',
    selectionStrokeWidth: 4,
    headColor: '#333333',
    hairColor: '#1A1A1A',
    backgroundColor: '#0A0A0D',
  },
  medical: {
    defaultFillColor: '#E6EBF2',
    strokeColor: '#B3BFCC',
    strokeWidth: 1.5,
    selectionColor: '#007AFF',
    selectionStrokeColor: '#007AFF',
    selectionStrokeWidth: 4,
    headColor: '#D9DEE6',
    hairColor: '#4D5259',
  },
};

/** Pure undo/redo selection history stack matching MuscleMap `SelectionHistory`. */
export class SelectionHistory {
  public readonly maxEntries: number;
  private undoStack: MuscleSlug[][] = [];
  private redoStack: MuscleSlug[][] = [];
  private current: MuscleSlug[] = [];

  constructor(maxEntries = 50) {
    this.maxEntries = maxEntries;
  }

  private sameSet(a: readonly MuscleSlug[], b: readonly MuscleSlug[]): boolean {
    if (a.length !== b.length) return false;
    const setA = new Set(a);
    return b.every((item) => setA.has(item));
  }

  push(selection: MuscleSlug[]): void {
    const unique = Array.from(new Set(selection));
    if (this.sameSet(unique, this.current)) return;
    this.undoStack.push(this.current);
    if (this.undoStack.length > this.maxEntries) this.undoStack.shift();
    this.current = unique;
    this.redoStack = [];
  }

  undo(): MuscleSlug[] | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(this.current);
    this.current = prev;
    return [...prev];
  }

  redo(): MuscleSlug[] | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(this.current);
    this.current = next;
    return [...next];
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  get value(): MuscleSlug[] {
    return [...this.current];
  }
}
