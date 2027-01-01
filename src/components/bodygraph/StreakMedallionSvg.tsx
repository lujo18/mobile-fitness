import React from 'react';
import Svg, { Circle, Defs, LinearGradient, Path, Polygon, Stop } from 'react-native-svg';

interface StreakMedallionSvgProps {
  badgeId: string;
  accentColor: string;
  earned: boolean;
  size?: number;
}

/**
 * Apple Fitness-inspired metallic gradient SVG medallions for Sinew's 5 Longevity & Streak badges.
 * Zero raster bytes required; automatically matches unlocked glow vs. locked graphite dim state.
 */
export function StreakMedallionSvg({
  badgeId,
  accentColor,
  earned,
  size = 44,
}: StreakMedallionSvgProps) {
  const rimStart = earned ? accentColor : '#3E3E46';
  const rimEnd = earned ? '#FFFFFF' : '#26262C';
  const coreStart = earned ? accentColor : '#2B2B32';
  const coreEnd = earned ? '#111114' : '#141418';
  const glyphColor = earned ? '#0C0C0D' : '#6A6A74';

  const renderGlyph = () => {
    switch (badgeId) {
      case 'first_pr':
        // Crown / Trophy peak
        return (
          <Path
            d="M16 33 L19 20 L26 26 L32 17 L38 26 L45 20 L48 33 Z M18 37 H46 V41 H18 Z"
            fill={glyphColor}
          />
        );
      case 'clean_tendons_7d':
        // Shield + checkmark
        return (
          <>
            <Path
              d="M32 15 L45 20 V31 C45 39 39 45 32 49 C25 45 19 39 19 31 V20 Z"
              fill={glyphColor}
              fillOpacity={0.92}
            />
            <Path
              d="M26 32 L30.5 36.5 L38.5 27.5"
              stroke={earned ? accentColor : '#2B2B32'}
              strokeWidth={3.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        );
      case 'first_calibrated':
        // Target / Crosshair calibration ring
        return (
          <>
            <Circle cx={32} cy={32} r={13} stroke={glyphColor} strokeWidth={3.5} fill="none" />
            <Circle cx={32} cy={32} r={5} fill={glyphColor} />
            <Path
              d="M32 14 V19 M32 45 V50 M14 32 H19 M45 32 H50"
              stroke={glyphColor}
              strokeWidth={3}
              strokeLinecap="round"
            />
          </>
        );
      case 'balanced_lr':
        // Symmetric balance scales / diamond wings
        return (
          <Path
            d="M32 16 V46 M18 24 H46 M18 24 L13 35 H23 Z M46 24 L41 35 H51 Z M24 46 H40"
            stroke={glyphColor}
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill={glyphColor}
            fillOpacity={0.35}
          />
        );
      case 'consistency_12':
      default:
        // Lightning flame bolt (12-session iron habit)
        return (
          <Path
            d="M35 14 L20 34 H31 L29 50 L44 30 H33 Z"
            fill={glyphColor}
            strokeLinejoin="round"
          />
        );
    }
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel={`${badgeId} medallion`}>
      <Defs>
        <LinearGradient id={`sm_rim_${badgeId}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={rimStart} />
          <Stop offset="0.5" stopColor={rimEnd} stopOpacity={earned ? 0.85 : 1} />
          <Stop offset="1" stopColor={rimStart} />
        </LinearGradient>
        <LinearGradient id={`sm_core_${badgeId}`} x1="0" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={coreStart} stopOpacity={earned ? 0.95 : 1} />
          <Stop offset="1" stopColor={coreEnd} />
        </LinearGradient>
      </Defs>
      {/* Outer beveled octagon medal */}
      <Polygon
        points="20,4 44,4 60,20 60,44 44,60 20,60 4,44 4,20"
        fill={`url(#sm_rim_${badgeId})`}
      />
      {/* Recessed inner enamel disc */}
      <Polygon
        points="22,8 42,8 56,22 56,42 42,56 22,56 8,42 8,22"
        fill={`url(#sm_core_${badgeId})`}
      />
      {/* Specular top glint */}
      <Path d="M18 16 Q32 8 46 16" stroke="#FFFFFF" strokeOpacity={earned ? 0.45 : 0.08} strokeWidth={2} fill="none" strokeLinecap="round" />
      {renderGlyph()}
    </Svg>
  );
}
