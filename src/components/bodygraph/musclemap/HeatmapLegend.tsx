/**
 * HeatmapLegend — React Native parity for MuscleMap HeatmapLegendView.
 * Copyright (c) 2026 Melih Colpan. Licensed under the MIT License.
 */

import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { sampleColorScale } from './heatmap';
import type { ColorInterpolation, HeatmapColorScale } from './types';

export interface HeatmapLegendProps {
  colorScale: HeatmapColorScale;
  interpolation?: ColorInterpolation;
  orientation?: 'horizontal' | 'vertical';
  barThickness?: number;
  width?: number;
  height?: number;
  labelMin?: string;
  labelMax?: string;
  steps?: number;
  textColor?: string;
}

export function HeatmapLegend({
  colorScale,
  interpolation,
  orientation = 'horizontal',
  barThickness = 10,
  width = 190,
  height = 140,
  labelMin = 'Low',
  labelMax = 'High',
  steps = 28,
  textColor = '#A9A9AF',
}: HeatmapLegendProps) {
  const safeSteps = Math.max(2, steps);
  const swatches = Array.from({ length: safeSteps }, (_, i) => {
    const t = i / (safeSteps - 1);
    return sampleColorScale(colorScale, t, interpolation);
  });

  if (orientation === 'vertical') {
    const stepH = height / safeSteps;
    return (
      <View
        accessible
        accessibilityLabel="Heatmap intensity legend"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ height, justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <Text style={{ color: textColor, fontSize: 10, fontWeight: '700' }}>{labelMax}</Text>
          <Text style={{ color: textColor, fontSize: 10, fontWeight: '700' }}>{labelMin}</Text>
        </View>
        <View style={{ borderRadius: barThickness / 3, overflow: 'hidden' }}>
          <Svg width={barThickness} height={height}>
            {swatches.map((color, i) => (
              <Rect
                key={i}
                x={0}
                y={(safeSteps - 1 - i) * stepH}
                width={barThickness}
                height={stepH + 0.8}
                fill={color}
              />
            ))}
          </Svg>
        </View>
      </View>
    );
  }

  const stepW = width / safeSteps;
  return (
    <View
      accessible
      accessibilityLabel="Heatmap intensity legend"
      style={{ width, gap: 4 }}>
      <View style={{ borderRadius: barThickness / 2.5, overflow: 'hidden' }}>
        <Svg width={width} height={barThickness}>
          {swatches.map((color, i) => (
            <Rect
              key={i}
              x={i * stepW}
              y={0}
              width={stepW + 0.8}
              height={barThickness}
              fill={color}
            />
          ))}
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: textColor, fontSize: 10, fontWeight: '700' }}>{labelMin}</Text>
        <Text style={{ color: textColor, fontSize: 10, fontWeight: '700' }}>{labelMax}</Text>
      </View>
    </View>
  );
}
