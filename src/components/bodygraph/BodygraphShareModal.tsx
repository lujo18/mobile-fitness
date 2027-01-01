import { LinearGradient } from 'expo-linear-gradient';
import { Award, Download, Share2, X } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { ActivityRingCluster } from '@/components/bodygraph/ActivityRingCluster';
import {
  BODY_VIEW_STYLES,
  buildHeatmapHighlights,
  HEATMAP_SCALES,
  MUSCLE_DISPLAY_NAMES,
  MUSCLE_TO_BODY_AREA,
  MuscleMapView,
  type BodyGender,
  type MuscleHighlight,
  type MuscleIntensity,
  type MuscleSlug,
} from '@/components/bodygraph/musclemap';
import { RankEmblem } from '@/components/bodygraph/rankAssets';
import { getMuscleTierPalette, getTendonTierPalette } from '@/components/bodygraph/RankBadges';
import type { BodyRecoverySummary } from '@/engines/recovery';
import type { AreaRankSummary } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';
import type {
  BodyAreaId,
  MuscleRankTier,
  RankHistoryEntry,
  RankPaletteMode,
  TendonMaterialTier,
} from '@/types/domain';
import { sharePosterCapture } from '@/utils/sharePoster';

const C = CITRON_CADRE.colors;

type PosterTemplate = 'bodygraph' | 'rank_card';

interface BodygraphShareModalProps {
  visible: boolean;
  sex: BodyGender;
  mode: 'ranks' | 'freshness';
  areaRanks: Record<BodyAreaId, AreaRankSummary>;
  recovery: BodyRecoverySummary;
  tendonAvgScore?: number;
  showSubGroups?: boolean;
  paletteMode?: RankPaletteMode;
  asymmetry?: { muscleSlug: MuscleSlug; dominant: 'left' | 'right'; deltaPct: number } | null;
  latestPromotion?: RankHistoryEntry | null;
  displayName?: string;
  topLabel?: string;
  initialTemplate?: PosterTemplate;
  onClose: () => void;
}

export function BodygraphShareModal({
  visible,
  sex,
  mode,
  areaRanks,
  recovery,
  tendonAvgScore = 300,
  showSubGroups = false,
  paletteMode: initialPaletteMode = 'vivid',
  asymmetry = null,
  latestPromotion = null,
  displayName,
  topLabel,
  initialTemplate = 'bodygraph',
  onClose,
}: BodygraphShareModalProps) {
  const posterRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const [template, setTemplate] = useState<PosterTemplate>(initialTemplate);
  const [paletteMode, setPaletteMode] = useState<RankPaletteMode>(initialPaletteMode);
  const [sharing, setSharing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const strengthAvg = useMemo(() => {
    const vals = Object.values(areaRanks)
      .map((a) => a.rank.score1000)
      .filter((s) => s > 0);
    if (vals.length === 0) return 0;
    return Math.round(vals.reduce((acc, v) => acc + v, 0) / vals.length);
  }, [areaRanks]);

  const topArea = useMemo(() => {
    const sorted = Object.values(areaRanks)
      .filter((a) => a.rank.score1000 > 0)
      .sort((a, b) => b.rank.score1000 - a.rank.score1000);
    return sorted[0] ?? null;
  }, [areaRanks]);

  const highlights = useMemo<Partial<Record<MuscleSlug, MuscleHighlight>>>(() => {
    if (mode === 'freshness') {
      const entries: MuscleIntensity[] = [];
      for (const [slug, areaId] of Object.entries(MUSCLE_TO_BODY_AREA) as Array<
        [MuscleSlug, BodyAreaId | null]
      >) {
        if (!areaId) continue;
        const rec = recovery.areas[areaId];
        if (!rec || rec.status === 'untrained' || rec.status === 'fresh') {
          entries.push({ muscle: slug, intensity: 0, color: '#585863' });
          continue;
        }
        const fatigue = Math.min(1, Math.max(0.25, 1 - rec.recoveryPct / 100));
        entries.push({
          muscle: slug,
          intensity: rec.status === 'fatigued' ? Math.max(0.85, fatigue) : Math.min(0.65, Math.max(0.35, fatigue)),
        });
      }
      return buildHeatmapHighlights(entries, { colorScale: HEATMAP_SCALES.citron });
    }

    const map: Partial<Record<MuscleSlug, MuscleHighlight>> = {};
    for (const [slug, areaId] of Object.entries(MUSCLE_TO_BODY_AREA) as Array<
      [MuscleSlug, BodyAreaId | null]
    >) {
      if (!areaId) continue;
      const rank = areaRanks[areaId];
      if (rank && rank.rank.score1000 > 0) {
        map[slug] = {
          muscle: slug,
          fill: { kind: 'color', color: getMuscleTierPalette(rank.rank.tier, paletteMode).fg },
        };
      }
    }
    return map;
  }, [mode, areaRanks, recovery, paletteMode]);

  const daysText =
    recovery.daysSinceLastWorkout === null ? '—' : String(recovery.daysSinceLastWorkout);

  const figureW = sex === 'female' ? 120 : 134;
  const figureH = sex === 'female' ? 268 : 236;

  // Featured Rank Award Card data
  const cardData = useMemo(() => {
    if (latestPromotion) {
      const isTendon = latestPromotion.entityType === 'tendon';
      const swatch = isTendon
        ? getTendonTierPalette(latestPromotion.newTier as TendonMaterialTier, paletteMode)
        : getMuscleTierPalette(latestPromotion.newTier as MuscleRankTier, paletteMode);
      return {
        kind: isTendon ? ('tendon' as const) : ('muscle' as const),
        tier: latestPromotion.newTier as MuscleRankTier | TendonMaterialTier,
        prevTierLabel: latestPromotion.prevTier ? latestPromotion.prevTier.toUpperCase() : 'UNRANKED',
        title: latestPromotion.entityName,
        score: latestPromotion.newScore1000,
        subtitle: latestPromotion.entityType === 'tendon' ? 'TENDON DURABILITY TIER' : 'STRENGTH RANK PROMOTION',
        swatch,
      };
    }
    if (topArea) {
      const swatch = getMuscleTierPalette(topArea.rank.tier, paletteMode);
      return {
        kind: 'muscle' as const,
        tier: topArea.rank.tier,
        prevTierLabel: 'CURRENT PEAK',
        title: topArea.label,
        score: topArea.rank.score1000,
        subtitle: `${Math.round(topArea.rank.percentile)}TH PERCENTILE`,
        swatch,
      };
    }
    const tScore = Math.max(1, Math.min(1000, Math.round(tendonAvgScore)));
    const fallbackTier: TendonMaterialTier =
      tScore >= 850
        ? 'adamant'
        : tScore >= 700
          ? 'titanium'
          : tScore >= 500
            ? 'carbon'
            : tScore >= 350
              ? 'kevlar'
              : tScore >= 200
                ? 'cable'
                : 'cord';
    const swatch = getTendonTierPalette(fallbackTier, paletteMode);
    return {
      kind: 'tendon' as const,
      tier: fallbackTier,
      prevTierLabel: 'CHASSIS BASELINE',
      title: 'TENDON DURABILITY',
      score: tScore,
      subtitle: 'LOG A SET TO UNLOCK MUSCLE RANKS',
      swatch,
    };
  }, [latestPromotion, topArea, paletteMode, tendonAvgScore]);

  const handleShare = async () => {
    setSharing(true);
    setStatusMsg(null);
    const summaryText =
      template === 'rank_card'
        ? `Sinew Rank Award · ${cardData.title}: ${cardData.swatch.label.toUpperCase()} (${cardData.score}/1000)`
        : `Sinew Snapshot · ${daysText}d since workout · ${recovery.freshCount} fresh groups · Engine ${strengthAvg} · Chassis ${tendonAvgScore}${topLabel ? ` · ${topLabel}` : ''}`;

    const res = await sharePosterCapture({
      viewRef: posterRef.current,
      fileName: template === 'rank_card' ? 'sinew-rank-award' : 'sinew-bodygraph-poster',
      summaryText,
    });
    setStatusMsg(res.message);
    setSharing(false);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: 'rgba(12,12,13,0.97)', justifyContent: 'center' }}>
        <ScrollView contentContainerStyle={{ padding: 16, alignItems: 'center', gap: 12 }}>
          {/* Header + Close */}
          <View style={{ width: '100%', maxWidth: 344, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800', letterSpacing: 0.4 }}>
              SHARE POSTER STUDIO
            </Text>
            <Pressable
              accessibilityLabel="Close share modal"
              onPress={onClose}
              style={{ width: 34, height: 34, borderRadius: 9999, backgroundColor: C.surface, alignItems: 'center', justifyContent: 'center' }}>
              <X size={18} color={C.ink} />
            </Pressable>
          </View>

          {/* Template & Palette Switcher */}
          <View style={{ width: '100%', maxWidth: 344, flexDirection: 'row', gap: 8, justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', backgroundColor: C.surface, borderRadius: 9999, padding: 3, flex: 1 }}>
              {(
                [
                  { id: 'bodygraph', label: 'Bodygraph' },
                  { id: 'rank_card', label: 'Rank Award' },
                ] as const
              ).map((t) => {
                const active = template === t.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => setTemplate(t.id)}
                    style={{
                      flex: 1,
                      paddingVertical: 6,
                      borderRadius: 9999,
                      backgroundColor: active ? C.citron : 'transparent',
                      alignItems: 'center',
                    }}>
                    <Text style={{ color: active ? C.onCitron : C.secondary, fontSize: 11.5, fontWeight: '800' }}>
                      {t.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              onPress={() => setPaletteMode((m) => (m === 'vivid' ? 'citron_mono' : 'vivid'))}
              style={{
                backgroundColor: C.surface,
                borderRadius: 9999,
                borderWidth: 0.75,
                borderColor: C.hairline,
                paddingHorizontal: 12,
                justifyContent: 'center',
              }}>
              <Text style={{ color: C.ink, fontSize: 11, fontWeight: '800' }}>
                {paletteMode === 'vivid' ? 'Vivid' : 'Mono'}
              </Text>
            </Pressable>
          </View>

          {/* Poster Canvas */}
          <View ref={posterRef} collapsable={false} style={{ width: '100%', maxWidth: 344 }}>
            {template === 'bodygraph' ? (
              <LinearGradient
                colors={['#19191E', '#0D0D0F', '#141510']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{
                  borderRadius: 26,
                  borderWidth: 1.5,
                  borderColor: paletteMode === 'vivid' ? 'rgba(227,255,31,0.65)' : C.citron,
                  padding: 18,
                  gap: 12,
                }}>
                {/* Header */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View>
                    <Text style={{ color: C.citron, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'], lineHeight: 30 }}>
                      {daysText}
                    </Text>
                    <Text style={{ color: C.secondary, fontSize: 8.5, fontWeight: '700', letterSpacing: 0.8 }}>
                      DAYS SINCE{'\n'}WORKOUT
                    </Text>
                  </View>
                  <View style={{ alignItems: 'center', paddingTop: 2 }}>
                    <Text style={{ color: C.ink, fontSize: 12, fontWeight: '900', letterSpacing: 3.5 }}>SINEW</Text>
                    <Text style={{ color: C.tertiary, fontSize: 8.5, fontWeight: '700', letterSpacing: 1 }}>
                      {displayName ? displayName.toUpperCase() : mode === 'freshness' ? 'RECOVERY MAP' : 'ENGINE VS CHASSIS'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: C.ink, fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'], lineHeight: 30 }}>
                      {recovery.freshCount}
                    </Text>
                    <Text style={{ color: C.secondary, fontSize: 8.5, fontWeight: '700', letterSpacing: 0.8, textAlign: 'right' }}>
                      FRESH{'\n'}GROUPS
                    </Text>
                  </View>
                </View>

                {/* Dual Front + Back MuscleMap */}
                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-evenly',
                    alignItems: 'center',
                    backgroundColor: '#0F0F12',
                    borderRadius: 20,
                    paddingVertical: 12,
                    paddingHorizontal: 6,
                    borderWidth: 0.75,
                    borderColor: 'rgba(255,255,255,0.08)',
                  }}>
                  {(['front', 'back'] as const).map((viewSide) => (
                    <View key={viewSide} style={{ alignItems: 'center', gap: 5, flex: 1 }}>
                      <MuscleMapView
                        gender={sex}
                        side={viewSide}
                        width={figureW}
                        height={figureH}
                        style={BODY_VIEW_STYLES.citronCadre}
                        highlights={highlights}
                        showSubGroups={showSubGroups}
                      />
                      <Text style={{ color: C.tertiary, fontSize: 9, fontWeight: '800', letterSpacing: 1.8 }}>
                        {viewSide.toUpperCase()}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Apple Fitness-style Ring Telemetry Bar */}
                <View
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.03)',
                    borderRadius: 16,
                    padding: 10,
                    borderWidth: 0.5,
                    borderColor: 'rgba(255,255,255,0.07)',
                  }}>
                  <ActivityRingCluster
                    size={68}
                    strokeWidth={6}
                    showLegend
                    rings={[
                      {
                        id: 'p_strength',
                        label: 'Engine',
                        valueText: strengthAvg > 0 ? `${strengthAvg}` : '—',
                        progress: strengthAvg / 1000,
                        colors: paletteMode === 'vivid' ? ['#68A4FF', '#3B82F6'] : ['#FFFFFF', '#A1A1AA'],
                        trackColor: 'rgba(104,164,255,0.16)',
                      },
                      {
                        id: 'p_tendon',
                        label: 'Chassis',
                        valueText: `${tendonAvgScore}`,
                        progress: tendonAvgScore / 1000,
                        colors: ['#E3FF1F', '#84CC16'],
                        trackColor: 'rgba(227,255,31,0.15)',
                      },
                      {
                        id: 'p_fresh',
                        label: 'Fresh',
                        valueText: `${recovery.freshCount}/11`,
                        progress: recovery.freshCount / 11,
                        colors: paletteMode === 'vivid' ? ['#5EEAD4', '#0F766E'] : ['#C4DC20', '#5B6718'],
                        trackColor: 'rgba(94,234,212,0.14)',
                      },
                    ]}
                  />
                </View>

                {/* Footer callouts */}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  {asymmetry ? (
                    <Text style={{ color: '#FF7B57', fontSize: 9.5, fontWeight: '800' }}>
                      {MUSCLE_DISPLAY_NAMES[asymmetry.muscleSlug]}: +{asymmetry.deltaPct}% {asymmetry.dominant.toUpperCase()}
                    </Text>
                  ) : topArea ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                      <RankEmblem kind="muscle" tier={topArea.rank.tier} size={20} />
                      <Text style={{ color: C.ink, fontSize: 10, fontWeight: '800' }}>
                        {topArea.label}: {topArea.rank.tier.toUpperCase()}
                      </Text>
                    </View>
                  ) : (
                    <Text style={{ color: C.secondary, fontSize: 9.5, fontWeight: '700' }}>
                      {mode === 'freshness' ? 'Freshness Heatmap' : 'Muscle Strength Map'}
                    </Text>
                  )}
                  <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700' }}>
                    {new Date().toISOString().slice(0, 10)}
                  </Text>
                </View>
              </LinearGradient>
            ) : (
              /* Apple Fitness Award-style Rank Promotion Poster */
              <LinearGradient
                colors={[cardData.swatch.grad[1], '#121215', '#0C0C0D']}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
                style={{
                  borderRadius: 28,
                  borderWidth: 1.5,
                  borderColor: cardData.swatch.border,
                  padding: 24,
                  alignItems: 'center',
                  gap: 14,
                }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Award size={14} color={cardData.swatch.fg} />
                  <Text style={{ color: cardData.swatch.fg, fontSize: 10.5, fontWeight: '900', letterSpacing: 1.8 }}>
                    {cardData.subtitle}
                  </Text>
                </View>

                <View
                  style={{
                    width: 146,
                    height: 146,
                    borderRadius: 73,
                    borderWidth: 2,
                    borderColor: cardData.swatch.border,
                    backgroundColor: '#0C0C0D',
                    alignItems: 'center',
                    justifyContent: 'center',
                    shadowColor: cardData.swatch.fg,
                    shadowOpacity: 0.4,
                    shadowRadius: 22,
                  }}>
                  <RankEmblem kind={cardData.kind} tier={cardData.tier} size={126} />
                </View>

                <View style={{ alignItems: 'center', gap: 4 }}>
                  <Text style={{ color: C.secondary, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 }}>
                    {cardData.prevTierLabel} →
                  </Text>
                  <Text
                    style={{
                      color: cardData.swatch.fg,
                      fontSize: 34,
                      fontWeight: '900',
                      letterSpacing: -0.6,
                      textTransform: 'uppercase',
                    }}>
                    {cardData.swatch.label}
                  </Text>
                  <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800', marginTop: 2 }}>
                    {cardData.title}
                  </Text>
                  <Text style={{ color: C.secondary, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                    SCORE {cardData.score} / 1000
                  </Text>
                </View>

                <View
                  style={{
                    width: '100%',
                    borderTopWidth: 0.75,
                    borderTopColor: 'rgba(255,255,255,0.1)',
                    paddingTop: 12,
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                  <Text style={{ color: C.ink, fontSize: 11, fontWeight: '900', letterSpacing: 3 }}>SINEW</Text>
                  <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700' }}>
                    {displayName ? `${displayName} · ` : ''}
                    {new Date().toISOString().slice(0, 10)}
                  </Text>
                </View>
              </LinearGradient>
            )}
          </View>

          {statusMsg && (
            <Text style={{ color: C.citron, fontSize: 12, fontWeight: '700' }}>{statusMsg}</Text>
          )}

          <Pressable
            disabled={sharing}
            onPress={handleShare}
            style={{
              width: '100%',
              maxWidth: 344,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: C.citron,
              borderRadius: 9999,
              paddingVertical: 13,
            }}>
            {Platform.OS === 'web' ? (
              <Download size={16} color={C.onCitron} />
            ) : (
              <Share2 size={16} color={C.onCitron} />
            )}
            <Text style={{ color: C.onCitron, fontSize: 14, fontWeight: '800' }}>
              {sharing
                ? 'Preparing Poster…'
                : Platform.OS === 'web'
                  ? 'Download PNG / Share'
                  : 'Share PNG Poster'}
            </Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}
