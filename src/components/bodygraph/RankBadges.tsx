import React from 'react';
import { Text, View } from 'react-native';

import { CITRON_CADRE } from '@/theme/tokens';
import type { MuscleRankTier, TendonConfidence, TendonMaterialTier, WarningLevel } from '@/types/domain';

const C = CITRON_CADRE.colors;

// Strict Citron Cadre luminance progression — graphite neutrals ascending into citron voltage for peak tiers
export const MUSCLE_TIER_COLORS: Record<MuscleRankTier, { bg: string; fg: string; label: string }> = {
  wood: { bg: '#222225', fg: '#8B8B92', label: 'Wood' },
  bronze: { bg: '#262629', fg: '#A9A9AF', label: 'Bronze' },
  silver: { bg: '#2A2A2E', fg: '#C8C8CE', label: 'Silver' },
  gold: { bg: '#2F2F34', fg: '#E9E9EC', label: 'Gold' },
  platinum: { bg: '#343439', fg: '#FFFFFF', label: 'Platinum' },
  diamond: { bg: C.citronWash, fg: C.citron, label: 'Diamond' },
  champion: { bg: C.citronWashStrong, fg: C.citron, label: 'Champion' },
  titan: { bg: C.citron, fg: C.onCitron, label: 'Titan' },
  olympian: { bg: C.citron, fg: C.onCitron, label: 'Olympian' },
};

export const TENDON_TIER_COLORS: Record<TendonMaterialTier, { bg: string; fg: string; label: string }> = {
  cord: { bg: '#222225', fg: '#8B8B92', label: 'Cord' },
  cable: { bg: '#262629', fg: '#A9A9AF', label: 'Cable' },
  kevlar: { bg: '#2C2C30', fg: '#E9E9EC', label: 'Kevlar' },
  carbon: { bg: '#343439', fg: '#FFFFFF', label: 'Carbon' },
  titanium: { bg: C.citronWash, fg: C.citron, label: 'Titanium' },
  adamant: { bg: C.citron, fg: C.onCitron, label: 'Adamant' },
};

const CONFIDENCE_STYLE: Record<TendonConfidence, { border: string; label: string; color: string; dashed?: boolean }> = {
  estimated: { border: C.tertiary, label: 'Estimated', color: C.secondary, dashed: true },
  calibrated: { border: C.secondary, label: 'Calibrated', color: C.ink },
  verified: { border: C.citron, label: 'Verified', color: C.citron },
  flagged: { border: C.ink, label: 'Flagged', color: C.ink, dashed: true },
};

export function MuscleRankBadge({
  tier,
  subTier,
  compact = false,
}: {
  tier: MuscleRankTier;
  subTier?: 1 | 2 | 3;
  compact?: boolean;
}) {
  const c = MUSCLE_TIER_COLORS[tier];
  const roman = subTier === 3 ? ' III' : subTier === 2 ? ' II' : subTier === 1 ? ' I' : '';
  return (
    <View
      style={{
        backgroundColor: c.bg,
        borderRadius: compact ? 8 : 10,
        paddingHorizontal: compact ? 8 : 10,
        paddingVertical: compact ? 3 : 4,
      }}>
      <Text
        style={{
          color: c.fg,
          fontSize: compact ? 10 : 11.5,
          fontWeight: '800',
          letterSpacing: 0.4,
          textTransform: 'uppercase',
        }}>
        {c.label}
        {tier !== 'olympian' ? roman : ''}
      </Text>
    </View>
  );
}

export function TendonMaterialBadge({
  tier,
  confidence,
}: {
  tier: TendonMaterialTier;
  confidence: TendonConfidence;
}) {
  const c = TENDON_TIER_COLORS[tier];
  const cf = CONFIDENCE_STYLE[confidence];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View
        style={{
          backgroundColor: c.bg,
          borderColor: cf.border,
          borderWidth: 1,
          borderStyle: cf.dashed ? 'dashed' : 'solid',
          borderRadius: 9,
          paddingHorizontal: 9,
          paddingVertical: 3,
        }}>
        <Text
          style={{
            color: c.fg,
            fontSize: 10.5,
            fontWeight: '800',
            letterSpacing: 0.5,
            textTransform: 'uppercase',
          }}>
          {c.label}
        </Text>
      </View>
      <Text style={{ color: cf.color, fontSize: 10.5, fontWeight: '600' }}>
        {cf.label}
      </Text>
    </View>
  );
}

export function AcwrDot({ level, label }: { level: WarningLevel; label?: string }) {
  // Single-voltage grammar: ready/active in citron, elevated in white ring, info in secondary
  const filled = level === 'none' || level === 'red';
  const color = level === 'red' ? C.ink : level === 'amber' ? C.text : level === 'info' ? C.secondary : C.citron;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View
        style={{
          width: 7,
          height: 7,
          borderRadius: 4,
          backgroundColor: filled ? color : 'transparent',
          borderWidth: filled ? 0 : 1.5,
          borderColor: color,
        }}
      />
      {label ? (
        <Text
          style={{
            color: level === 'none' ? C.citron : color,
            fontSize: 11.5,
            fontWeight: '800',
            fontVariant: ['tabular-nums'],
          }}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}
