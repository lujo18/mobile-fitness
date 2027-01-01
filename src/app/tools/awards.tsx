import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Award, ChevronLeft, Flame, Lock, Share2, Shield, Sparkles } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { RankEmblem } from '@/components/bodygraph/rankAssets';
import { getMuscleTierPalette, getTendonTierPalette } from '@/components/bodygraph/RankBadges';
import { StreakMedallionSvg } from '@/components/bodygraph/StreakMedallionSvg';
import { computeSideAsymmetryList } from '@/engines/muscleMapBridge';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import { buildAwardsCabinet, type AwardBadgeStatus } from '@/store/slices/awardsSlice';
import { CITRON_CADRE } from '@/theme/tokens';
import type { MuscleRankTier, TendonMaterialTier } from '@/types/domain';
import { sharePosterCapture } from '@/utils/sharePoster';

const C = CITRON_CADRE.colors;

export default function AwardsCabinetScreen() {
  const router = useRouter();
  const { data, areaRanks, muscleSideCache } = useSinew();
  useSyncUniwindTheme(data.profile.themeMode);
  const paletteMode = data.bodyDisplayPrefs.rankPaletteMode;

  const [selectedAward, setSelectedAward] = useState<{
    kind: 'muscle' | 'tendon';
    item: AwardBadgeStatus;
  } | null>(null);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const cardRef = useRef<React.ComponentRef<typeof View> | null>(null);

  const totalPrCount = useMemo(
    () =>
      data.sessions.reduce(
        (sum, ses) =>
          sum +
          ses.exercises.reduce(
            (eSum, se) => eSum + se.sets.filter((st) => st.isPrE1rm || st.isPrVolume).length,
            0
          ),
        0
      ),
    [data.sessions]
  );

  const maxAsym = useMemo(() => {
    const list = computeSideAsymmetryList(muscleSideCache, 0, 25000);
    return list[0]?.deltaPct ?? null;
  }, [muscleSideCache]);

  const cabinet = useMemo(
    () =>
      buildAwardsCabinet({
        areaRanks,
        tendonStates: data.tendonStates,
        rankHistory: data.rankHistory,
        totalSessions: data.sessions.length,
        totalPrCount,
        maxAsymmetryPct: maxAsym,
      }),
    [areaRanks, data.tendonStates, data.rankHistory, data.sessions.length, totalPrCount, maxAsym]
  );

  const pctUnlocked = Math.round((cabinet.earnedCount / Math.max(1, cabinet.totalCount)) * 100);

  const handleShareSelected = async () => {
    if (!selectedAward) return;
    const sw =
      selectedAward.kind === 'tendon'
        ? getTendonTierPalette(selectedAward.item.tier as TendonMaterialTier, paletteMode)
        : getMuscleTierPalette(selectedAward.item.tier as MuscleRankTier, paletteMode);
    const res = await sharePosterCapture({
      viewRef: cardRef.current,
      fileName: `sinew-award-${selectedAward.item.tier}`,
      summaryText: `Sinew Award Unlocked: ${sw.label.toUpperCase()} (${selectedAward.item.minScore}–${selectedAward.item.maxScore})`,
    });
    setShareMsg(res.message);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.canvas }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 18 }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Pressable
            onPress={() => router.back()}
            style={{
              width: 38,
              height: 38,
              borderRadius: 9999,
              backgroundColor: C.surface,
              borderWidth: 0.75,
              borderColor: C.hairline,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <ChevronLeft size={20} color={C.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700', letterSpacing: 1.5 }}>
              TROPHY CASE
            </Text>
            <Text style={{ color: C.ink, fontSize: 22, fontWeight: '900' }}>AWARDS</Text>
          </View>
          <Award size={22} color={C.citron} />
        </View>

        {/* Summary Hero */}
        <LinearGradient
          colors={['#232613', '#151518']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 22,
            borderWidth: 1.25,
            borderColor: 'rgba(227,255,31,0.45)',
            padding: 18,
            gap: 10,
          }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <Text style={{ color: C.citron, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2 }}>
                COLLECTION PROGRESS
              </Text>
              <Text style={{ color: C.ink, fontSize: 32, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
                {cabinet.earnedCount}
                <Text style={{ color: C.secondary, fontSize: 18, fontWeight: '700' }}>
                  {' '}/ {cabinet.totalCount}
                </Text>
              </Text>
            </View>
            <Text style={{ color: C.citron, fontSize: 16, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
              {pctUnlocked}%
            </Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
            <View style={{ width: `${Math.max(4, pctUnlocked)}%`, height: '100%', backgroundColor: C.citron, borderRadius: 3 }} />
          </View>
        </LinearGradient>

        {/* 9 Muscle Strength Crests */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Sparkles size={14} color={C.citron} />
            <Text style={{ color: C.ink, fontSize: 13, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>
              Muscle Strength Crests (9)
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {cabinet.muscleAwards.map((a) => {
              const sw = getMuscleTierPalette(a.tier, paletteMode);
              return (
                <Pressable
                  key={a.tier}
                  onPress={() => {
                    setShareMsg(null);
                    setSelectedAward({ kind: 'muscle', item: a });
                  }}
                  style={{
                    width: '31%',
                    backgroundColor: a.earned ? sw.bg : '#151518',
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: a.earned ? sw.border : '#27272B',
                    padding: 10,
                    alignItems: 'center',
                    gap: 6,
                    opacity: a.earned ? 1 : 0.52,
                  }}>
                  <View style={{ position: 'relative' }}>
                    <RankEmblem kind="muscle" tier={a.tier} size={56} borderColor={a.earned ? sw.border : undefined} />
                    {!a.earned && (
                      <View
                        style={{
                          position: 'absolute',
                          bottom: -2,
                          right: -2,
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          backgroundColor: '#1B1B1E',
                          borderWidth: 1,
                          borderColor: '#3A3A40',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Lock size={10} color={C.tertiary} />
                      </View>
                    )}
                  </View>
                  <Text style={{ color: a.earned ? sw.fg : C.secondary, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>
                    {sw.label}
                  </Text>
                  <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                    {a.earned ? 'Earned' : `${a.minScore}+`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 6 Tendon Material Hexes */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Shield size={14} color="#5EEAD4" />
            <Text style={{ color: C.ink, fontSize: 13, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>
              Tendon Material Hexes (6)
            </Text>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {cabinet.tendonAwards.map((a) => {
              const sw = getTendonTierPalette(a.tier, paletteMode);
              return (
                <Pressable
                  key={a.tier}
                  onPress={() => {
                    setShareMsg(null);
                    setSelectedAward({ kind: 'tendon', item: a });
                  }}
                  style={{
                    width: '31%',
                    backgroundColor: a.earned ? sw.bg : '#151518',
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: a.earned ? sw.border : '#27272B',
                    padding: 10,
                    alignItems: 'center',
                    gap: 6,
                    opacity: a.earned ? 1 : 0.52,
                  }}>
                  <View style={{ position: 'relative' }}>
                    <RankEmblem kind="tendon" tier={a.tier} size={56} borderColor={a.earned ? sw.border : undefined} />
                    {!a.earned && (
                      <View
                        style={{
                          position: 'absolute',
                          bottom: -2,
                          right: -2,
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          backgroundColor: '#1B1B1E',
                          borderWidth: 1,
                          borderColor: '#3A3A40',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        <Lock size={10} color={C.tertiary} />
                      </View>
                    )}
                  </View>
                  <Text style={{ color: a.earned ? sw.fg : C.secondary, fontSize: 11, fontWeight: '800', textTransform: 'uppercase' }}>
                    {sw.label}
                  </Text>
                  <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                    {a.earned ? 'Earned' : `${a.minScore}+`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* 5 Longevity & Consistency Badges */}
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Flame size={14} color="#FF7B57" />
            <Text style={{ color: C.ink, fontSize: 13, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' }}>
              Longevity Streaks (5)
            </Text>
          </View>
          {cabinet.bonusBadges.map((b) => (
            <View
              key={b.id}
              style={{
                backgroundColor: C.surface,
                borderRadius: 18,
                borderWidth: 0.75,
                borderColor: b.earned ? b.accentColor : C.hairline,
                padding: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}>
              <StreakMedallionSvg badgeId={b.id} accentColor={b.accentColor} earned={b.earned} size={46} />
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: b.earned ? b.accentColor : C.ink, fontSize: 13.5, fontWeight: '800' }} numberOfLines={1}>
                      {b.title}
                    </Text>
                    <Text style={{ color: C.secondary, fontSize: 11.5 }}>{b.subtitle}</Text>
                  </View>
                  <Text
                    style={{
                      flexShrink: 0,
                      color: b.earned ? b.accentColor : C.tertiary,
                      fontSize: 10.5,
                      fontWeight: '800',
                      fontVariant: ['tabular-nums'],
                    }}>
                    {b.earned ? 'UNLOCKED' : b.progressText}
                  </Text>
                </View>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: '#2A2A30', overflow: 'hidden' }}>
                  <View style={{ width: `${Math.round(b.progress * 100)}%`, height: '100%', backgroundColor: b.accentColor }} />
                </View>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Crest Detail & Share Modal */}
      <Modal
        visible={Boolean(selectedAward)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedAward(null)}>
        {selectedAward && (() => {
          const sw =
            selectedAward.kind === 'tendon'
              ? getTendonTierPalette(selectedAward.item.tier as TendonMaterialTier, paletteMode)
              : getMuscleTierPalette(selectedAward.item.tier as MuscleRankTier, paletteMode);
          return (
            <SafeAreaView style={{ flex: 1, backgroundColor: 'rgba(12,12,13,0.95)', justifyContent: 'center', padding: 20 }}>
              <View style={{ gap: 14, alignItems: 'center' }}>
                <View ref={cardRef} collapsable={false} style={{ width: '100%', maxWidth: 320 }}>
                  <LinearGradient
                    colors={[sw.grad[1], '#111114', '#0C0C0D']}
                    style={{
                      borderRadius: 26,
                      borderWidth: 1.5,
                      borderColor: selectedAward.item.earned ? sw.border : '#303034',
                      padding: 24,
                      alignItems: 'center',
                      gap: 12,
                    }}>
                    <RankEmblem
                      kind={selectedAward.kind}
                      tier={selectedAward.item.tier as MuscleRankTier | TendonMaterialTier}
                      size={118}
                      borderColor={sw.border}
                    />
                    <Text style={{ color: sw.fg, fontSize: 28, fontWeight: '900', textTransform: 'uppercase' }}>
                      {sw.label}
                    </Text>
                    <Text style={{ color: C.secondary, fontSize: 12, fontWeight: '700' }}>
                      {selectedAward.kind === 'tendon' ? 'Tendon Durability Material' : 'Muscle Strength Rank'} · {selectedAward.item.minScore}–{selectedAward.item.maxScore}
                    </Text>
                    {selectedAward.item.earned ? (
                      <Text style={{ color: C.citron, fontSize: 11.5, fontWeight: '800' }}>
                        {selectedAward.item.bestEntityName ? `Peak: ${selectedAward.item.bestEntityName}` : 'Unlocked'}
                        {selectedAward.item.unlockedAt ? ` · ${selectedAward.item.unlockedAt.slice(0, 10)}` : ''}
                      </Text>
                    ) : (
                      <Text style={{ color: C.tertiary, fontSize: 11.5, fontWeight: '700' }}>
                        Reach score {selectedAward.item.minScore} to unlock
                      </Text>
                    )}
                  </LinearGradient>
                </View>

                {shareMsg && <Text style={{ color: C.citron, fontSize: 12, fontWeight: '700' }}>{shareMsg}</Text>}

                <View style={{ flexDirection: 'row', gap: 10, width: '100%', maxWidth: 320 }}>
                  <Pressable
                    onPress={() => setSelectedAward(null)}
                    style={{
                      flex: 1,
                      backgroundColor: C.surface,
                      borderRadius: 9999,
                      paddingVertical: 12,
                      alignItems: 'center',
                    }}>
                    <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '800' }}>Close</Text>
                  </Pressable>
                  {selectedAward.item.earned && (
                    <Pressable
                      onPress={handleShareSelected}
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        gap: 6,
                        backgroundColor: C.citron,
                        borderRadius: 9999,
                        paddingVertical: 12,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}>
                      <Share2 size={14} color={C.onCitron} />
                      <Text style={{ color: C.onCitron, fontSize: 13.5, fontWeight: '800' }}>Share</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </SafeAreaView>
          );
        })()}
      </Modal>
    </SafeAreaView>
  );
}
