import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Text, View } from 'react-native';

import { RankEmblem } from '@/components/bodygraph/rankAssets';
import { CITRON_CADRE } from '@/theme/tokens';
import type {
  MuscleRankTier,
  RankPaletteMode,
  TendonConfidence,
  TendonMaterialTier,
  WarningLevel,
} from '@/types/domain';

const C = CITRON_CADRE.colors;

export interface TierSwatch {
  bg: string;
  fg: string;
  border: string;
  grad: [string, string];
  label: string;
}

/** Vivid Apple-Fitness-inspired metallic palette calibrated for #0C0C0D dark canvas. */
export const MUSCLE_TIER_COLORS: Record<MuscleRankTier, TierSwatch> = {
  wood: { bg: '#241E19', fg: '#C69C72', border: '#6F523A', grad: ['#8C6342', '#523824'], label: 'Wood' },
  bronze: { bg: '#291D14', fg: '#E09A5C', border: '#9A602E', grad: ['#C97D38', '#754116'], label: 'Bronze' },
  silver: { bg: '#1F2429', fg: '#D4DEE8', border: '#7E8D9B', grad: ['#AEB9C4', '#5A6775'], label: 'Silver' },
  gold: { bg: '#2B2412', fg: '#F7D154', border: '#BD9222', grad: ['#F2C94C', '#9E7311'], label: 'Gold' },
  platinum: { bg: '#15252B', fg: '#8CE8FF', border: '#3FA4BF', grad: ['#A5F3FC', '#2E7E96'], label: 'Platinum' },
  diamond: { bg: '#161F34', fg: '#68A4FF', border: '#3D6BE0', grad: ['#60A5FA', '#254EDB'], label: 'Diamond' },
  champion: { bg: '#241831', fg: '#D094FF', border: '#964BD6', grad: ['#C084FC', '#7E22CE'], label: 'Champion' },
  titan: { bg: '#2D1712', fg: '#FF7B57', border: '#D14828', grad: ['#FF6B4A', '#B91C1C'], label: 'Titan' },
  olympian: { bg: '#252B0F', fg: '#E3FF1F', border: '#E3FF1F', grad: ['#E3FF1F', '#EAB308'], label: 'Olympian' },
};

export const TENDON_TIER_COLORS: Record<TendonMaterialTier, TierSwatch> = {
  cord: { bg: '#221F1B', fg: '#C4AE95', border: '#73614F', grad: ['#9C856C', '#544537'], label: 'Cord' },
  cable: { bg: '#1E2125', fg: '#CBD5E1', border: '#64748B', grad: ['#94A3B8', '#475569'], label: 'Cable' },
  kevlar: { bg: '#272213', fg: '#FACC15', border: '#A17C12', grad: ['#EAB308', '#854D0E'], label: 'Kevlar' },
  carbon: { bg: '#112524', fg: '#5EEAD4', border: '#14B8A6', grad: ['#2DD4BF', '#0F766E'], label: 'Carbon' },
  titanium: { bg: '#152236', fg: '#93C5FD', border: '#3B82F6', grad: ['#60A5FA', '#1D4ED8'], label: 'Titanium' },
  adamant: { bg: '#24290F', fg: '#E3FF1F', border: '#E3FF1F', grad: ['#E3FF1F', '#84CC16'], label: 'Adamant' },
};

/** Strict Citron Cadre monochrome luminance ramp (opt-in toggle). */
export const MUSCLE_TIER_COLORS_MONO: Record<MuscleRankTier, TierSwatch> = {
  wood: { bg: '#222225', fg: '#8B8B92', border: '#3F3F46', grad: ['#52525B', '#27272A'], label: 'Wood' },
  bronze: { bg: '#262629', fg: '#A9A9AF', border: '#52525B', grad: ['#71717A', '#3F3F46'], label: 'Bronze' },
  silver: { bg: '#2A2A2E', fg: '#C8C8CE', border: '#71717A', grad: ['#A1A1AA', '#52525B'], label: 'Silver' },
  gold: { bg: '#2F2F34', fg: '#E9E9EC', border: '#A1A1AA', grad: ['#D4D4D8', '#71717A'], label: 'Gold' },
  platinum: { bg: '#343439', fg: '#FFFFFF', border: '#D4D4D8', grad: ['#FFFFFF', '#A1A1AA'], label: 'Platinum' },
  diamond: { bg: C.citronWash, fg: C.citron, border: C.citron, grad: ['#B8CF21', '#5B6718'], label: 'Diamond' },
  champion: { bg: C.citronWashStrong, fg: C.citron, border: C.citron, grad: ['#CFE820', '#7E8F2C'], label: 'Champion' },
  titan: { bg: C.citron, fg: C.onCitron, border: C.citron, grad: ['#E3FF1F', '#96AB24'], label: 'Titan' },
  olympian: { bg: C.citron, fg: C.onCitron, border: C.citron, grad: ['#F2FF70', '#C4DC20'], label: 'Olympian' },
};

export const TENDON_TIER_COLORS_MONO: Record<TendonMaterialTier, TierSwatch> = {
  cord: { bg: '#222225', fg: '#8B8B92', border: '#3F3F46', grad: ['#52525B', '#27272A'], label: 'Cord' },
  cable: { bg: '#262629', fg: '#A9A9AF', border: '#52525B', grad: ['#71717A', '#3F3F46'], label: 'Cable' },
  kevlar: { bg: '#2C2C30', fg: '#E9E9EC', border: '#A1A1AA', grad: ['#D4D4D8', '#71717A'], label: 'Kevlar' },
  carbon: { bg: '#343439', fg: '#FFFFFF', border: '#D4D4D8', grad: ['#FFFFFF', '#A1A1AA'], label: 'Carbon' },
  titanium: { bg: C.citronWash, fg: C.citron, border: C.citron, grad: ['#B8CF21', '#5B6718'], label: 'Titanium' },
  adamant: { bg: C.citron, fg: C.onCitron, border: C.citron, grad: ['#E3FF1F', '#96AB24'], label: 'Adamant' },
};

export function getMuscleTierPalette(
  tier: MuscleRankTier,
  mode: RankPaletteMode = 'vivid'
): TierSwatch {
  return mode === 'citron_mono' ? MUSCLE_TIER_COLORS_MONO[tier] : MUSCLE_TIER_COLORS[tier];
}

export function getTendonTierPalette(
  tier: TendonMaterialTier,
  mode: RankPaletteMode = 'vivid'
): TierSwatch {
  return mode === 'citron_mono' ? TENDON_TIER_COLORS_MONO[tier] : TENDON_TIER_COLORS[tier];
}

const CONFIDENCE_STYLE: Record<TendonConfidence, { border: string; label: string; color: string; dashed?: boolean }> = {
  estimated: { border: C.tertiary, label: 'Estimated', color: C.secondary, dashed: true },
  calibrated: { border: C.secondary, label: 'Calibrated', color: C.ink },
  verified: { border: C.citron, label: 'Verified', color: C.citron },
  flagged: { border: '#FF6B4A', label: 'Flagged', color: '#FF7B57', dashed: true },
};

export function MuscleRankBadge({
  tier,
  subTier,
  compact = false,
  paletteMode = 'vivid',
  showEmblem = true,
}: {
  tier: MuscleRankTier;
  subTier?: 1 | 2 | 3;
  compact?: boolean;
  paletteMode?: RankPaletteMode;
  showEmblem?: boolean;
}) {
  const c = getMuscleTierPalette(tier, paletteMode);
  const roman = subTier === 3 ? ' III' : subTier === 2 ? ' II' : subTier === 1 ? ' I' : '';
  const isMonoSolid = paletteMode === 'citron_mono' && (tier === 'titan' || tier === 'olympian');

  return (
    <LinearGradient
      colors={isMonoSolid ? ['#E3FF1F', '#D4EE1B'] : [c.bg, '#141417']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: compact ? 5 : 6,
        borderRadius: 9999,
        borderWidth: 0.9,
        borderColor: c.border,
        paddingLeft: showEmblem ? 3 : compact ? 8 : 10,
        paddingRight: compact ? 8 : 10,
        paddingVertical: showEmblem ? 2.5 : compact ? 3 : 4,
      }}>
      {showEmblem && <RankEmblem kind="muscle" tier={tier} size={compact ? 17 : 21} />}
      <Text
        style={{
          color: isMonoSolid ? C.onCitron : c.fg,
          fontSize: compact ? 10 : 11,
          fontWeight: '800',
          letterSpacing: 0.45,
          textTransform: 'uppercase',
        }}>
        {c.label}
        {tier !== 'olympian' ? roman : ''}
      </Text>
    </LinearGradient>
  );
}

export function TendonMaterialBadge({
  tier,
  confidence,
  paletteMode = 'vivid',
  showEmblem = true,
}: {
  tier: TendonMaterialTier;
  confidence: TendonConfidence;
  paletteMode?: RankPaletteMode;
  showEmblem?: boolean;
}) {
  const c = getTendonTierPalette(tier, paletteMode);
  const cf = CONFIDENCE_STYLE[confidence];
  const isMonoSolid = paletteMode === 'citron_mono' && tier === 'adamant';

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <LinearGradient
        colors={isMonoSolid ? ['#E3FF1F', '#D4EE1B'] : [c.bg, '#141417']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          borderColor: cf.border,
          borderWidth: 1,
          borderStyle: cf.dashed ? 'dashed' : 'solid',
          borderRadius: 9999,
          paddingLeft: showEmblem ? 3 : 9,
          paddingRight: 9,
          paddingVertical: showEmblem ? 2.5 : 3,
        }}>
        {showEmblem && <RankEmblem kind="tendon" tier={tier} size={17} />}
        <Text
          style={{
            color: isMonoSolid ? C.onCitron : c.fg,
            fontSize: 10.5,
            fontWeight: '800',
            letterSpacing: 0.45,
            textTransform: 'uppercase',
          }}>
          {c.label}
        </Text>
      </LinearGradient>
      <Text style={{ color: cf.color, fontSize: 10.5, fontWeight: '600' }}>
        {cf.label}
      </Text>
    </View>
  );
}

export function AcwrDot({ level, label }: { level: WarningLevel; label?: string }) {
  const filled = level === 'none' || level === 'red';
  const color = level === 'red' ? '#FF6B4A' : level === 'amber' ? '#F7D154' : level === 'info' ? '#68A4FF' : C.citron;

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
