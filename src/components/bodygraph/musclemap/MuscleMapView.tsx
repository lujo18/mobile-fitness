/**
 * MuscleMapView — React Native / SVG parity for melihcolpan/MuscleMap (BodyView + BodyRenderer).
 * Copyright (c) 2026 Melih Colpan. Licensed under the MIT License.
 * https://github.com/melihcolpan/MuscleMap
 */

import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import { formatViewBox, getBodyDataset } from './data';
import { BODY_VIEW_STYLES } from './heatmap';
import {
  getDefaultModeHost,
  isAlwaysVisibleSubGroup,
  isOverlayRegion,
  isSubGroup,
  MUSCLE_DISPLAY_NAMES,
  MUSCLE_PARENT_GROUP,
  MUSCLE_REGION_HOST,
  slugToMuscle,
} from './muscles';
import type {
  BodyGender,
  BodySlug,
  BodyViewStyle,
  GradientDirection,
  MuscleFill,
  MuscleHighlight,
  MuscleSide,
  MuscleSlug,
} from './types';

export interface MuscleMapViewProps {
  gender?: BodyGender;
  side?: 'front' | 'back';
  width?: number;
  height?: number;
  style?: BodyViewStyle;
  /** Per-muscle highlight definitions (solid color, linear gradient, or radial gradient). */
  highlights?: Partial<Record<MuscleSlug, MuscleHighlight>>;
  /** Optional per-muscle, per-side solid color override (renders distinct L vs R halves simultaneously). */
  splitSideColors?: Partial<Record<MuscleSlug, { left?: string; right?: string }>>;
  /** Selected muscles (multi-select supported). */
  selectedMuscles?: readonly MuscleSlug[];
  /** Show fine anatomical sub-groups (upper/lower chest, inner/outer quad, serratus, etc.). */
  showSubGroups?: boolean;
  /** Global opacity multiplier applied to muscle paths (useful when spotlighting tendon anchors). */
  muscleOpacity?: number;
  /** Enables a subtle opacity pulse on selected muscles. */
  pulseSelected?: boolean;
  /** Enables zoom controls (+ / − / reset) safe on iOS, Android, and Web. */
  zoomable?: boolean;
  minZoom?: number;
  maxZoom?: number;
  /** Shows a floating tooltip chip for the focused muscle when provided. */
  tooltipText?: string | null;
  /** Callback when a muscle region is tapped (receives resolved muscle + left/right/both side). */
  onPressMuscle?: (muscle: MuscleSlug, side: MuscleSide) => void;
  /** Optional long-press handler matching MuscleMap `onMuscleLongPressed`. */
  onLongPressMuscle?: (muscle: MuscleSlug, side: MuscleSide) => void;
  /** Render extra SVG nodes (e.g. Sinew Tendon Anchor Rings) inside the exact same viewBox. */
  overlayChildren?: React.ReactNode;
  accessibilityLabel?: string;
}

function directionCoords(dir: GradientDirection = 'topToBottom') {
  switch (dir) {
    case 'bottomToTop':
      return { x1: '0%', y1: '100%', x2: '0%', y2: '0%' };
    case 'leftToRight':
      return { x1: '0%', y1: '0%', x2: '100%', y2: '0%' };
    case 'rightToLeft':
      return { x1: '100%', y1: '0%', x2: '0%', y2: '0%' };
    case 'topToBottom':
    default:
      return { x1: '0%', y1: '0%', x2: '0%', y2: '100%' };
  }
}

function isSideHighlighted(hl: MuscleHighlight | undefined, pathSide: MuscleSide): boolean {
  if (!hl) return false;
  if (!hl.side || hl.side === 'both') return true;
  if (pathSide === 'both') return true;
  return hl.side === pathSide;
}

export function MuscleMapView({
  gender = 'male',
  side = 'front',
  width = 236,
  height = 415,
  style = BODY_VIEW_STYLES.citronCadre,
  highlights = {},
  splitSideColors = {},
  selectedMuscles = [],
  showSubGroups = false,
  muscleOpacity = 1,
  pulseSelected = false,
  zoomable = false,
  minZoom = 1,
  maxZoom = 2.6,
  tooltipText = null,
  onPressMuscle,
  onLongPressMuscle,
  overlayChildren,
  accessibilityLabel = 'Interactive body muscle map',
}: MuscleMapViewProps) {
  const dataset = getBodyDataset(gender, side);
  const viewBoxStr = formatViewBox(dataset.viewBox);
  const hideSubGroups = !showSubGroups;

  const selectedSet = useMemo(() => new Set(selectedMuscles), [selectedMuscles]);
  const [zoom, setZoom] = useState(1);
  const lastTapRef = useRef<number>(0);

  // Subtle selection pulse using RN Animated (native driver friendly on web & native)
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!pulseSelected || selectedMuscles.length === 0) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.72, duration: 750, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulseSelected, selectedMuscles.length, pulseAnim]);

  // Build SVG gradient <Defs> for any linearGradient / radialGradient highlights
  const gradientDefs = useMemo(() => {
    const defs: Array<{ id: string; fill: Exclude<MuscleFill, { kind: 'color' }> }> = [];
    const seen = new Set<string>();
    for (const hl of Object.values(highlights)) {
      if (!hl || hl.fill.kind === 'color') continue;
      const gid = `mm_grad_${hl.muscle}`;
      if (seen.has(gid)) continue;
      seen.add(gid);
      defs.push({ id: gid, fill: hl.fill });
    }
    return defs;
  }, [highlights]);

  const resolveFillAndOpacity = (
    slug: BodySlug,
    pathSide: MuscleSide
  ): { fill: string; opacity: number; isSelected: boolean; resolvedMuscle: MuscleSlug | null } => {
    if (slug === 'hair') {
      return { fill: style.hairColor, opacity: 1, isSelected: false, resolvedMuscle: null };
    }
    const muscle = slugToMuscle(slug);
    if (!muscle) {
      return { fill: style.defaultFillColor, opacity: 1, isSelected: false, resolvedMuscle: null };
    }
    if (muscle === 'head') {
      return { fill: style.headColor, opacity: 1, isSelected: false, resolvedMuscle: 'head' };
    }

    const defaultHost = hideSubGroups ? getDefaultModeHost(muscle) : null;
    const resolvedMuscle = defaultHost ?? muscle;
    const isSelected = selectedSet.has(muscle) || (defaultHost !== null && selectedSet.has(defaultHost));

    const splitOverride =
      pathSide === 'left' || pathSide === 'right' ? splitSideColors[muscle]?.[pathSide] : undefined;
    if (splitOverride) {
      return { fill: splitOverride, opacity: 0.96, isSelected, resolvedMuscle };
    }

    const ownHighlight = highlights[muscle];
    const parentOrHost = MUSCLE_PARENT_GROUP[muscle] ?? MUSCLE_REGION_HOST[muscle];
    const inheritedHighlight = parentOrHost ? highlights[parentOrHost] : undefined;
    const activeHighlight =
      isSideHighlighted(ownHighlight, pathSide)
        ? ownHighlight
        : isSideHighlighted(inheritedHighlight, pathSide)
          ? inheritedHighlight
          : undefined;

    if (activeHighlight) {
      const fillStr =
        activeHighlight.fill.kind === 'color'
          ? activeHighlight.fill.color
          : `url(#mm_grad_${activeHighlight.muscle})`;
      return {
        fill: fillStr,
        opacity: activeHighlight.opacity ?? 1,
        isSelected,
        resolvedMuscle,
      };
    }

    if (isSelected) {
      return { fill: style.selectionColor, opacity: 1, isSelected: true, resolvedMuscle };
    }

    const isStructural =
      muscle === 'hands' || muscle === 'feet' || muscle === 'knees' || muscle === 'ankles' || muscle === 'neck';
    return {
      fill: isStructural && style.cosmeticColor ? style.cosmeticColor : style.defaultFillColor,
      opacity: 1,
      isSelected: false,
      resolvedMuscle,
    };
  };

  // Match BodyRenderer.swift render order & visibility rules
  const renderedParts = useMemo(() => {
    const base: typeof dataset.parts = [];
    const overlays: typeof dataset.parts = [];

    for (const part of dataset.parts) {
      const muscle = slugToMuscle(part.slug);
      if (hideSubGroups && muscle && isSubGroup(muscle) && !isAlwaysVisibleSubGroup(muscle)) {
        continue;
      }
      if (muscle && isOverlayRegion(muscle)) {
        const hl = highlights[muscle];
        if (!hl && !selectedSet.has(muscle)) continue;
        overlays.push(part);
        continue;
      }
      base.push(part);
    }
    return [...base, ...overlays];
  }, [dataset.parts, hideSubGroups, highlights, selectedSet]);

  const handleBackgroundDoubleTap = () => {
    if (!zoomable) return;
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      setZoom((z) => (z > 1.05 ? 1 : Math.min(maxZoom, 1.85)));
    }
    lastTapRef.current = now;
  };

  const scaledW = Math.round(width * zoom);
  const scaledH = Math.round(height * zoom);

  const svgElement = (
    <Svg
      width={scaledW}
      height={scaledH}
      viewBox={viewBoxStr}
      accessibilityLabel={accessibilityLabel}>
      {gradientDefs.length > 0 && (
        <Defs>
          {gradientDefs.map(({ id, fill }) => {
            if (fill.kind === 'linearGradient') {
              const coords = directionCoords(fill.direction);
              return (
                <LinearGradient key={id} id={id} {...coords}>
                  {fill.colors.map((c, idx) => (
                    <Stop
                      key={idx}
                      offset={`${(idx / Math.max(1, fill.colors.length - 1)) * 100}%`}
                      stopColor={c}
                    />
                  ))}
                </LinearGradient>
              );
            }
            return (
              <RadialGradient
                key={id}
                id={id}
                cx={fill.cx ?? '50%'}
                cy={fill.cy ?? '50%'}
                r={fill.r ?? '55%'}>
                {fill.colors.map((c, idx) => (
                  <Stop
                    key={idx}
                    offset={`${(idx / Math.max(1, fill.colors.length - 1)) * 100}%`}
                    stopColor={c}
                  />
                ))}
              </RadialGradient>
            );
          })}
        </Defs>
      )}

      <G opacity={muscleOpacity}>
        {renderedParts.map((part) => {
          const sideEntries: Array<{ side: MuscleSide; paths: string[] }> = [
            { side: 'both', paths: part.common },
            { side: 'left', paths: part.left },
            { side: 'right', paths: part.right },
          ];

          return sideEntries.map(({ side: pathSide, paths }) =>
            paths.map((d, idx) => {
              const { fill, opacity, isSelected, resolvedMuscle } = resolveFillAndOpacity(
                part.slug,
                pathSide
              );
              const isInteractive = Boolean(onPressMuscle && resolvedMuscle && resolvedMuscle !== 'head');
              const label =
                resolvedMuscle && resolvedMuscle !== 'head'
                  ? pathSide === 'both'
                    ? MUSCLE_DISPLAY_NAMES[resolvedMuscle]
                    : `${MUSCLE_DISPLAY_NAMES[resolvedMuscle]}, ${pathSide}`
                  : undefined;

              return (
                <Path
                  key={`${part.slug}_${pathSide}_${idx}`}
                  d={d}
                  fill={fill}
                  fillOpacity={opacity}
                  stroke={isSelected ? style.selectionStrokeColor : style.strokeColor}
                  strokeWidth={isSelected ? style.selectionStrokeWidth : style.strokeWidth}
                  strokeLinejoin="round"
                  accessibilityLabel={label}
                  onPress={
                    isInteractive && resolvedMuscle
                      ? () => onPressMuscle?.(resolvedMuscle, pathSide)
                      : undefined
                  }
                  onLongPress={
                    onLongPressMuscle && resolvedMuscle && resolvedMuscle !== 'head'
                      ? () => onLongPressMuscle(resolvedMuscle, pathSide)
                      : undefined
                  }
                />
              );
            })
          );
        })}
      </G>

      {overlayChildren}
    </Svg>
  );

  return (
    <View style={{ alignItems: 'center', width: '100%' }}>
      {tooltipText ? (
        <View
          style={{
            marginBottom: 4,
            backgroundColor: '#262629',
            borderRadius: 9999,
            borderWidth: 0.75,
            borderColor: 'rgba(227,255,31,0.45)',
            paddingHorizontal: 10,
            paddingVertical: 3,
          }}>
          <Text style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.3 }}>
            {tooltipText}
          </Text>
        </View>
      ) : null}

      <Pressable
        onPress={zoomable ? handleBackgroundDoubleTap : undefined}
        style={{
          width: zoomable ? width : undefined,
          height: zoomable ? height : undefined,
          overflow: zoomable ? 'hidden' : 'visible',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {pulseSelected ? (
          <Animated.View style={{ opacity: pulseAnim }}>{svgElement}</Animated.View>
        ) : (
          svgElement
        )}
      </Pressable>

      {zoomable && (
        <View
          style={{
            position: 'absolute',
            bottom: 4,
            right: 4,
            flexDirection: 'row',
            gap: 4,
            backgroundColor: 'rgba(27,27,29,0.9)',
            borderRadius: 9999,
            borderWidth: 0.5,
            borderColor: '#303034',
            paddingHorizontal: 6,
            paddingVertical: 4,
          }}>
          <Pressable
            accessibilityLabel="Zoom out body map"
            onPress={() => setZoom((z) => Math.max(minZoom, Number((z - 0.35).toFixed(2))))}
            style={{ padding: 3 }}>
            <ZoomOut size={13} color={zoom > minZoom ? '#FFFFFF' : '#6C6C73'} />
          </Pressable>
          <Pressable
            accessibilityLabel="Zoom in body map"
            onPress={() => setZoom((z) => Math.min(maxZoom, Number((z + 0.35).toFixed(2))))}
            style={{ padding: 3 }}>
            <ZoomIn size={13} color={zoom < maxZoom ? '#E3FF1F' : '#6C6C73'} />
          </Pressable>
          {zoom > 1.01 && (
            <Pressable
              accessibilityLabel="Reset body map zoom"
              onPress={() => setZoom(1)}
              style={{ padding: 3 }}>
              <RotateCcw size={13} color="#A9A9AF" />
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
