import {
  CalendarCheck,
  Dumbbell,
  Percent,
  Ruler,
  Scale,
  TrendingUp,
} from 'lucide-react-native';
import React from 'react';

import type { BodyGender, MuscleSide } from '@/components/bodygraph/musclemap/types';
import { BodyAreaMiniSvg } from '@/components/common/BodyAreaMiniSvg';
import type { BodyAreaDisplayMode } from '@/engines/bodyAnalytics';
import type { BodyAreaId } from '@/types/domain';

export function MeasurementIcon({
  metricId,
  size = 15,
  color = '#E3FF1F',
  gender = 'male',
}: {
  metricId: string;
  size?: number;
  color?: string;
  gender?: BodyGender;
}) {
  const iconSize = Math.max(size, 16);
  switch (metricId) {
    case 'bodyweight':
      return <Scale size={size} color={color} />;
    case 'bodyfat_pct':
      return <Percent size={size} color={color} />;
    case 'neck_cm':
      return <BodyAreaMiniSvg area="neck" size={iconSize} color={color} gender={gender} />;
    case 'shoulders_cm':
      return <BodyAreaMiniSvg area="shoulders" size={iconSize} color={color} gender={gender} />;
    case 'chest_cm':
      return <BodyAreaMiniSvg area="chest" size={iconSize} color={color} gender={gender} />;
    case 'waist_cm':
      return <BodyAreaMiniSvg area="core" size={iconSize} color={color} gender={gender} />;
    case 'hips_cm':
      return <BodyAreaMiniSvg area="glutes" size={iconSize} color={color} gender={gender} />;
    case 'bicep_l_cm':
      return <BodyAreaMiniSvg area="biceps" highlightSide="left" size={iconSize} color={color} gender={gender} />;
    case 'bicep_r_cm':
      return <BodyAreaMiniSvg area="biceps" highlightSide="right" size={iconSize} color={color} gender={gender} />;
    case 'forearm_l_cm':
      return <BodyAreaMiniSvg area="forearms" highlightSide="left" size={iconSize} color={color} gender={gender} />;
    case 'forearm_r_cm':
      return <BodyAreaMiniSvg area="forearms" highlightSide="right" size={iconSize} color={color} gender={gender} />;
    case 'thigh_l_cm':
      return <BodyAreaMiniSvg area="quads" highlightSide="left" size={iconSize} color={color} gender={gender} />;
    case 'thigh_r_cm':
      return <BodyAreaMiniSvg area="quads" highlightSide="right" size={iconSize} color={color} gender={gender} />;
    case 'calf_l_cm':
      return <BodyAreaMiniSvg area="calves" highlightSide="left" size={iconSize} color={color} gender={gender} />;
    case 'calf_r_cm':
      return <BodyAreaMiniSvg area="calves" highlightSide="right" size={iconSize} color={color} gender={gender} />;
    default:
      return <Ruler size={size} color={color} />;
  }
}

export function BodyAreaIcon({
  areaId,
  size = 20,
  color = '#E3FF1F',
  gender = 'male',
  variant = 'crop',
  highlightSide = 'both',
  baseColor,
}: {
  areaId: BodyAreaId;
  size?: number;
  color?: string;
  gender?: BodyGender;
  variant?: 'crop' | 'full';
  highlightSide?: MuscleSide;
  baseColor?: string;
}) {
  return (
    <BodyAreaMiniSvg
      area={areaId}
      size={size}
      color={color}
      gender={gender}
      variant={variant}
      highlightSide={highlightSide}
      baseColor={baseColor}
    />
  );
}

export function DisplayModeIcon({
  mode,
  size = 14,
  color = '#E3FF1F',
}: {
  mode: BodyAreaDisplayMode;
  size?: number;
  color?: string;
}) {
  if (mode === 'progression') return <TrendingUp size={size} color={color} />;
  if (mode === 'volume') return <Dumbbell size={size} color={color} />;
  return <CalendarCheck size={size} color={color} />;
}
