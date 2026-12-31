import React from 'react';
import { Text, View } from 'react-native';
import { BarChart, LineChart } from 'react-native-gifted-charts';

import { CITRON_CADRE } from '@/theme/tokens';

const C = CITRON_CADRE.colors;

interface TrendPoint {
  label: string;
  value: number;
}

export function E1rmTrendChart({
  data,
  unitLabel,
  accentColor = C.citron,
  height = 165,
  emptyMessage = 'Log 1+ working set to unlock your curve',
}: {
  data: TrendPoint[];
  unitLabel: string;
  accentColor?: string;
  height?: number;
  isDark?: boolean;
  emptyMessage?: string;
}) {
  if (data.length === 0) {
    return (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 16,
          backgroundColor: C.raised,
          paddingVertical: 32,
          paddingHorizontal: 16,
        }}>
        <Text style={{ color: C.secondary, fontSize: 13, fontWeight: '500', textAlign: 'center' }}>
          {emptyMessage}
        </Text>
      </View>
    );
  }

  const isSinglePoint = data.length === 1;
  const chartData = isSinglePoint
    ? [
        { value: data[0].value, label: 'Start' },
        { value: data[0].value, label: data[0].label },
      ]
    : data.map((d) => ({ value: d.value, label: d.label }));

  const maxVal = Math.max(...chartData.map((d) => d.value));
  const minVal = Math.min(...chartData.map((d) => d.value));
  const span = Math.max(10, maxVal - minVal);
  const yOffset = Math.max(0, Math.floor((minVal - span * 0.25) / 5) * 5);
  const safeMax = Math.max(15, Math.ceil((maxVal - yOffset + span * 0.25) / 5) * 5);

  return (
    <View style={{ overflow: 'hidden', borderRadius: 16, paddingVertical: 6, paddingRight: 8 }}>
      {isSinglePoint && (
        <Text style={{ color: C.tertiary, fontSize: 11, textAlign: 'center', marginBottom: 4 }}>
          Baseline logged ({data[0].value} {unitLabel}) — trend unlocks after entry 2
        </Text>
      )}
      <LineChart
        areaChart
        curved
        data={chartData}
        height={height}
        adjustToWidth
        color={accentColor}
        thickness={2.5}
        startFillColor={accentColor}
        endFillColor={accentColor}
        startOpacity={0.2}
        endOpacity={0.01}
        dataPointsColor={accentColor}
        dataPointsRadius={3.5}
        yAxisOffset={yOffset}
        maxValue={safeMax}
        noOfSections={3}
        yAxisLabelWidth={38}
        endSpacing={18}
        yAxisTextStyle={{ color: C.tertiary, fontSize: 10 }}
        xAxisLabelTextStyle={{ color: C.tertiary, fontSize: 10 }}
        rulesColor={C.hairline}
        yAxisColor="transparent"
        xAxisColor={C.hairline}
        pointerConfig={{
          pointerStripHeight: height,
          pointerStripColor: C.hairline,
          pointerStripWidth: 1,
          pointerColor: C.citron,
          radius: 5,
          activatePointersOnLongPress: false,
          autoAdjustPointerLabelPosition: true,
          pointerLabelComponent: (items: Array<{ value: number }>) => {
            const val = items[0]?.value ?? 0;
            return (
              <View
                style={{
                  backgroundColor: C.citron,
                  borderRadius: 8,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                }}>
                <Text style={{ color: C.onCitron, fontSize: 11, fontWeight: '800' }}>
                  {val} {unitLabel}
                </Text>
              </View>
            );
          },
        }}
      />
    </View>
  );
}

/** Citron Cadre bar chart: Raised graphite bars, ONLY the latest column in #E3FF1F with citron label, hairline gridlines. */
export function WeeklyVolumeBarChart({
  data,
  unitLabel,
}: {
  data: Array<{ label: string; volume: number; sessions: number }>;
  unitLabel: string;
  isDark?: boolean;
}) {
  const maxVol = Math.max(100, ...data.map((d) => d.volume));
  const barData = data.map((d, idx) => {
    const isLast = idx === data.length - 1;
    const shortVal = d.volume >= 1000 ? `${(d.volume / 1000).toFixed(1)}k` : `${Math.round(d.volume)}`;
    return {
      value: Math.max(maxVol * 0.05, d.volume),
      label: d.label,
      frontColor: isLast ? C.citron : C.raised,
      topLabelComponent: () =>
        isLast && d.volume > 0 ? (
          <Text
            style={{
              color: C.citron,
              fontSize: 10,
              fontWeight: '800',
              marginBottom: 4,
              fontVariant: ['tabular-nums'],
            }}>
            {shortVal}
          </Text>
        ) : null,
    };
  });

  // Full-width responsive distribution (no awkward empty right gap)
  return (
    <View style={{ paddingTop: 12, paddingBottom: 2 }}>
      <View
        style={{
          height: 138,
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 10,
          borderBottomWidth: 0.5,
          borderBottomColor: C.hairline,
          paddingTop: 22,
        }}>
        {/* Subtle hairline horizontal rules */}
        {[0.33, 0.66].map((pos) => (
          <View
            key={pos}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: `${pos * 100}%`,
              height: 0.5,
              backgroundColor: C.hairline,
            }}
          />
        ))}
        {barData.map((b, idx) => {
          const isLast = idx === barData.length - 1;
          const pct = Math.max(5, Math.min(100, (b.value / (maxVol * 1.05)) * 100));
          return (
            <View key={`${b.label}_${idx}`} style={{ flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}>
              {isLast && data[idx].volume > 0 && (
                <Text
                  style={{
                    color: C.citron,
                    fontSize: 10,
                    fontWeight: '800',
                    marginBottom: 4,
                    fontVariant: ['tabular-nums'],
                  }}>
                  {data[idx].volume >= 1000 ? `${(data[idx].volume / 1000).toFixed(1)}k` : `${Math.round(data[idx].volume)}`}
                </Text>
              )}
              <View
                style={{
                  width: '100%',
                  height: `${pct}%`,
                  backgroundColor: b.frontColor,
                  borderTopLeftRadius: 6,
                  borderTopRightRadius: 6,
                }}
              />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, gap: 4 }}>
        {data.map((d, idx) => (
          <Text
            key={`lbl_${idx}`}
            style={{
              flex: 1,
              textAlign: 'center',
              color: idx === data.length - 1 ? C.citron : C.tertiary,
              fontSize: 10,
              fontWeight: idx === data.length - 1 ? '800' : '600',
            }}>
            {d.label}
          </Text>
        ))}
      </View>
      <Text style={{ color: C.tertiary, fontSize: 11, marginTop: 4, textAlign: 'right' }}>
        Unit: {unitLabel}
      </Text>
    </View>
  );
}

/** Dual-bar Engine (Muscle) vs Chassis (Tendon) spanning full card width with crisp untruncated labels. */
export function ChassisGapChart({
  pairs,
}: {
  pairs: Array<{ label: string; muscleScore: number; tendonScore: number }>;
  isDark?: boolean;
}) {
  const biggestGap = [...pairs]
    .map((p) => ({ label: p.label, gap: p.muscleScore - p.tendonScore }))
    .sort((a, b) => b.gap - a.gap)[0];

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: C.ink }} />
          <Text style={{ color: C.secondary, fontSize: 11, fontWeight: '600' }}>Muscle (Engine)</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: C.citron }} />
          <Text style={{ color: C.secondary, fontSize: 11, fontWeight: '600' }}>Tendon (Chassis)</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: C.secondary }} />
          <Text style={{ color: C.secondary, fontSize: 11, fontWeight: '600' }}>Gap ≥160</Text>
        </View>
      </View>

      <View
        style={{
          height: 150,
          flexDirection: 'row',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 8,
          borderBottomWidth: 0.5,
          borderBottomColor: C.hairline,
          paddingTop: 12,
        }}>
        {[0.33, 0.66, 1].map((pos) => (
          <View
            key={pos}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: `${pos * 100}%`,
              height: 0.5,
              backgroundColor: C.hairline,
            }}
          />
        ))}
        {pairs.map((p) => {
          const gap = p.muscleScore - p.tendonScore;
          const mPct = Math.max(4, Math.min(100, (p.muscleScore / 1000) * 100));
          const tPct = Math.max(4, Math.min(100, (p.tendonScore / 1000) * 100));
          return (
            <View
              key={p.label}
              style={{
                flex: 1,
                flexDirection: 'row',
                alignItems: 'flex-end',
                justifyContent: 'center',
                gap: 3,
                height: '100%',
              }}>
              <View
                style={{
                  flex: 1,
                  maxWidth: 14,
                  height: `${mPct}%`,
                  backgroundColor: C.ink,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
              <View
                style={{
                  flex: 1,
                  maxWidth: 14,
                  height: `${tPct}%`,
                  backgroundColor: gap >= 160 ? C.secondary : C.citron,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                }}
              />
            </View>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 4 }}>
        {pairs.map((p) => (
          <Text
            key={`lbl_${p.label}`}
            numberOfLines={1}
            style={{
              flex: 1,
              textAlign: 'center',
              color: C.tertiary,
              fontSize: 10.5,
              fontWeight: '700',
            }}>
            {p.label}
          </Text>
        ))}
      </View>

      {biggestGap && biggestGap.gap >= 120 && (
        <View
          style={{
            backgroundColor: C.raised,
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 10,
            borderLeftWidth: 2.5,
            borderLeftColor: C.citron,
          }}>
          <Text style={{ color: C.ink, fontSize: 12.5, fontWeight: '700' }}>
            Biggest gap: {biggestGap.label} (+{biggestGap.gap} pts ahead of tendon)
          </Text>
          <Text style={{ color: C.secondary, fontSize: 11.5, marginTop: 2 }}>
            Add controlled eccentrics or a 6-min Tendon Armor micro-routine 1–2× weekly.
          </Text>
        </View>
      )}
    </View>
  );
}

/** Morning Joint Check / Pain History Bar Chart in Citron Cadre grammar. */
export function PainHistoryChart({
  checks,
}: {
  checks: Array<{ dateLabel: string; painScore: number; tendonShort: string; zone: 'green' | 'amber' | 'red' }>;
  isDark?: boolean;
}) {
  if (checks.length === 0) {
    return (
      <View
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 14,
          backgroundColor: C.raised,
          paddingHorizontal: 16,
          paddingVertical: 22,
        }}>
        <Text style={{ color: C.secondary, fontSize: 12.5, textAlign: 'center' }}>
          No morning joint checks yet — complete a 24h check on Today after heavy sessions.
        </Text>
      </View>
    );
  }

  const slice = checks.slice(-8);
  const barData = slice.map((c, idx) => ({
    value: Math.max(0.4, c.painScore),
    label: c.dateLabel,
    frontColor: idx === slice.length - 1 ? C.citron : c.zone === 'red' ? C.ink : C.raised,
  }));

  return (
    <View style={{ overflow: 'hidden', paddingVertical: 6 }}>
      <BarChart
        data={barData}
        height={122}
        maxValue={10}
        barWidth={22}
        spacing={14}
        noOfSections={2}
        hideYAxisText
        yAxisLabelWidth={0}
        roundedTop
        xAxisLabelTextStyle={{ color: C.tertiary, fontSize: 9.5 }}
        rulesColor={C.hairline}
        rulesThickness={0.5}
        yAxisColor="transparent"
        xAxisColor={C.hairline}
        isAnimated
      />
    </View>
  );
}
