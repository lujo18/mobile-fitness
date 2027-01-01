import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

export interface ActivityRingSpec {
  id: string;
  label: string;
  valueText: string;
  progress: number; // 0..1
  colors: [string, string];
  trackColor: string;
}

/**
 * Apple Fitness-inspired concentric metallic activity rings adapted for Sinew:
 * Outer: Strength Index | Middle: Muscle Freshness | Inner: Tendon Armor
 */
export function ActivityRingCluster({
  rings,
  size = 104,
  strokeWidth = 9,
  showLegend = false,
}: {
  rings: ActivityRingSpec[];
  size?: number;
  strokeWidth?: number;
  showLegend?: boolean;
}) {
  const cx = size / 2;
  const cy = size / 2;
  const gap = strokeWidth + 3;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <Svg width={size} height={size}>
        <Defs>
          {rings.map((ring) => (
            <LinearGradient key={ring.id} id={`ring_${ring.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={ring.colors[0]} />
              <Stop offset="100%" stopColor={ring.colors[1]} />
            </LinearGradient>
          ))}
        </Defs>
        {rings.map((ring, idx) => {
          const r = cx - strokeWidth / 2 - 2 - idx * gap;
          if (r <= 6) return null;
          const circ = 2 * Math.PI * r;
          const clamped = Math.max(0.02, Math.min(1, ring.progress));
          const offset = circ * (1 - clamped);
          return (
            <React.Fragment key={ring.id}>
              <Circle
                cx={cx}
                cy={cy}
                r={r}
                stroke={ring.trackColor}
                strokeWidth={strokeWidth}
                fill="none"
              />
              <Circle
                cx={cx}
                cy={cy}
                r={r}
                stroke={`url(#ring_${ring.id})`}
                strokeWidth={strokeWidth}
                strokeDasharray={`${circ} ${circ}`}
                strokeDashoffset={offset}
                strokeLinecap="round"
                fill="none"
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            </React.Fragment>
          );
        })}
      </Svg>

      {showLegend && (
        <View style={{ gap: 6, flex: 1 }}>
          {rings.map((ring) => (
            <View key={ring.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: ring.colors[0] }} />
                <Text style={{ color: '#A9A9AF', fontSize: 10.5, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase' }}>
                  {ring.label}
                </Text>
              </View>
              <Text style={{ color: ring.colors[0], fontSize: 12.5, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
                {ring.valueText}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
