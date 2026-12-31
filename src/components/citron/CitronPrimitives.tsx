import { ArrowRight, Check } from 'lucide-react-native';
import React from 'react';
import { Platform, Pressable, Text, View, type ViewStyle } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import { CITRON_CADRE } from '@/theme/tokens';

const C = CITRON_CADRE.colors;
const R = CITRON_CADRE.radii;
const S = CITRON_CADRE.spacing;
const T = CITRON_CADRE.type;

/** Concentric citron plate rings cropped off a card or hero edge (DESIGN.md motif). */
export function PlateRingsSvg({
  size = 132,
  rings = 5,
  strokeWidth = 3,
  opacity = 0.9,
}: {
  size?: number;
  rings?: number;
  strokeWidth?: number;
  opacity?: number;
}) {
  const half = size / 2;
  const maxR = half - strokeWidth;
  const minR = maxR * 0.28;
  const step = rings > 1 ? (maxR - minR) / (rings - 1) : 0;

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ opacity }}>
      {Array.from({ length: rings }).map((_, idx) => {
        const radius = maxR - idx * step;
        const ringOpacity = Math.max(0.45, 1 - idx * 0.11);
        return (
          <Circle
            key={idx}
            cx={half}
            cy={half}
            r={radius}
            stroke={C.citron}
            strokeWidth={strokeWidth}
            strokeOpacity={ringOpacity}
            fill="none"
          />
        );
      })}
    </Svg>
  );
}

/** Three-ring citron glyph beside the uppercase wordmark. */
export function BrandGlyph({ label = 'SINEW' }: { label?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <PlateRingsSvg size={22} rings={3} strokeWidth={2} opacity={1} />
      <Text
        style={{
          color: C.ink,
          fontSize: 13.5,
          fontWeight: '800',
          letterSpacing: 1.8,
          textTransform: 'uppercase',
        }}>
        {label}
      </Text>
    </View>
  );
}

/** Head-on concentric bumper plate centerpiece for onboarding (20 KG / 45 LB). */
export function BumperPlateHero({ unitLabel = '45 LB' }: { unitLabel?: string }) {
  const parts = unitLabel.trim().split(' ');
  const numPart = parts[0] ?? '20';
  const unitPart = parts[1] ?? 'KG';
  const size = 216;
  const half = size / 2;

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {/* Outer rubber bumper body */}
        <Circle cx={half} cy={half} r={104} fill="#141416" stroke={C.citron} strokeWidth={2.5} />
        <Circle cx={half} cy={half} r={92} fill="#19191B" stroke="#242428" strokeWidth={1.5} />
        {/* Signature thick neon citron inner ring */}
        <Circle cx={half} cy={half} r={73} fill="#141416" stroke={C.citron} strokeWidth={11} />
        <Circle cx={half} cy={half} r={54} fill="#1B1B1D" stroke="#2C2C30" strokeWidth={1.5} />
        {/* Steel hub collar */}
        <Circle cx={half} cy={half} r={22} fill="#505056" stroke="#2C2C30" strokeWidth={2} />
        <Circle cx={half} cy={half} r={11} fill={C.canvas} stroke="#8B8B92" strokeWidth={2} />
      </Svg>
      <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 112,
        }}>
        <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800', letterSpacing: -0.3 }}>
          {numPart}
        </Text>
        <View style={{ width: 42 }} />
        <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800', letterSpacing: -0.3 }}>
          {unitPart}
        </Text>
      </View>
    </View>
  );
}

/** 64pt / 52pt neon citron round arrow button with glow and optional left label. */
export function ArrowCircleButton({
  label,
  size = S.arrowSize,
  onPress,
  disabled = false,
}: {
  label?: string;
  size?: number;
  onPress: () => void;
  disabled?: boolean;
}) {
  const iconSize = Math.round(size * 0.36);
  const glowStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({ boxShadow: `0 6px 22px ${C.citronGlow}` } as unknown as ViewStyle)
      : {
          shadowColor: C.citron,
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.28,
          shadowRadius: 16,
          elevation: 6,
        };

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        opacity: disabled ? 0.45 : 1,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      })}>
      {label ? (
        <Text style={{ color: C.ink, fontSize: 16, fontWeight: '600', letterSpacing: -0.2 }}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius: R.arrow,
            backgroundColor: disabled ? C.raised : C.citron,
            alignItems: 'center',
            justifyContent: 'center',
          },
          disabled ? null : glowStyle,
        ]}>
        <ArrowRight size={iconSize} color={disabled ? C.tertiary : C.onCitron} strokeWidth={2.6} />
      </View>
    </Pressable>
  );
}

/** Full-width 58pt uppercase citron capsule CTA (DESIGN.md: one per screen). */
export function CitronCapsuleButton({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
}) {
  const isPrimary = variant === 'primary';
  const glowStyle: ViewStyle =
    isPrimary && !disabled
      ? Platform.OS === 'web'
        ? ({ boxShadow: `0 8px 26px ${C.citronGlow}` } as unknown as ViewStyle)
        : {
            shadowColor: C.citron,
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.24,
            shadowRadius: 16,
            elevation: 6,
          }
      : {};

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          height: S.ctaHeight,
          borderRadius: R.pill,
          backgroundColor: disabled ? C.raised : isPrimary ? C.citron : C.surface,
          borderWidth: isPrimary ? 0 : 1,
          borderColor: C.hairline,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 24,
          transform: [{ scale: pressed ? 0.97 : 1 }],
          opacity: pressed && isPrimary ? 0.86 : 1,
        },
        glowStyle,
      ]}>
      <Text
        style={{
          ...T.button,
          color: disabled ? C.tertiary : isPrimary ? C.onCitron : C.ink,
        }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** 5pt stroke SVG progress ring starting at 12 o'clock. */
export function CitronProgressRing({
  progress,
  size = 44,
  strokeWidth = 5,
}: {
  progress: number; // 0..1
  size?: number;
  strokeWidth?: number;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const half = size / 2;
  const radius = half - strokeWidth / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped);

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <G rotation="-90" origin={`${half}, ${half}`}>
        <Circle
          cx={half}
          cy={half}
          r={radius}
          stroke={C.raised}
          strokeWidth={strokeWidth}
          fill="none"
        />
        {clamped > 0 && (
          <Circle
            cx={half}
            cy={half}
            r={radius}
            stroke={C.citron}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={dashOffset}
            fill="none"
          />
        )}
      </G>
    </Svg>
  );
}

/** 7-day Citron Cadre week strip (M T W T F S S). */
export function CitronWeekStrip({
  days,
}: {
  days: Array<{ label: string; dateNum: number; status: 'done' | 'today' | 'upcoming' | 'rest' }>;
}) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 }}>
      {days.map((d, idx) => {
        const isToday = d.status === 'today';
        const isDone = d.status === 'done';
        const isUpcoming = d.status === 'upcoming';

        return (
          <View key={idx} style={{ alignItems: 'center', gap: 6, width: 38 }}>
            <Text
              style={{
                fontSize: 10.5,
                fontWeight: '700',
                color: isToday ? C.citron : C.tertiary,
              }}>
              {d.label}
            </Text>
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: isToday ? C.citron : isDone ? C.raised : 'transparent',
                borderWidth: isUpcoming ? 1 : 0,
                borderColor: C.hairline,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              {isDone ? (
                <Check size={15} color={C.citron} strokeWidth={3} />
              ) : (
                <Text
                  style={{
                    fontSize: 13.5,
                    fontWeight: isToday ? '800' : '600',
                    color: isToday ? C.onCitron : isUpcoming ? C.ink : C.tertiary,
                    fontVariant: ['tabular-nums'],
                  }}>
                  {d.dateNum}
                </Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** 42pt rounded square code tile (T1, A1, W1). Lead lift uses solid citron. */
export function CodeTile({
  code,
  highlight = false,
  size = 42,
}: {
  code: string;
  highlight?: boolean;
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: R.codeTile,
        backgroundColor: highlight ? C.citron : C.raised,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Text
        style={{
          color: highlight ? C.onCitron : C.ink,
          fontSize: size >= 40 ? 14 : 11.5,
          fontWeight: '800',
          letterSpacing: -0.2,
        }}>
        {code}
      </Text>
    </View>
  );
}

/** Uppercase positively-tracked eyebrow text (tertiary or citron). */
export function CitronEyebrow({
  children,
  citron = false,
}: {
  children: React.ReactNode;
  citron?: boolean;
}) {
  return (
    <Text style={{ ...T.eyebrow, color: citron ? C.citron : C.tertiary }}>
      {children}
    </Text>
  );
}

/** Flat graphite surface card (no shadows, no border by default; single hero card gets 1.5pt citron outline). */
export function CitronCard({
  children,
  outlined = false,
  withRings = false,
  style,
}: {
  children: React.ReactNode;
  outlined?: boolean;
  withRings?: boolean;
  style?: ViewStyle;
}) {
  return (
    <View
      style={[
        {
          backgroundColor: C.surface,
          borderRadius: R.card,
          padding: outlined ? S.cardPaddingHero : S.cardPadding,
          borderWidth: outlined ? 1.5 : 0,
          borderColor: outlined ? C.citronOutline : 'transparent',
          overflow: 'hidden',
          position: 'relative',
        },
        style,
      ]}>
      {withRings && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: -28, right: -28 }}>
          <PlateRingsSvg size={132} rings={5} strokeWidth={3.5} opacity={0.95} />
        </View>
      )}
      {children}
    </View>
  );
}

/** Graphite metadata pill inside cards (e.g. `52 min`, `7 moves`). */
export function CitronMetaPill({
  icon,
  label,
}: {
  icon?: React.ReactNode;
  label: string;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: C.raised,
        borderRadius: R.pill,
        paddingHorizontal: 10,
        paddingVertical: 6,
      }}>
      {icon}
      <Text style={{ color: C.text, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}
