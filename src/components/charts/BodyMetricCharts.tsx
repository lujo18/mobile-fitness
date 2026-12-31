import React, { useEffect, useId, useState } from 'react';
import { LayoutChangeEvent, Pressable, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
} from 'react-native-svg';

import type { RelativeSeriesTrack } from '@/engines/bodyAnalytics';
import { CITRON_CADRE } from '@/theme/tokens';

const C = CITRON_CADRE.colors;

const SERIES_COLORS = ['#E3FF1F', '#FFFFFF', '#A9A9AF', '#6C6C73'];

export interface MetricChartPoint {
  label: string;
  value: number;
  /** Optional epoch ms or ISO timestamp for time-proportional X spacing. */
  timestamp?: number;
}

export interface ChartReferenceLine {
  value: number;
  label: string;
  color?: string;
}

function buildSmoothPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const midX = (prev.x + curr.x) / 2;
    d += ` C ${midX.toFixed(1)} ${prev.y.toFixed(1)}, ${midX.toFixed(1)} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return d;
}

function computeXRatios(points: Array<{ timestamp?: number }>): number[] {
  if (points.length <= 1) return points.map((_, i) => i);
  const ts = points.map((p) => p.timestamp);
  const allValid = ts.every((t): t is number => typeof t === 'number' && Number.isFinite(t));
  if (allValid) {
    const minT = Math.min(...ts);
    const maxT = Math.max(...ts);
    if (maxT > minT) {
      return ts.map((t) => (t - minT) / (maxT - minT));
    }
  }
  return points.map((_, i) => i / Math.max(1, points.length - 1));
}

/** Compact Citron Cadre area sparkline for Overview cards. */
export function MiniSparkline({
  values,
  width = 76,
  height = 28,
  color = C.citron,
}: {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
}) {
  const reactId = useId().replace(/[:]/g, '');

  if (values.length === 0) {
    return (
      <View style={{ width, height, justifyContent: 'center' }}>
        <View style={{ height: 1, backgroundColor: C.hairline, width: '100%' }} />
      </View>
    );
  }

  const pts = values.length === 1 ? [values[0], values[0]] : values;
  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const span = Math.max(0.5, max - min);
  const padY = 4;
  const drawH = height - padY * 2;
  const coords = pts.map((v, i) => ({
    x: (i / Math.max(1, pts.length - 1)) * width,
    y: padY + drawH - ((v - min) / span) * drawH,
  }));

  const lineD = buildSmoothPath(coords);
  const areaD = `${lineD} L ${width.toFixed(1)} ${height} L 0 ${height} Z`;
  const last = coords[coords.length - 1];
  const gradId = `sp_${reactId}`;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <Stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </LinearGradient>
      </Defs>
      <Path d={areaD} fill={`url(#${gradId})`} />
      <Path d={lineD} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx={last.x} cy={last.y} r={2.5} fill={color} />
    </Svg>
  );
}

/**
 * Responsive full-width Citron Cadre area chart with:
 * - Time-proportional X-axis when `timestamp` is provided
 * - Optional comparison overlay (e.g., L/R symmetry or 2nd exercise)
 * - Optional goal rail (`goalValue`) and safety rails (`referenceLines`)
 * - Interactive tap points and LOW / HIGH / AVG footer
 */
export function MetricAreaChart({
  points,
  comparisonPoints,
  comparisonLabel,
  primaryLabel = 'Value',
  unitLabel,
  signed = false,
  goalValue,
  goalLabel,
  referenceLines,
  height = 175,
  emptyMessage = 'Log 1+ entry to unlock your area graph',
}: {
  points: MetricChartPoint[];
  comparisonPoints?: MetricChartPoint[];
  comparisonLabel?: string;
  primaryLabel?: string;
  unitLabel: string;
  signed?: boolean;
  goalValue?: number | null;
  goalLabel?: string;
  referenceLines?: ChartReferenceLine[];
  height?: number;
  emptyMessage?: string;
}) {
  const reactId = useId().replace(/[:]/g, '');
  const gradId = `metricAreaGrad_${reactId}`;
  const [chartWidth, setChartWidth] = useState(300);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIdx(null);
  }, [primaryLabel, unitLabel, points.length]);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 40 && Math.abs(w - chartWidth) > 2) setChartWidth(w);
  };

  if (points.length === 0) {
    return (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 16,
          backgroundColor: C.raised,
          paddingVertical: 30,
          paddingHorizontal: 16,
        }}>
        <Text style={{ color: C.secondary, fontSize: 12.5, textAlign: 'center' }}>{emptyMessage}</Text>
      </View>
    );
  }

  const allVals = [
    ...points.map((p) => p.value),
    ...(comparisonPoints ? comparisonPoints.map((p) => p.value) : []),
    ...(signed ? [0] : []),
    ...(typeof goalValue === 'number' && Number.isFinite(goalValue) ? [goalValue] : []),
    ...(referenceLines ? referenceLines.map((r) => r.value) : []),
  ];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const padSpan = Math.max(0.5, (rawMax - rawMin) * 0.16);
  const minVal = signed ? Math.min(rawMin - padSpan, -0.5) : Math.max(0, rawMin - padSpan);
  const maxVal = rawMax + padSpan;
  const span = Math.max(0.5, maxVal - minVal);

  const padLeft = 6;
  const padRight = 8;
  const padTop = 14;
  const padBottom = 10;
  const drawW = Math.max(40, chartWidth - padLeft - padRight);
  const drawH = height - padTop - padBottom;

  const toCoords = (arr: MetricChartPoint[]) => {
    const safe = arr.length === 1 ? [{ ...arr[0], label: 'Start' }, arr[0]] : arr;
    const xRatios = computeXRatios(safe);
    return safe.map((p, i) => ({
      x: padLeft + xRatios[i] * drawW,
      y: padTop + drawH - ((p.value - minVal) / span) * drawH,
      label: p.label,
      value: p.value,
    }));
  };

  const primaryCoords = toCoords(points);
  const primaryLine = buildSmoothPath(primaryCoords);
  const baselineY = signed
    ? padTop + drawH - ((0 - minVal) / span) * drawH
    : padTop + drawH;
  const primaryArea = `${primaryLine} L ${primaryCoords[primaryCoords.length - 1].x.toFixed(1)} ${baselineY.toFixed(1)} L ${primaryCoords[0].x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

  const compCoords = comparisonPoints && comparisonPoints.length > 0 ? toCoords(comparisonPoints) : null;
  const compLine = compCoords ? buildSmoothPath(compCoords) : null;

  const activePoint =
    selectedIdx !== null && primaryCoords[selectedIdx]
      ? primaryCoords[selectedIdx]
      : primaryCoords[primaryCoords.length - 1];

  const firstVal = points[0].value;
  const lastVal = points[points.length - 1].value;
  const diffVal = Math.round((lastVal - firstVal) * 10) / 10;
  const hasGoal = typeof goalValue === 'number' && Number.isFinite(goalValue) && goalValue > 0;
  const toGoal = hasGoal ? Math.round((goalValue! - lastVal) * 10) / 10 : null;

  const valueToY = (v: number) => padTop + drawH - ((v - minVal) / span) * drawH;

  return (
    <View style={{ gap: 8 }} onLayout={onLayout}>
      {/* Live Readout Strip */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <Text style={{ color: C.ink, fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
            {signed && activePoint.value > 0 ? `+${activePoint.value}` : activePoint.value}
          </Text>
          <Text style={{ color: C.secondary, fontSize: 12, fontWeight: '600' }}>
            {unitLabel} · {activePoint.label}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {hasGoal && toGoal !== null && (
            <View
              style={{
                backgroundColor: C.raised,
                borderWidth: 0.75,
                borderColor: C.citron,
                borderRadius: 9999,
                paddingHorizontal: 9,
                paddingVertical: 4,
              }}>
              <Text style={{ color: C.citron, fontSize: 10.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                {Math.abs(toGoal) < 0.1
                  ? 'Goal reached!'
                  : `${toGoal > 0 ? `+${toGoal}` : toGoal} ${unitLabel} to goal`}
              </Text>
            </View>
          )}
          {points.length > 1 && (
            <View
              style={{
                backgroundColor: diffVal >= 0 ? C.citronWash : C.raised,
                borderRadius: 9999,
                paddingHorizontal: 9,
                paddingVertical: 4,
              }}>
              <Text
                style={{
                  color: diffVal >= 0 ? C.citron : C.secondary,
                  fontSize: 11,
                  fontWeight: '800',
                  fontVariant: ['tabular-nums'],
                }}>
                {diffVal > 0 ? `+${diffVal}` : diffVal} {unitLabel} vs start
              </Text>
            </View>
          )}
        </View>
      </View>

      {(comparisonLabel || hasGoal || (referenceLines && referenceLines.length > 0)) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 9, height: 3, borderRadius: 2, backgroundColor: C.citron }} />
            <Text style={{ color: C.secondary, fontSize: 10.5, fontWeight: '700' }}>{primaryLabel}</Text>
          </View>
          {comparisonLabel && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 9, height: 3, borderRadius: 2, backgroundColor: C.ink }} />
              <Text style={{ color: C.secondary, fontSize: 10.5, fontWeight: '700' }}>{comparisonLabel}</Text>
            </View>
          )}
          {hasGoal && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 9, height: 2, backgroundColor: C.citron, opacity: 0.7 }} />
              <Text style={{ color: C.citron, fontSize: 10.5, fontWeight: '700' }}>
                {goalLabel ?? `Goal ${goalValue} ${unitLabel}`}
              </Text>
            </View>
          )}
          {referenceLines?.map((rl) => (
            <View key={rl.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <View style={{ width: 9, height: 2, backgroundColor: rl.color ?? C.secondary }} />
              <Text style={{ color: rl.color ?? C.secondary, fontSize: 10.5, fontWeight: '700' }}>{rl.label}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Smooth SVG Area Plot */}
      <Svg width={chartWidth} height={height}>
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor={C.citron} stopOpacity="0.28" />
            <Stop offset="100%" stopColor={C.citron} stopOpacity="0.02" />
          </LinearGradient>
        </Defs>

        {[0, 0.5, 1].map((r) => {
          const y = padTop + r * drawH;
          return (
            <Line
              key={r}
              x1={padLeft}
              y1={y}
              x2={chartWidth - padRight}
              y2={y}
              stroke={C.hairline}
              strokeWidth={0.6}
            />
          );
        })}

        {signed && (
          <Line
            x1={padLeft}
            y1={baselineY}
            x2={chartWidth - padRight}
            y2={baselineY}
            stroke={C.secondary}
            strokeDasharray="4,3"
            strokeWidth={0.9}
          />
        )}

        {referenceLines?.map((rl) => (
          <Line
            key={rl.label}
            x1={padLeft}
            y1={valueToY(rl.value)}
            x2={chartWidth - padRight}
            y2={valueToY(rl.value)}
            stroke={rl.color ?? C.secondary}
            strokeDasharray="4,3"
            strokeWidth={1}
            opacity={0.75}
          />
        ))}

        {hasGoal && (
          <Line
            x1={padLeft}
            y1={valueToY(goalValue!)}
            x2={chartWidth - padRight}
            y2={valueToY(goalValue!)}
            stroke={C.citron}
            strokeDasharray="5,4"
            strokeWidth={1.2}
            opacity={0.85}
          />
        )}

        <Path d={primaryArea} fill={`url(#${gradId})`} />
        <Path d={primaryLine} fill="none" stroke={C.citron} strokeWidth={2.4} strokeLinecap="round" />

        {compLine && (
          <Path
            d={compLine}
            fill="none"
            stroke={C.ink}
            strokeWidth={1.8}
            strokeDasharray="4,2"
            strokeLinecap="round"
          />
        )}

        {primaryCoords.map((pt, idx) => (
          <Circle
            key={idx}
            cx={pt.x}
            cy={pt.y}
            r={pt === activePoint ? 4.5 : 2.8}
            fill={pt === activePoint ? C.citron : C.canvas}
            stroke={C.citron}
            strokeWidth={1.8}
          />
        ))}
      </Svg>

      {/* Interactive X-axis tap points (up to 6 evenly spaced) */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        {primaryCoords.map((pt, idx) => {
          const step = Math.max(1, Math.ceil(primaryCoords.length / 5));
          const showLabel = idx === 0 || idx === primaryCoords.length - 1 || idx % step === 0;
          if (!showLabel) return null;
          const isSel = pt === activePoint;
          return (
            <Pressable key={`${pt.label}_${idx}`} onPress={() => setSelectedIdx(idx)}>
              <Text
                style={{
                  color: isSel ? C.citron : C.tertiary,
                  fontSize: 10,
                  fontWeight: isSel ? '800' : '600',
                }}>
                {pt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Min / Max / Avg summary footer */}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 0.5, borderTopColor: C.hairline, paddingTop: 8 }}>
        {[
          { k: 'LOW', v: `${Math.round(Math.min(...points.map((p) => p.value)) * 10) / 10} ${unitLabel}` },
          { k: 'HIGH', v: `${Math.round(Math.max(...points.map((p) => p.value)) * 10) / 10} ${unitLabel}` },
          {
            k: 'AVG',
            v: `${Math.round((points.reduce((a, b) => a + b.value, 0) / points.length) * 10) / 10} ${unitLabel}`,
          },
        ].map((st) => (
          <View key={st.k}>
            <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700', letterSpacing: 1 }}>{st.k}</Text>
            <Text style={{ color: C.text, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{st.v}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * Multi-series Relative Body Area Size Area Chart:
 * Normalizes disparate measurements to % change from baseline (0% line) with time-proportional X spacing.
 */
export function RelativeSizeAreaChart({
  tracks,
  height = 185,
}: {
  tracks: RelativeSeriesTrack[];
  height?: number;
}) {
  const [chartWidth, setChartWidth] = useState(300);

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.floor(e.nativeEvent.layout.width);
    if (w > 40 && Math.abs(w - chartWidth) > 2) setChartWidth(w);
  };

  if (tracks.length === 0) {
    return (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 16,
          backgroundColor: C.raised,
          paddingVertical: 28,
          paddingHorizontal: 18,
          gap: 4,
        }}>
        <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '700' }}>
          Relative Size Area Graph Unlocks Soon
        </Text>
        <Text style={{ color: C.secondary, fontSize: 12, textAlign: 'center', lineHeight: 17 }}>
          Log 2+ dates on Chest, Waist, Shoulders, Biceps, or Thighs to compare % growth on one normalized area graph.
        </Text>
      </View>
    );
  }

  const shown = tracks.slice(0, 4);
  const allPct = [0, ...shown.flatMap((t) => t.points.map((p) => p.pctChange))];
  const minPct = Math.min(...allPct, -2);
  const maxPct = Math.max(...allPct, 2);
  const span = Math.max(4, maxPct - minPct);
  const padX = 6;
  const padTop = 14;
  const padBottom = 14;
  const drawW = Math.max(40, chartWidth - padX * 2);
  const drawH = height - padTop - padBottom;
  const zeroY = padTop + drawH - ((0 - minPct) / span) * drawH;

  // Shared global timestamp span across all tracks for honest time alignment
  const allTs = shown.flatMap((t) => t.points.map((p) => Date.parse(p.recordedAt))).filter(Number.isFinite);
  const globalMinT = allTs.length > 0 ? Math.min(...allTs) : 0;
  const globalMaxT = allTs.length > 0 ? Math.max(...allTs) : 0;
  const hasGlobalSpan = globalMaxT > globalMinT;

  return (
    <View style={{ gap: 10 }} onLayout={onLayout}>
      <Svg width={chartWidth} height={height}>
        <Defs>
          {shown.map((tr, i) => {
            const col = SERIES_COLORS[i % SERIES_COLORS.length];
            return (
              <LinearGradient key={tr.metricId} id={`relGrad_${i}`} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0%" stopColor={col} stopOpacity={i === 0 ? '0.26' : '0.14'} />
                <Stop offset="100%" stopColor={col} stopOpacity="0.01" />
              </LinearGradient>
            );
          })}
        </Defs>

        <Line x1={padX} y1={padTop} x2={chartWidth - padX} y2={padTop} stroke={C.hairline} strokeWidth={0.5} />
        <Line
          x1={padX}
          y1={zeroY}
          x2={chartWidth - padX}
          y2={zeroY}
          stroke={C.secondary}
          strokeDasharray="4,3"
          strokeWidth={0.9}
        />
        <Line
          x1={padX}
          y1={padTop + drawH}
          x2={chartWidth - padX}
          y2={padTop + drawH}
          stroke={C.hairline}
          strokeWidth={0.5}
        />

        {shown.map((tr, i) => {
          const col = SERIES_COLORS[i % SERIES_COLORS.length];
          const safePts = tr.points.length === 1 ? [tr.points[0], tr.points[0]] : tr.points;
          const coords = safePts.map((p, idx) => {
            const ptMs = Date.parse(p.recordedAt);
            const ratio =
              hasGlobalSpan && Number.isFinite(ptMs) && tr.points.length > 1
                ? (ptMs - globalMinT) / (globalMaxT - globalMinT)
                : idx / Math.max(1, safePts.length - 1);
            return {
              x: padX + ratio * drawW,
              y: padTop + drawH - ((p.pctChange - minPct) / span) * drawH,
            };
          });
          const lineD = buildSmoothPath(coords);
          const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${zeroY.toFixed(1)} L ${coords[0].x.toFixed(1)} ${zeroY.toFixed(1)} Z`;
          const last = coords[coords.length - 1];
          return (
            <React.Fragment key={tr.metricId}>
              <Path d={areaD} fill={`url(#relGrad_${i})`} />
              <Path d={lineD} fill="none" stroke={col} strokeWidth={i === 0 ? 2.4 : 1.7} strokeLinecap="round" />
              <Circle cx={last.x} cy={last.y} r={3.2} fill={col} />
            </React.Fragment>
          );
        })}
      </Svg>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2, marginTop: -4 }}>
        <Text style={{ color: C.tertiary, fontSize: 10, fontVariant: ['tabular-nums'] }}>
          MIN {Math.round(minPct * 10) / 10}%
        </Text>
        <Text style={{ color: C.secondary, fontSize: 10, fontWeight: '700' }}>0% BASELINE</Text>
        <Text style={{ color: C.tertiary, fontSize: 10, fontVariant: ['tabular-nums'] }}>
          MAX +{Math.round(maxPct * 10) / 10}%
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {shown.map((tr, i) => {
          const col = SERIES_COLORS[i % SERIES_COLORS.length];
          return (
            <View
              key={tr.metricId}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: C.raised,
                borderRadius: 9999,
                paddingHorizontal: 10,
                paddingVertical: 5,
              }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col }} />
              <Text style={{ color: C.ink, fontSize: 11, fontWeight: '700' }}>{tr.label}</Text>
              <Text
                style={{
                  color: tr.latestDeltaPct > 0 ? C.citron : C.secondary,
                  fontSize: 11,
                  fontWeight: '800',
                  fontVariant: ['tabular-nums'],
                }}>
                {tr.latestDeltaPct > 0 ? `+${tr.latestDeltaPct}%` : `${tr.latestDeltaPct}%`}
              </Text>
            </View>
          );
        })}
      </View>

      <Text style={{ color: C.tertiary, fontSize: 10.5 }}>
        Normalized to 0% baseline per metric so waist, chest, arms &amp; legs compare fairly on one area chart.
      </Text>
    </View>
  );
}
