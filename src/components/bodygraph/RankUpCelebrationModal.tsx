import { LinearGradient } from 'expo-linear-gradient';
import { Award, Share2 } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, SafeAreaView, Text, View } from 'react-native';

import { RankEmblem } from '@/components/bodygraph/rankAssets';
import { getMuscleTierPalette, getTendonTierPalette } from '@/components/bodygraph/RankBadges';
import { CITRON_CADRE } from '@/theme/tokens';
import type {
  MuscleRankTier,
  RankHistoryEntry,
  RankPaletteMode,
  TendonMaterialTier,
} from '@/types/domain';
import { sharePosterCapture } from '@/utils/sharePoster';

const C = CITRON_CADRE.colors;

/**
 * Full-screen Apple Fitness Award-style rank promotion reveal modal.
 * Opens automatically after completing a workout that crosses a rank tier/sub-tier.
 */
export function RankUpCelebrationModal({
  visible,
  promotion,
  paletteMode = 'vivid',
  onClose,
}: {
  visible: boolean;
  promotion: RankHistoryEntry | null;
  paletteMode?: RankPaletteMode;
  onClose: () => void;
}) {
  const scaleAnim = useRef(new Animated.Value(0.65)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const cardRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setMsg(null);
    scaleAnim.setValue(0.65);
    opacityAnim.setValue(0);
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }),
      Animated.timing(opacityAnim, { toValue: 1, duration: 280, useNativeDriver: true }),
    ]).start();
  }, [visible, promotion?.id, scaleAnim, opacityAnim]);

  if (!promotion) return null;

  const isTendon = promotion.entityType === 'tendon';
  const swatch = isTendon
    ? getTendonTierPalette(promotion.newTier as TendonMaterialTier, paletteMode)
    : getMuscleTierPalette(promotion.newTier as MuscleRankTier, paletteMode);

  const handleShare = async () => {
    const res = await sharePosterCapture({
      viewRef: cardRef.current,
      fileName: `sinew-rank-up-${promotion.newTier}`,
      summaryText: `Promoted to ${swatch.label.toUpperCase()} on ${promotion.entityName} (${promotion.newScore1000}/1000) in Sinew!`,
    });
    setMsg(res.message);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: 'rgba(12,12,13,0.96)', justifyContent: 'center', padding: 20 }}>
        <View style={{ alignItems: 'center', gap: 16 }}>
          <Animated.View
            ref={cardRef}
            collapsable={false}
            style={{
              width: '100%',
              maxWidth: 332,
              opacity: opacityAnim,
              transform: [{ scale: scaleAnim }],
            }}>
            <LinearGradient
              colors={[swatch.grad[1], '#121216', '#0C0C0D']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={{
                borderRadius: 28,
                borderWidth: 1.5,
                borderColor: swatch.border,
                padding: 26,
                alignItems: 'center',
                gap: 14,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Award size={14} color={swatch.fg} />
                <Text style={{ color: swatch.fg, fontSize: 10.5, fontWeight: '900', letterSpacing: 1.8 }}>
                  {isTendon ? 'TENDON TIER PROMOTED' : 'NEW RANK UNLOCKED'}
                </Text>
              </View>

              <View
                style={{
                  width: 148,
                  height: 148,
                  borderRadius: 74,
                  borderWidth: 2,
                  borderColor: swatch.border,
                  backgroundColor: '#0C0C0D',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <RankEmblem
                  kind={isTendon ? 'tendon' : 'muscle'}
                  tier={promotion.newTier as MuscleRankTier | TendonMaterialTier}
                  size={128}
                />
              </View>

              <View style={{ alignItems: 'center', gap: 4 }}>
                <Text style={{ color: C.secondary, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 }}>
                  {promotion.prevTier ? `${promotion.prevTier.toUpperCase()} →` : 'FIRST RANK →'}
                </Text>
                <Text style={{ color: swatch.fg, fontSize: 34, fontWeight: '900', textTransform: 'uppercase' }}>
                  {swatch.label}
                </Text>
                <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800' }}>{promotion.entityName}</Text>
                <Text style={{ color: C.secondary, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                  SCORE {promotion.newScore1000} / 1000
                </Text>
              </View>
            </LinearGradient>
          </Animated.View>

          {msg && <Text style={{ color: C.citron, fontSize: 12, fontWeight: '700' }}>{msg}</Text>}

          <View style={{ width: '100%', maxWidth: 332, gap: 10 }}>
            <Pressable
              onPress={handleShare}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: C.citron,
                borderRadius: 9999,
                paddingVertical: 13,
              }}>
              <Share2 size={15} color={C.onCitron} />
              <Text style={{ color: C.onCitron, fontSize: 14, fontWeight: '800' }}>Share Award</Text>
            </Pressable>
            <Pressable
              onPress={onClose}
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: C.surface,
                borderRadius: 9999,
                paddingVertical: 12,
              }}>
              <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '800' }}>Continue</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
