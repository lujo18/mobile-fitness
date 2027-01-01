import { Chip } from 'heroui-native';
import { Activity, Award, Layers, Palette, Share2, Shield } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Circle, G } from 'react-native-svg';

import { BodygraphShareModal } from '@/components/bodygraph/BodygraphShareModal';
import {
  BODY_VIEW_STYLES,
  buildHeatmapHighlights,
  HEATMAP_SCALES,
  HeatmapLegend,
  MUSCLE_DISPLAY_NAMES,
  MUSCLE_TO_BODY_AREA,
  MUSCLEMAP_TENDON_ANCHORS,
  MuscleMapView,
  STRUCTURAL_SLUG_TO_TENDON,
  type BodyGender,
  type BodySide,
  type MuscleHighlight,
  type MuscleIntensity,
  type MuscleSide,
  type MuscleSlug,
} from '@/components/bodygraph/musclemap';
import { RankEmblem } from '@/components/bodygraph/rankAssets';
import {
  getMuscleTierPalette,
  getTendonTierPalette,
  MuscleRankBadge,
  TendonMaterialBadge,
} from '@/components/bodygraph/RankBadges';
import { BODY_AREAS, TENDON_MAP } from '@/data/catalog';
import type { SideAsymmetryItem } from '@/engines/muscleMapBridge';
import { scoreToTendonRank } from '@/engines/ranking';
import { computeMuscleRecovery, type BodyRecoverySummary } from '@/engines/recovery';
import type { AreaRankSummary, WorkoutSession } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';
import type {
  BodyAreaId,
  BodyDisplayPrefs,
  Exercise,
  MuscleRankTier,
  MuscleSideCacheRow,
  RankHistoryEntry,
  RankPaletteMode,
  TendonId,
  TendonState,
} from '@/types/domain';

const C = CITRON_CADRE.colors;

const ALL_MUSCLE_TIERS: MuscleRankTier[] = [
  'wood',
  'bronze',
  'silver',
  'gold',
  'platinum',
  'diamond',
  'champion',
  'titan',
  'olympian',
];

interface Props {
  areaRanks: Record<BodyAreaId, AreaRankSummary>;
  tendonStates: Record<TendonId, TendonState>;
  recovery: BodyRecoverySummary;
  sessions?: WorkoutSession[];
  exerciseMap?: Map<string, Exercise>;
  muscleSideCache?: MuscleSideCacheRow[];
  topSideAsymmetry?: { muscleSlug: MuscleSlug; dominant: 'left' | 'right'; deltaPct: number } | null;
  asymmetryItems?: SideAsymmetryItem[];
  displayPrefs?: BodyDisplayPrefs;
  onUpdateDisplayPrefs?: (patch: Partial<BodyDisplayPrefs>) => void;
  latestPromotion?: RankHistoryEntry | null;
  displayName?: string;
  defaultSex?: BodyGender;
  isDark?: boolean;
  onSelectTendon?: (tendonId: TendonId) => void;
  onViewTendonTrend?: (tendonId: TendonId) => void;
  onLaunchArmor?: (tendonId: TendonId) => void;
  onSelectArea?: (areaId: BodyAreaId) => void;
}

type BodyLayer = 'muscles' | 'freshness' | 'tendons';

export function BodygraphSVG({
  areaRanks,
  tendonStates,
  recovery,
  sessions,
  exerciseMap,
  muscleSideCache = [],
  topSideAsymmetry = null,
  asymmetryItems = [],
  displayPrefs,
  onUpdateDisplayPrefs,
  latestPromotion = null,
  displayName,
  defaultSex = 'male',
  onSelectTendon,
  onViewTendonTrend,
  onLaunchArmor,
  onSelectArea,
}: Props) {
  const [sexState, setSexState] = useState<BodyGender>(displayPrefs?.anatomyGender ?? defaultSex);
  const [side, setSide] = useState<BodySide>('front');
  const [layerState, setLayerState] = useState<BodyLayer>(displayPrefs?.defaultLayer ?? 'muscles');
  const [subGroupsState, setSubGroupsState] = useState<boolean>(displayPrefs?.showSubGroups ?? false);
  const [paletteState, setPaletteState] = useState<RankPaletteMode>(displayPrefs?.rankPaletteMode ?? 'vivid');
  const [freshnessOffsetHours, setFreshnessOffsetHours] = useState<0 | 24 | 48 | 72>(0);
  const [selectedArea, setSelectedArea] = useState<BodyAreaId | null>('chest');
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleSlug | null>('chest');
  const [selectedMuscleSide, setSelectedMuscleSide] = useState<MuscleSide>('both');
  const [selectedTendon, setSelectedTendon] = useState<TendonId | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareTemplate, setShareTemplate] = useState<'bodygraph' | 'rank_card'>('bodygraph');

  const sex = displayPrefs?.anatomyGender ?? sexState;
  const layer = displayPrefs?.defaultLayer ?? layerState;
  const showSubGroups = displayPrefs?.showSubGroups ?? subGroupsState;
  const paletteMode = displayPrefs?.rankPaletteMode ?? paletteState;

  const effectiveRecovery = useMemo(() => {
    if (freshnessOffsetHours === 0 || !sessions || !exerciseMap) return recovery;
    return computeMuscleRecovery(
      sessions,
      exerciseMap,
      BODY_AREAS.map((b) => b.id),
      Date.now() + freshnessOffsetHours * 3_600_000
    );
  }, [freshnessOffsetHours, sessions, exerciseMap, recovery]);

  const splitSideColors = useMemo<Partial<Record<MuscleSlug, { left?: string; right?: string }>>>(() => {
    if (layer !== 'muscles' && layer !== 'freshness') return {};
    const out: Partial<Record<MuscleSlug, { left?: string; right?: string }>> = {};
    if (layer === 'freshness') {
      for (const item of asymmetryItems) {
        if (item.deltaPct >= 15) {
          out[item.muscleSlug] =
            item.dominant === 'left'
              ? { left: '#FF6B4A', right: '#5EEAD4' }
              : { left: '#5EEAD4', right: '#FF6B4A' };
        }
      }
    }
    return out;
  }, [layer, asymmetryItems]);

  const setSex = (next: BodyGender) => {
    setSexState(next);
    onUpdateDisplayPrefs?.({ anatomyGender: next });
  };
  const setLayer = (next: BodyLayer) => {
    setLayerState(next);
    onUpdateDisplayPrefs?.({ defaultLayer: next });
  };
  const toggleSubGroups = () => {
    const next = !showSubGroups;
    setSubGroupsState(next);
    onUpdateDisplayPrefs?.({ showSubGroups: next });
  };
  const togglePalette = () => {
    const next: RankPaletteMode = paletteMode === 'vivid' ? 'citron_mono' : 'vivid';
    setPaletteState(next);
    onUpdateDisplayPrefs?.({ rankPaletteMode: next });
  };

  const handleMusclePress = (muscle: MuscleSlug, tappedSide: MuscleSide) => {
    const areaId = MUSCLE_TO_BODY_AREA[muscle];
    const tendonHint = STRUCTURAL_SLUG_TO_TENDON[muscle] as TendonId | undefined;

    if (layer === 'tendons' && tendonHint && TENDON_MAP[tendonHint]) {
      setSelectedTendon(tendonHint);
      setSelectedArea(null);
      setSelectedMuscle(muscle);
      setSelectedMuscleSide(tappedSide);
      onSelectTendon?.(tendonHint);
      return;
    }

    if (areaId) {
      setSelectedArea(areaId);
      setSelectedTendon(null);
      setSelectedMuscle(muscle);
      setSelectedMuscleSide(tappedSide);
      onSelectArea?.(areaId);
      return;
    }

    if (tendonHint && TENDON_MAP[tendonHint]) {
      setSelectedTendon(tendonHint);
      setSelectedArea(null);
      setSelectedMuscle(muscle);
      setSelectedMuscleSide(tappedSide);
      onSelectTendon?.(tendonHint);
    }
  };

  const handleTendonTap = (id: TendonId) => {
    setSelectedTendon(id);
    setSelectedArea(null);
    setSelectedMuscle(null);
    onSelectTendon?.(id);
  };

  const highlights = useMemo<Partial<Record<MuscleSlug, MuscleHighlight>>>(() => {
    if (layer === 'freshness') {
      const entries: MuscleIntensity[] = [];
      for (const [slug, areaId] of Object.entries(MUSCLE_TO_BODY_AREA) as Array<
        [MuscleSlug, BodyAreaId | null]
      >) {
        if (!areaId) continue;
        const rec = effectiveRecovery.areas[areaId];
        if (!rec || rec.status === 'untrained' || rec.status === 'fresh') {
          entries.push({ muscle: slug, intensity: 0, color: '#585863' });
          continue;
        }
        const fatigueIntensity = Math.min(1, Math.max(0.25, 1 - rec.recoveryPct / 100));
        entries.push({
          muscle: slug,
          intensity:
            rec.status === 'fatigued'
              ? Math.max(0.85, fatigueIntensity)
              : Math.min(0.65, Math.max(0.35, fatigueIntensity)),
        });
      }
      const scale =
        paletteMode === 'vivid' ? HEATMAP_SCALES.thermalSmooth : HEATMAP_SCALES.citron;
      const base = buildHeatmapHighlights(entries, { colorScale: scale });

      // Layer unilateral tendon soreness directly onto left/right rotator-cuff if flagged
      for (const row of muscleSideCache) {
        if (row.muscleSlug === 'rotator-cuff' && (row.side === 'left' || row.side === 'right')) {
          base['rotator-cuff'] = {
            muscle: 'rotator-cuff',
            side: row.side,
            fill: { kind: 'color', color: '#FF6B4A' },
            opacity: 0.95,
          };
        }
      }
      return base;
    }

    // Ranks / Tendons layers: paint ranked muscles with Vivid or Citron Mono tier colors
    const map: Partial<Record<MuscleSlug, MuscleHighlight>> = {};
    for (const [slug, areaId] of Object.entries(MUSCLE_TO_BODY_AREA) as Array<
      [MuscleSlug, BodyAreaId | null]
    >) {
      if (!areaId) continue;
      const summary = areaRanks[areaId];
      if (summary && summary.rank.score1000 > 0) {
        const swatch = getMuscleTierPalette(summary.rank.tier, paletteMode);
        map[slug] = {
          muscle: slug,
          fill: { kind: 'color', color: swatch.fg },
          opacity: 0.95,
        };
      }
    }
    return map;
  }, [layer, areaRanks, recovery, paletteMode, muscleSideCache]);

  const activeNodes = MUSCLEMAP_TENDON_ANCHORS[sex][side];
  const muscleOpacityScale = layer === 'tendons' ? 0.36 : 1;

  const selectedAreaMeta = selectedArea ? BODY_AREAS.find((b) => b.id === selectedArea) : null;
  const selectedAreaSummary = selectedArea ? areaRanks[selectedArea] : null;
  const selectedAreaRec = selectedArea ? recovery.areas[selectedArea] : null;
  const selectedTendonState = selectedTendon ? tendonStates[selectedTendon] : null;
  const selectedTendonMeta = selectedTendon ? TENDON_MAP[selectedTendon] : null;

  const tendonAvgScore = useMemo(() => {
    const vals = Object.values(tendonStates).map((t) => t.score);
    return vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 300;
  }, [tendonStates]);

  const selectedMuscleLabel = useMemo(() => {
    if (!selectedMuscle || layer === 'tendons') return null;
    const base = MUSCLE_DISPLAY_NAMES[selectedMuscle];
    if (selectedMuscleSide === 'left') return `${base} · Left`;
    if (selectedMuscleSide === 'right') return `${base} · Right`;
    return base;
  }, [selectedMuscle, selectedMuscleSide, layer]);

  const selectedMusclesArray = useMemo<MuscleSlug[]>(() => {
    if (!selectedMuscle || layer === 'tendons') return [];
    return [selectedMuscle];
  }, [selectedMuscle, layer]);

  const daysText =
    recovery.daysSinceLastWorkout === null ? '—' : String(recovery.daysSinceLastWorkout);

  const svgWidth = sex === 'female' ? 214 : 238;
  const svgHeight = sex === 'female' ? 477 : 419;

  return (
    <View className="gap-3">
      {/* Row 1: Front/Back · Male/Female · Sub · Palette · Share */}
      <View className="flex-row flex-wrap items-center justify-between gap-1.5">
        <View className="flex-row gap-1.5">
          <Chip size="sm" variant={side === 'front' ? 'primary' : 'secondary'} onPress={() => setSide('front')}>
            <Chip.Label>Front</Chip.Label>
          </Chip>
          <Chip size="sm" variant={side === 'back' ? 'primary' : 'secondary'} onPress={() => setSide('back')}>
            <Chip.Label>Back</Chip.Label>
          </Chip>
        </View>
        <View className="flex-row items-center gap-1.5">
          <Chip size="sm" variant={sex === 'male' ? 'primary' : 'secondary'} onPress={() => setSex('male')}>
            <Chip.Label>Male</Chip.Label>
          </Chip>
          <Chip size="sm" variant={sex === 'female' ? 'primary' : 'secondary'} onPress={() => setSex('female')}>
            <Chip.Label>Female</Chip.Label>
          </Chip>
          <Pressable
            accessibilityLabel="Toggle anatomical sub-groups"
            onPress={toggleSubGroups}
            style={{
              height: 29,
              paddingHorizontal: 8,
              borderRadius: 9999,
              backgroundColor: showSubGroups ? C.citron : C.raised,
              borderWidth: 0.75,
              borderColor: showSubGroups ? C.citron : C.hairline,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3.5,
            }}>
            <Layers size={11.5} color={showSubGroups ? C.onCitron : C.secondary} />
            <Text style={{ fontSize: 10.5, fontWeight: '800', color: showSubGroups ? C.onCitron : C.secondary }}>
              Sub
            </Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Toggle Vivid or Citron Mono rank palette"
            onPress={togglePalette}
            style={{
              width: 29,
              height: 29,
              borderRadius: 9999,
              backgroundColor: paletteMode === 'vivid' ? '#241831' : C.raised,
              borderWidth: 0.75,
              borderColor: paletteMode === 'vivid' ? '#C084FC' : C.hairline,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Palette size={13} color={paletteMode === 'vivid' ? '#D094FF' : C.citron} />
          </Pressable>
          <Pressable
            accessibilityLabel="Share bodygraph poster"
            onPress={() => {
              setShareTemplate('bodygraph');
              setShareOpen(true);
            }}
            style={{
              width: 29,
              height: 29,
              borderRadius: 9999,
              backgroundColor: C.raised,
              borderWidth: 0.75,
              borderColor: C.hairline,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Share2 size={13} color={C.citron} />
          </Pressable>
        </View>
      </View>

      {/* Row 2: Layer Toggle (Ranks | Freshness | Tendons) */}
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: C.raised,
          borderRadius: 12,
          padding: 3,
          gap: 3,
        }}>
        {(
          [
            { id: 'muscles', label: 'Ranks' },
            { id: 'freshness', label: 'Freshness' },
            { id: 'tendons', label: 'Tendons' },
          ] as const
        ).map((item) => {
          const active = layer === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setLayer(item.id)}
              style={{
                flex: 1,
                paddingVertical: 6.5,
                borderRadius: 9,
                alignItems: 'center',
                backgroundColor: active ? C.citron : 'transparent',
              }}>
              <Text
                style={{
                  color: active ? C.onCitron : C.secondary,
                  fontSize: 11.5,
                  fontWeight: active ? '800' : '600',
                }}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Focused Selection Readout with Metallic Rank Crest */}
      {selectedAreaMeta && selectedAreaSummary && (
        <View
          style={{
            backgroundColor: '#222227',
            borderRadius: 15,
            borderWidth: 0.75,
            borderColor: 'rgba(255,255,255,0.08)',
            paddingHorizontal: 12,
            paddingVertical: 10,
            gap: 6,
          }}>
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row flex-wrap items-center gap-2">
              {selectedAreaSummary.rank.score1000 > 0 && layer !== 'freshness' && (
                <RankEmblem kind="muscle" tier={selectedAreaSummary.rank.tier} size={26} />
              )}
              <View>
                <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800', textTransform: 'uppercase' }}>
                  {selectedAreaMeta.label}
                </Text>
                {selectedMuscleLabel && selectedMuscleLabel.toLowerCase() !== selectedAreaMeta.label.toLowerCase() && (
                  <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700' }}>
                    {selectedMuscleLabel}
                  </Text>
                )}
              </View>
            </View>
            {layer === 'freshness' && selectedAreaRec ? (
              <View
                style={{
                  backgroundColor:
                    selectedAreaRec.status === 'fatigued'
                      ? '#FF6B4A'
                      : selectedAreaRec.status === 'recovering'
                        ? '#F7D154'
                        : '#2A2A32',
                  borderRadius: 9999,
                  paddingHorizontal: 9,
                  paddingVertical: 3,
                }}>
                <Text
                  style={{
                    color: selectedAreaRec.status === 'fresh' || selectedAreaRec.status === 'untrained' ? C.ink : '#0C0C0D',
                    fontSize: 10,
                    fontWeight: '800',
                    textTransform: 'uppercase',
                  }}>
                  {selectedAreaRec.status === 'untrained'
                    ? 'Fresh'
                    : `${selectedAreaRec.status} · ${selectedAreaRec.recoveryPct}%`}
                </Text>
              </View>
            ) : selectedAreaSummary.rank.score1000 > 0 ? (
              <MuscleRankBadge
                tier={selectedAreaSummary.rank.tier}
                subTier={selectedAreaSummary.rank.subTier}
                paletteMode={paletteMode}
                showEmblem={false}
                compact
              />
            ) : (
              <Text className="text-xs text-muted">Unranked yet</Text>
            )}
          </View>

          {layer === 'freshness' && selectedAreaRec && (
            <Text style={{ color: C.secondary, fontSize: 11 }}>
              {selectedAreaRec.lastHitDate
                ? `Last hit ${selectedAreaRec.lastHitDate.slice(5)} (${selectedAreaRec.daysSinceLastHit}d ago) · ${selectedAreaRec.lastSessionEffectiveSets} eff. sets · ${selectedAreaRec.recoveryTargetHours}h window`
                : 'No recent working sets logged — 100% fresh & ready.'}
            </Text>
          )}

          {selectedArea === 'biceps' && layer !== 'freshness' && (
            <View style={{ gap: 5, borderTopWidth: 0.5, borderTopColor: '#303034', paddingTop: 6 }}>
              <Text style={{ color: '#E3FF1F', fontSize: 10, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase' }}>
                Biceps spans two tendon anchors:
              </Text>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-[11px] text-muted">• Proximal (LHBT)</Text>
                <TendonMaterialBadge
                  tier={scoreToTendonRank(tendonStates.shoulder_complex.score).tier}
                  confidence={tendonStates.shoulder_complex.confidence}
                  paletteMode={paletteMode}
                />
              </View>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-[11px] text-muted">• Distal (Anterior Elbow)</Text>
                <TendonMaterialBadge
                  tier={scoreToTendonRank(tendonStates.elbow_anterior_flexor.score).tier}
                  confidence={tendonStates.elbow_anterior_flexor.confidence}
                  paletteMode={paletteMode}
                />
              </View>
            </View>
          )}
        </View>
      )}

      {selectedTendonMeta && selectedTendonState && (
        <View
          style={{
            backgroundColor: '#222227',
            borderRadius: 15,
            borderWidth: 1,
            borderColor: getTendonTierPalette(scoreToTendonRank(selectedTendonState.score).tier, paletteMode).border,
            padding: 12,
            gap: 8,
          }}>
          <View className="flex-row items-center justify-between gap-2">
            <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800', flex: 1 }}>
              {selectedTendonMeta.displayName}
            </Text>
            <TendonMaterialBadge
              tier={scoreToTendonRank(selectedTendonState.score).tier}
              confidence={selectedTendonState.confidence}
              paletteMode={paletteMode}
            />
          </View>
          <Text style={{ color: '#E3FF1F', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
            Score {selectedTendonState.score}/1000 · ACWR {selectedTendonState.acwr.toFixed(2)}×
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {onViewTendonTrend && (
              <Pressable
                onPress={() => onViewTendonTrend(selectedTendonMeta.id)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: C.surface,
                  borderRadius: 9999,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                }}>
                <Activity size={12} color={C.citron} />
                <Text style={{ color: C.ink, fontSize: 11, fontWeight: '700' }}>Trend Chart →</Text>
              </Pressable>
            )}
            {onLaunchArmor && (
              <Pressable
                onPress={() => onLaunchArmor(selectedTendonMeta.id)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: C.citron,
                  borderRadius: 9999,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                }}>
                <Shield size={12} color={C.onCitron} />
                <Text style={{ color: C.onCitron, fontSize: 11, fontWeight: '800' }}>5-Min Armor →</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Asymmetry / Rank Award Callout Pill */}
      {(topSideAsymmetry || latestPromotion) && (
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          {topSideAsymmetry && (
            <View
              style={{
                backgroundColor: '#2D1712',
                borderRadius: 9999,
                borderWidth: 0.75,
                borderColor: '#D14828',
                paddingHorizontal: 10,
                paddingVertical: 4,
              }}>
              <Text style={{ color: '#FF7B57', fontSize: 10.5, fontWeight: '800' }}>
                {MUSCLE_DISPLAY_NAMES[topSideAsymmetry.muscleSlug]}: +{topSideAsymmetry.deltaPct}% {topSideAsymmetry.dominant.toUpperCase()}
              </Text>
            </View>
          )}
          {latestPromotion && (
            <Pressable
              onPress={() => {
                setShareTemplate('rank_card');
                setShareOpen(true);
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                backgroundColor: '#252B0F',
                borderRadius: 9999,
                borderWidth: 0.75,
                borderColor: C.citron,
                paddingHorizontal: 10,
                paddingVertical: 4,
              }}>
              <Award size={12} color={C.citron} />
              <Text style={{ color: C.citron, fontSize: 10.5, fontWeight: '800' }}>
                Share {latestPromotion.newTier.toUpperCase()} Award →
              </Text>
            </Pressable>
          )}
        </View>
      )}

      {/* Interactive MuscleMap SVG Figure w/ Corner Counters */}
      <View
        style={{
          alignItems: 'center',
          borderRadius: 20,
          backgroundColor: '#111114',
          borderWidth: 0.75,
          borderColor: 'rgba(255,255,255,0.08)',
          paddingVertical: 14,
          paddingHorizontal: 12,
          position: 'relative',
        }}>
        <View
          style={{
            position: 'absolute',
            top: 12,
            left: 14,
            right: 14,
            flexDirection: 'row',
            justifyContent: 'space-between',
            pointerEvents: 'none',
            zIndex: 2,
          }}>
          <View>
            <Text style={{ color: C.ink, fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'], lineHeight: 24 }}>
              {daysText}
            </Text>
            <Text style={{ color: C.tertiary, fontSize: 8.5, fontWeight: '700', letterSpacing: 0.7 }}>
              DAYS SINCE{'\n'}WORKOUT
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: C.citron, fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'], lineHeight: 24 }}>
              {effectiveRecovery.freshCount}
            </Text>
            <Text style={{ color: C.tertiary, fontSize: 8.5, fontWeight: '700', letterSpacing: 0.7, textAlign: 'right' }}>
              {freshnessOffsetHours === 0 ? 'FRESH\nGROUPS' : `FRESH IN\n+${freshnessOffsetHours}H`}
            </Text>
          </View>
        </View>

        <MuscleMapView
          gender={sex}
          side={side}
          width={svgWidth}
          height={svgHeight}
          style={BODY_VIEW_STYLES.citronCadre}
          highlights={highlights}
          splitSideColors={splitSideColors}
          selectedMuscles={selectedMusclesArray}
          showSubGroups={showSubGroups}
          muscleOpacity={muscleOpacityScale}
          zoomable
          tooltipText={showSubGroups && selectedMuscleLabel ? selectedMuscleLabel : null}
          onPressMuscle={handleMusclePress}
          overlayChildren={
            <>
              {activeNodes.map((node, i) => {
                const tid = node.id as TendonId;
                const st = tendonStates[tid];
                const tr = scoreToTendonRank(st.score);
                const swatch = getTendonTierPalette(tr.tier, paletteMode);
                const ringColor =
                  st.confidence === 'verified'
                    ? '#E3FF1F'
                    : st.confidence === 'calibrated'
                      ? '#FFFFFF'
                      : st.confidence === 'flagged'
                        ? '#FF6B4A'
                        : '#6C6C73';
                const isSelected = selectedTendon === tid;
                const dash = st.confidence === 'estimated' ? '10,7' : undefined;
                const visible = layer === 'tendons' || isSelected;

                return (
                  <G key={`${tid}_${i}`} onPress={() => handleTendonTap(tid)}>
                    <Circle cx={node.x} cy={node.y} r={58} fill="transparent" />
                    {visible && (
                      <>
                        <Circle
                          cx={node.x}
                          cy={node.y}
                          r={isSelected ? 34 : 28}
                          fill={swatch.bg}
                          stroke={ringColor}
                          strokeWidth={isSelected ? 7.5 : 5.5}
                          strokeDasharray={dash}
                        />
                        <Circle cx={node.x} cy={node.y} r={10.5} fill={swatch.fg} />
                      </>
                    )}
                  </G>
                );
              })}
            </>
          }
        />

        {layer === 'muscles' && (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              columnGap: 10,
              rowGap: 6,
              paddingTop: 10,
              paddingHorizontal: 6,
              width: '100%',
            }}>
            {ALL_MUSCLE_TIERS.map((tier) => {
              const sw = getMuscleTierPalette(tier, paletteMode);
              return (
                <View key={tier} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: sw.fg }} />
                  <Text style={{ color: C.secondary, fontSize: 9.5, fontWeight: '700' }}>{sw.label}</Text>
                </View>
              );
            })}
          </View>
        )}

        {layer === 'freshness' && (
          <View style={{ alignItems: 'center', gap: 9, marginTop: 10, width: '100%' }}>
            {/* Interactive Rest-Day Recovery Forecast Scrubber */}
            <View
              style={{
                flexDirection: 'row',
                backgroundColor: C.raised,
                borderRadius: 9999,
                padding: 3,
                gap: 2,
                width: '100%',
                maxWidth: 250,
              }}>
              {([0, 24, 48, 72] as const).map((h) => {
                const active = freshnessOffsetHours === h;
                return (
                  <Pressable
                    key={h}
                    onPress={() => setFreshnessOffsetHours(h)}
                    style={{
                      flex: 1,
                      paddingVertical: 5,
                      borderRadius: 9999,
                      alignItems: 'center',
                      backgroundColor: active ? C.citron : 'transparent',
                    }}>
                    <Text style={{ color: active ? C.onCitron : C.secondary, fontSize: 10.5, fontWeight: '800' }}>
                      {h === 0 ? 'Now' : `+${h}h`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <HeatmapLegend
              colorScale={paletteMode === 'vivid' ? HEATMAP_SCALES.thermalSmooth : HEATMAP_SCALES.citron}
              labelMin="Fresh"
              labelMax="Fatigued"
              width={210}
              barThickness={8}
            />
            <View style={{ flexDirection: 'row', gap: 14 }}>
              {[
                { color: paletteMode === 'vivid' ? '#FF453A' : '#E3FF1F', label: `Fatigued (${effectiveRecovery.fatiguedCount})` },
                { color: paletteMode === 'vivid' ? '#FFD60A' : '#96AB24', label: `Recovering (${effectiveRecovery.recoveringCount})` },
                { color: '#585863', label: `Fresh (${effectiveRecovery.freshCount})` },
              ].map((lg) => (
                <View key={lg.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: lg.color }} />
                  <Text style={{ color: C.secondary, fontSize: 10.5, fontWeight: '700' }}>{lg.label}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        <Text className="mt-2 px-4 text-center text-[10.5px] leading-4 text-muted">
          Tap any muscle (L/R aware) · Palette switches Vivid/Mono · Sub toggles deep regions
        </Text>
      </View>

      <BodygraphShareModal
        visible={shareOpen}
        sex={sex}
        mode={layer === 'freshness' ? 'freshness' : 'ranks'}
        areaRanks={areaRanks}
        recovery={recovery}
        tendonAvgScore={tendonAvgScore}
        showSubGroups={showSubGroups}
        paletteMode={paletteMode}
        asymmetry={topSideAsymmetry}
        latestPromotion={latestPromotion}
        displayName={displayName}
        initialTemplate={shareTemplate}
        topLabel={
          selectedAreaMeta && selectedAreaSummary && selectedAreaSummary.rank.score1000 > 0
            ? `${selectedAreaMeta.label}: ${selectedAreaSummary.rank.tier.toUpperCase()}`
            : undefined
        }
        onClose={() => setShareOpen(false)}
      />
    </View>
  );
}
