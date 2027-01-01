import React from 'react';
import Svg, { Circle, Defs, Ellipse, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { TendonConfidence, TendonId, WarningLevel } from '@/types/domain';

interface TendonSchematicSvgProps {
  tendonId: TendonId;
  warningLevel?: WarningLevel;
  confidence?: TendonConfidence;
  size?: number;
  accentOverride?: string;
}

function resolveGlowColor(level: WarningLevel, override?: string): string {
  if (override) return override;
  if (level === 'red') return '#FF6B4A';
  if (level === 'amber') return '#FACC15';
  if (level === 'info') return '#93C5FD';
  return '#5EEAD4';
}

/**
 * Clean dark-mode anatomical joint-insertion schematic SVGs for all 8 Sinew tendon anchors.
 * Dynamically binds tendon cord glow color to live ACWR warning level and stroke style
 * (solid vs. dashed ring) to confidence (`estimated` / `flagged` = dashed).
 */
export function TendonSchematicSvg({
  tendonId,
  warningLevel = 'none',
  confidence = 'estimated',
  size = 112,
  accentOverride,
}: TendonSchematicSvgProps) {
  const glow = resolveGlowColor(warningLevel, accentOverride);
  const isDashed = confidence === 'estimated' || confidence === 'flagged';
  const bone = '#3F3F47';
  const boneStroke = '#6E6E78';
  const muscle = '#2A2A32';

  const renderJoint = () => {
    switch (tendonId) {
      case 'shoulder_complex':
        return (
          <>
            {/* Scapula / clavicle & humerus head */}
            <Path d="M22 30 Q48 22 70 30 L64 40 Q45 36 28 42 Z" fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            <Path d="M62 42 Q80 42 82 60 L82 96 Q70 98 62 96 L62 62 Q58 50 62 42 Z" fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            <Circle cx={68} cy={52} r={14} fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            {/* Deltoid / cuff envelope */}
            <Path d="M36 42 Q50 32 68 38 Q78 44 82 60 L66 64 Q48 56 36 42 Z" fill={muscle} opacity={0.85} />
            {/* Rotator cuff + LHBT tendon cords */}
            <Path d="M34 45 Q54 41 72 49" stroke={glow} strokeWidth={4.5} strokeLinecap="round" fill="none" />
            <Path d="M34 45 Q54 41 72 49" stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={1.2} strokeLinecap="round" fill="none" />
            <Path d="M72 49 Q73 66 71 88" stroke={glow} strokeWidth={3.5} strokeLinecap="round" fill="none" />
            <Circle cx={72} cy={49} r={5} fill={glow} />
          </>
        );
      case 'elbow_anterior_flexor':
        return (
          <>
            {/* Humerus + bent forearm radius/ulna */}
            <Rect x={42} y={14} width={16} height={46} rx={7} fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            <Path d="M46 60 L86 78 L80 90 L40 72 Z" fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            <Circle cx={50} cy={61} r={10} fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            {/* Biceps belly */}
            <Ellipse cx={60} cy={40} rx={11} ry={18} fill={muscle} stroke={boneStroke} strokeWidth={1} />
            {/* Distal biceps & common flexor tendon */}
            <Path d="M58 52 Q61 62 66 70" stroke={glow} strokeWidth={4.8} strokeLinecap="round" fill="none" />
            <Path d="M58 52 Q61 62 66 70" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={1.2} strokeLinecap="round" fill="none" />
            <Circle cx={66} cy={70} r={4.5} fill={glow} />
          </>
        );
      case 'elbow_posterior_extensor':
        return (
          <>
            {/* Bent arm rear view */}
            <Rect x={40} y={14} width={18} height={46} rx={8} fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            <Path d="M42 62 L84 78 L79 90 L35 72 Z" fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            <Circle cx={45} cy={63} r={10} fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            {/* Triceps muscle */}
            <Path d="M28 24 Q24 44 36 58 L44 54 L42 26 Z" fill={muscle} stroke={boneStroke} strokeWidth={1} />
            {/* Olecranon triceps tendon wrap */}
            <Path d="M36 50 Q32 64 42 70 L54 74" stroke={glow} strokeWidth={4.6} strokeLinecap="round" fill="none" />
            <Path d="M36 50 Q32 64 42 70 L54 74" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={1.2} strokeLinecap="round" fill="none" />
            <Circle cx={42} cy={70} r={4.5} fill={glow} />
          </>
        );
      case 'wrist_grip':
        return (
          <>
            {/* Forearm bones */}
            <Rect x={20} y={40} width={38} height={8} rx={4} fill={bone} stroke={boneStroke} strokeWidth={1.4} />
            <Rect x={20} y={54} width={38} height={8} rx={4} fill={bone} stroke={boneStroke} strokeWidth={1.4} />
            {/* Carpal wrist cluster */}
            <Rect x={58} y={39} width={13} height={24} rx={5} fill={bone} stroke={boneStroke} strokeWidth={1.5} />
            {/* Metacarpal fingers */}
            <Path d="M71 42 L94 36 M71 49 L97 47 M71 55 L96 58 M71 60 L90 68" stroke={boneStroke} strokeWidth={4} strokeLinecap="round" />
            {/* Flexor tendons through carpal tunnel */}
            <Path d="M32 45 L72 44 M32 51 L80 51 M32 57 L74 58" stroke={glow} strokeWidth={3.1} strokeLinecap="round" />
            <Rect x={59} y={36} width={11} height={30} rx={3} fill="none" stroke={glow} strokeWidth={1.8} />
          </>
        );
      case 'spine_core':
        return (
          <>
            {/* Vertebral stack */}
            {[20, 34, 48, 62, 76].map((y, idx) => (
              <Rect
                key={idx}
                x={42}
                y={y}
                width={26}
                height={10}
                rx={3.5}
                fill={bone}
                stroke={boneStroke}
                strokeWidth={1.4}
              />
            ))}
            {/* Intervertebral glowing discs */}
            {[30, 44, 58, 72].map((y, idx) => (
              <Rect key={idx} x={45} y={y} width={20} height={4} rx={2} fill={glow} opacity={0.9} />
            ))}
            {/* Erector spinae longitudinal cords */}
            <Path d="M35 20 Q32 52 36 86" stroke={glow} strokeWidth={3.6} strokeLinecap="round" fill="none" />
            <Path d="M75 20 Q78 52 74 86" stroke={glow} strokeWidth={3.6} strokeLinecap="round" fill="none" />
          </>
        );
      case 'hip_posterior':
        return (
          <>
            {/* Pelvis wing */}
            <Path d="M26 24 Q55 16 78 30 L74 54 Q52 60 32 48 Z" fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            {/* Femur socket & shaft */}
            <Circle cx={58} cy={52} r={11} fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            <Path d="M58 62 L66 96 L52 96 L48 60 Z" fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            {/* Proximal hamstring origin tendon */}
            <Path d="M36 46 Q42 64 46 92" stroke={glow} strokeWidth={4.8} strokeLinecap="round" fill="none" />
            <Path d="M36 46 Q42 64 46 92" stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={1.2} strokeLinecap="round" fill="none" />
            <Circle cx={38} cy={48} r={5} fill={glow} />
          </>
        );
      case 'knee_patellar_quad':
        return (
          <>
            {/* Femur + Tibia */}
            <Rect x={42} y={12} width={22} height={36} rx={9} fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            <Rect x={44} y={62} width={20} height={34} rx={8} fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            {/* Quad belly */}
            <Path d="M30 14 Q26 30 34 42 L44 40 L44 14 Z" fill={muscle} />
            {/* Quad tendon -> Patella -> Patellar tendon */}
            <Path d="M36 30 L34 52 L44 74" stroke={glow} strokeWidth={5.2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d="M36 30 L34 52 L44 74" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Patella kneecap */}
            <Ellipse cx={34} cy={52} rx={7} ry={9} fill="#1B1B1F" stroke={glow} strokeWidth={2.2} />
            <Circle cx={44} cy={74} r={3.5} fill={glow} />
          </>
        );
      case 'ankle_achilles':
      default:
        return (
          <>
            {/* Tibia + foot calcaneus */}
            <Rect x={44} y={14} width={16} height={54} rx={6} fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            <Path d="M28 74 Q48 66 84 78 L86 88 L30 88 Q22 82 28 74 Z" fill={bone} stroke={boneStroke} strokeWidth={1.6} />
            {/* Calf gastroc/soleus */}
            <Path d="M30 16 Q22 36 34 52 L44 46 L44 16 Z" fill={muscle} stroke={boneStroke} strokeWidth={1} />
            {/* Achilles cord into heel */}
            <Path d="M36 42 Q38 62 31 78" stroke={glow} strokeWidth={5} strokeLinecap="round" fill="none" />
            <Path d="M36 42 Q38 62 31 78" stroke="#FFFFFF" strokeOpacity={0.65} strokeWidth={1.2} strokeLinecap="round" fill="none" />
            <Circle cx={31} cy={78} r={4.5} fill={glow} />
          </>
        );
    }
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 110 110" accessibilityLabel={`${tendonId} joint schematic`}>
      <Defs>
        <LinearGradient id={`tg_${tendonId}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={glow} stopOpacity={0.22} />
          <Stop offset="1" stopColor="#0C0C0D" stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Circle cx={55} cy={55} r={52} fill={`url(#tg_${tendonId})`} />
      <Circle
        cx={55}
        cy={55}
        r={50}
        fill="none"
        stroke={glow}
        strokeOpacity={0.55}
        strokeWidth={1.6}
        strokeDasharray={isDashed ? '5 4' : undefined}
      />
      {/* Subtle diagnostic crosshair */}
      <Line x1={55} y1={8} x2={55} y2={16} stroke="#383842" strokeWidth={1} />
      <Line x1={55} y1={94} x2={55} y2={102} stroke="#383842" strokeWidth={1} />
      {renderJoint()}
    </Svg>
  );
}
