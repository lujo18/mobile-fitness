import {
  Activity,
  ArrowUpDown,
  BicepsFlexed,
  CalendarCheck,
  CircleDot,
  Dumbbell,
  Flame,
  Footprints,
  Grip,
  Layers,
  MoveHorizontal,
  Percent,
  Ruler,
  Scale,
  Shield,
  Target,
  TrendingUp,
  User,
  Zap,
} from 'lucide-react-native';
import React from 'react';

import type { BodyAreaDisplayMode } from '@/engines/bodyAnalytics';
import type { BodyAreaId } from '@/types/domain';

export function MeasurementIcon({
  metricId,
  size = 15,
  color = '#E3FF1F',
}: {
  metricId: string;
  size?: number;
  color?: string;
}) {
  switch (metricId) {
    case 'bodyweight':
      return <Scale size={size} color={color} />;
    case 'bodyfat_pct':
      return <Percent size={size} color={color} />;
    case 'neck_cm':
      return <CircleDot size={size} color={color} />;
    case 'shoulders_cm':
      return <MoveHorizontal size={size} color={color} />;
    case 'chest_cm':
      return <Shield size={size} color={color} />;
    case 'waist_cm':
      return <Target size={size} color={color} />;
    case 'hips_cm':
      return <ArrowUpDown size={size} color={color} />;
    case 'bicep_l_cm':
    case 'bicep_r_cm':
      return <BicepsFlexed size={size} color={color} />;
    case 'forearm_l_cm':
    case 'forearm_r_cm':
      return <Grip size={size} color={color} />;
    case 'thigh_l_cm':
    case 'thigh_r_cm':
      return <Zap size={size} color={color} />;
    case 'calf_l_cm':
    case 'calf_r_cm':
      return <Footprints size={size} color={color} />;
    default:
      return <Ruler size={size} color={color} />;
  }
}

export function BodyAreaIcon({
  areaId,
  size = 15,
  color = '#E3FF1F',
}: {
  areaId: BodyAreaId;
  size?: number;
  color?: string;
}) {
  switch (areaId) {
    case 'chest':
      return <Shield size={size} color={color} />;
    case 'back':
      return <Layers size={size} color={color} />;
    case 'shoulders':
      return <MoveHorizontal size={size} color={color} />;
    case 'biceps':
      return <BicepsFlexed size={size} color={color} />;
    case 'triceps':
      return <Dumbbell size={size} color={color} />;
    case 'forearms':
      return <Grip size={size} color={color} />;
    case 'core':
      return <Flame size={size} color={color} />;
    case 'quads':
      return <Zap size={size} color={color} />;
    case 'hamstrings':
      return <Activity size={size} color={color} />;
    case 'glutes':
      return <User size={size} color={color} />;
    case 'calves':
      return <Footprints size={size} color={color} />;
    default:
      return <Activity size={size} color={color} />;
  }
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
