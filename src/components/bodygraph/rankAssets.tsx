import React from 'react';
import { Image, View, type ImageSourcePropType } from 'react-native';

import type { MuscleRankTier, TendonMaterialTier } from '@/types/domain';

export const MUSCLE_RANK_IMAGES: Record<MuscleRankTier, ImageSourcePropType> = {
  wood: require('../../../assets/ranks/muscle/wood.jpg'),
  bronze: require('../../../assets/ranks/muscle/bronze.jpg'),
  silver: require('../../../assets/ranks/muscle/silver.jpg'),
  gold: require('../../../assets/ranks/muscle/gold.jpg'),
  platinum: require('../../../assets/ranks/muscle/platinum.jpg'),
  diamond: require('../../../assets/ranks/muscle/diamond.jpg'),
  champion: require('../../../assets/ranks/muscle/champion.jpg'),
  titan: require('../../../assets/ranks/muscle/titan.jpg'),
  olympian: require('../../../assets/ranks/muscle/olympian.jpg'),
};

export const TENDON_RANK_IMAGES: Record<TendonMaterialTier, ImageSourcePropType> = {
  cord: require('../../../assets/ranks/tendon/cord.jpg'),
  cable: require('../../../assets/ranks/tendon/cable.jpg'),
  kevlar: require('../../../assets/ranks/tendon/kevlar.jpg'),
  carbon: require('../../../assets/ranks/tendon/carbon.jpg'),
  titanium: require('../../../assets/ranks/tendon/titanium.jpg'),
  adamant: require('../../../assets/ranks/tendon/adamant.jpg'),
};

export function RankEmblem({
  kind,
  tier,
  size = 24,
  borderColor,
}: {
  kind: 'muscle' | 'tendon';
  tier: MuscleRankTier | TendonMaterialTier;
  size?: number;
  borderColor?: string;
}) {
  const source =
    kind === 'muscle'
      ? MUSCLE_RANK_IMAGES[tier as MuscleRankTier]
      : TENDON_RANK_IMAGES[tier as TendonMaterialTier];

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        backgroundColor: '#0C0C0D',
        overflow: 'hidden',
        borderWidth: borderColor ? 1 : 0,
        borderColor: borderColor ?? 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Image
        source={source}
        resizeMode="cover"
        style={{ width: size * 1.12, height: size * 1.12 }}
      />
    </View>
  );
}
