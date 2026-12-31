import { Chip } from 'heroui-native';
import { Activity, Share2, Shield } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import {
  ANATOMY_FIGURES,
  ANATOMY_TENDON_NODES,
  type AnatomySex,
  type AnatomySide,
} from '@/components/bodygraph/anatomyPaths';
import { BodygraphShareModal } from '@/components/bodygraph/BodygraphShareModal';
import {
  MUSCLE_TIER_COLORS,
  MuscleRankBadge,
  TENDON_TIER_COLORS,
  TendonMaterialBadge,
} from '@/components/bodygraph/RankBadges';
import { BODY_AREAS, TENDON_MAP } from '@/data/catalog';
import { scoreToTendonRank } from '@/engines/ranking';
import type { BodyRecoverySummary } from '@/engines/recovery';
import type { AreaRankSummary } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';
import type { BodyAreaId, TendonId, TendonState } from '@/types/domain';

const C = CITRON_CADRE.colors;

interface Props {
  areaRanks: Record<BodyAreaId, AreaRankSummary>;
  tendonStates: Record<TendonId, TendonState>;
  recovery: BodyRecoverySummary;
  defaultSex?: AnatomySex;
  isDark?: boolean;
  onSelectTendon?: (tendonId: TendonId) => void;
  onViewTendonTrend?: (tendonId: TendonId) => void;
  onLaunchArmor?: (tendonId: TendonId) => void;
  onSelectArea?: (areaId: BodyAreaId) => void;
}

type BodyLayer = 'muscles' | 'freshness' | 'tendons';

function getMuscleFill(
  areaId: BodyAreaId,
  tone: 'primary' | 'secondary' | undefined,
  layer: BodyLayer,
  isSelected: boolean,
  areaRanks: Record<BodyAreaId, AreaRankSummary>,
  recovery: BodyRecoverySummary
): string {
  if (layer === 'freshness') {
    const st = recovery.areas[areaId]?.status;
    if (st === 'fatigued') return '#E3FF1F';
    if (st === 'recovering') return '#96AB24';
    if (isSelected) return '#D4D4DB';
    return tone === 'secondary' ? '#36363E' : '#585863';
  }
  const summary = areaRanks[areaId];
  if (summary && summary.rank.score1000 > 0) {
    return MUSCLE_TIER_COLORS[summary.rank.tier].fg;
  }
  if (isSelected) {
    return tone === 'secondary' ? '#95A625' : '#E3FF1F';
  }
  return tone === 'secondary' ? '#36363E' : '#585863';
}

export function BodygraphSVG({
  areaRanks,
  tendonStates,
  recovery,
  defaultSex = 'male',
  onSelectTendon,
  onViewTendonTrend,
  onLaunchArmor,
  onSelectArea,
}: Props) {
  const [sex, setSex] = useState<AnatomySex>(defaultSex);
  const [side, setSide] = useState<AnatomySide>('front');
  const [layer, setLayer] = useState<BodyLayer>('muscles');
  const [selectedArea, setSelectedArea] = useState<BodyAreaId | null>('chest');
  const [selectedTendon, setSelectedTendon] = useState<TendonId | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const handleAreaTap = (id: BodyAreaId) => {
    setSelectedArea(id);
    setSelectedTendon(null);
    onSelectArea?.(id);
  };

  const handleTendonTap = (id: TendonId) => {
    setSelectedTendon(id);
    setSelectedArea(null);
    onSelectTendon?.(id);
  };

  const figure = ANATOMY_FIGURES[sex][side];
  const activeNodes = ANATOMY_TENDON_NODES[sex][side];
  const muscleOpacityScale = layer === 'tendons' ? 0.36 : 1;

  const selectedAreaMeta = selectedArea ? BODY_AREAS.find((b) => b.id === selectedArea) : null;
  const selectedAreaSummary = selectedArea ? areaRanks[selectedArea] : null;
  const selectedAreaRec = selectedArea ? recovery.areas[selectedArea] : null;
  const selectedTendonState = selectedTendon ? tendonStates[selectedTendon] : null;
  const selectedTendonMeta = selectedTendon ? TENDON_MAP[selectedTendon] : null;

  const daysText =
    recovery.daysSinceLastWorkout === null ? '—' : String(recovery.daysSinceLastWorkout);

  return (
    <View className="gap-3">
      {/* Row 1: Front/Back · Male/Female · Share Poster */}
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View className="flex-row gap-1.5">
          <Chip size="sm" variant={side === 'front' ? 'primary' : 'secondary'} onPress={() => setSide('front')}>
            <Chip.Label>Front</Chip.Label>
          </Chip>
          <Chip size="sm" variant={side === 'back' ? 'primary' : 'secondary'} onPress={() => setSide('back')}>
            <Chip.Label>Back</Chip.Label>
          </Chip>
        </View>
        <View className="flex-row gap-1.5">
          <Chip size="sm" variant={sex === 'male' ? 'primary' : 'secondary'} onPress={() => setSex('male')}>
            <Chip.Label>Male</Chip.Label>
          </Chip>
          <Chip size="sm" variant={sex === 'female' ? 'primary' : 'secondary'} onPress={() => setSex('female')}>
            <Chip.Label>Female</Chip.Label>
          </Chip>
          <Pressable
            accessibilityLabel="Share bodygraph poster"
            onPress={() => setShareOpen(true)}
            style={{
              width: 30,
              height: 30,
              borderRadius: 9999,
              backgroundColor: C.raised,
              borderWidth: 0.75,
              borderColor: C.hairline,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Share2 size={14} color={C.citron} />
          </Pressable>
        </View>
      </View>

      {/* Row 2: Layer Toggle (Muscles | Freshness | Tendons) */}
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

      {/* Focused Selection Readout placed ABOVE lower fold so MinimizedWorkoutBar never obscures it */}
      {selectedAreaMeta && selectedAreaSummary && (
        <View style={{ backgroundColor: '#262629', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, gap: 6 }}>
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800', textTransform: 'uppercase' }}>
                {selectedAreaMeta.label}
              </Text>
              {layer === 'freshness' && selectedAreaRec && (
                <View
                  style={{
                    backgroundColor:
                      selectedAreaRec.status === 'fatigued'
                        ? C.citron
                        : selectedAreaRec.status === 'recovering'
                          ? 'rgba(150,171,36,0.28)'
                          : C.surface,
                    borderRadius: 9999,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                  }}>
                  <Text
                    style={{
                      color: selectedAreaRec.status === 'fatigued' ? C.onCitron : C.ink,
                      fontSize: 10,
                      fontWeight: '800',
                      textTransform: 'uppercase',
                    }}>
                    {selectedAreaRec.status === 'untrained'
                      ? 'Fresh'
                      : `${selectedAreaRec.status} · ${selectedAreaRec.recoveryPct}%`}
                  </Text>
                </View>
              )}
            </View>
            {layer !== 'freshness' &&
              (selectedAreaSummary.rank.score1000 > 0 ? (
                <MuscleRankBadge
                  tier={selectedAreaSummary.rank.tier}
                  subTier={selectedAreaSummary.rank.subTier}
                  compact
                />
              ) : (
                <Text className="text-xs text-muted">Unranked yet</Text>
              ))}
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
                />
              </View>
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text className="text-[11px] text-muted">• Distal (Anterior Elbow)</Text>
                <TendonMaterialBadge
                  tier={scoreToTendonRank(tendonStates.elbow_anterior_flexor.score).tier}
                  confidence={tendonStates.elbow_anterior_flexor.confidence}
                />
              </View>
            </View>
          )}
        </View>
      )}

      {selectedTendonMeta && selectedTendonState && (
        <View
          style={{
            backgroundColor: '#262629',
            borderRadius: 14,
            borderWidth: 1,
            borderColor: 'rgba(227,255,31,0.5)',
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

      {/* Interactive Anatomical SVG Figure w/ Freshness Corner Counters */}
      <View
        style={{
          alignItems: 'center',
          borderRadius: 18,
          backgroundColor: '#121214',
          borderWidth: 0.5,
          borderColor: '#303034',
          paddingVertical: 14,
          paddingHorizontal: 12,
          position: 'relative',
        }}>
        {/* Top-corner counters echoing the attached reference */}
        <View
          style={{
            position: 'absolute',
            top: 12,
            left: 14,
            right: 14,
            flexDirection: 'row',
            justifyContent: 'space-between',
            pointerEvents: 'none',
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
              {recovery.freshCount}
            </Text>
            <Text style={{ color: C.tertiary, fontSize: 8.5, fontWeight: '700', letterSpacing: 0.7, textAlign: 'right' }}>
              FRESH{'\n'}GROUPS
            </Text>
          </View>
        </View>

        <Svg width={218} height={470} viewBox={figure.viewBox}>
          {/* Soft Outer Glow Silhouette */}
          <Path d={figure.silhouette} fill="none" stroke="#E3E3EA" strokeWidth={11} strokeOpacity={0.05} strokeLinejoin="round" />
          <Path d={figure.silhouette} fill="none" stroke="#E3E3EA" strokeWidth={5} strokeOpacity={0.12} strokeLinejoin="round" />
          <Path d={figure.silhouette} fill="none" stroke="#C9C9D1" strokeWidth={1.6} strokeOpacity={0.48} strokeLinejoin="round" />

          {/* Dark Silhouette Body Backing */}
          <Path d={figure.silhouette} fill="#17171B" stroke="#0C0C0E" strokeWidth={1.4} strokeLinejoin="round" />

          {/* Anatomically Sculpted Interactive Muscle Bellies */}
          <G opacity={muscleOpacityScale}>
            {figure.muscles.map((m) => {
              const isSelected = selectedArea === m.areaId && layer !== 'tendons';
              const fill = getMuscleFill(m.areaId, m.tone, layer, isSelected, areaRanks, recovery);
              return (
                <Path
                  key={m.part}
                  d={m.d}
                  fill={fill}
                  fillOpacity={0.96}
                  stroke={isSelected ? '#E3FF1F' : '#121216'}
                  strokeWidth={isSelected ? 1.9 : 1.7}
                  strokeLinejoin="round"
                  onPress={() => handleAreaTap(m.areaId)}
                />
              );
            })}
          </G>

          {/* Faceless Head & Hair Silhouette */}
          <Path d={figure.head} fill="#18181D" stroke="#2F2F36" strokeWidth={1.1} />
          {figure.details.map((det, idx) =>
            det.kind === 'hair' ? (
              <Path key={`d_${idx}`} d={det.d} fill="#25252C" stroke="#101014" strokeWidth={0.9} />
            ) : (
              <Path key={`d_${idx}`} d={det.d} fill="none" stroke="#32323B" strokeWidth={1.2} strokeLinecap="round" />
            )
          )}

          {/* Tendon Anchor Nodes */}
          {activeNodes.map((node, i) => {
            const tid = node.id as TendonId;
            const st = tendonStates[tid];
            const tr = scoreToTendonRank(st.score);
            const nodeColor = TENDON_TIER_COLORS[tr.tier].fg;
            const ringColor =
              st.confidence === 'verified'
                ? '#E3FF1F'
                : st.confidence === 'calibrated'
                  ? '#FFFFFF'
                  : st.confidence === 'flagged'
                    ? '#E9E9EC'
                    : '#6C6C73';
            const isSelected = selectedTendon === tid;
            const dash = st.confidence === 'estimated' ? '4,3' : undefined;
            const visible = layer === 'tendons' || isSelected;

            return (
              <G key={`${tid}_${i}`} onPress={() => handleTendonTap(tid)}>
                <Circle cx={node.x} cy={node.y} r={24} fill="transparent" />
                {visible && (
                  <>
                    <Circle
                      cx={node.x}
                      cy={node.y}
                      r={isSelected ? 14 : 11.5}
                      fill={TENDON_TIER_COLORS[tr.tier].bg}
                      stroke={ringColor}
                      strokeWidth={isSelected ? 3 : 2.1}
                      strokeDasharray={dash}
                    />
                    <Circle cx={node.x} cy={node.y} r={4.2} fill={nodeColor} />
                  </>
                )}
              </G>
            );
          })}
        </Svg>

        {layer === 'freshness' && (
          <View style={{ flexDirection: 'row', gap: 14, marginTop: 6 }}>
            {[
              { color: '#E3FF1F', label: `Fatigued (${recovery.fatiguedCount})` },
              { color: '#96AB24', label: `Recovering (${recovery.recoveringCount})` },
              { color: '#585863', label: `Fresh (${recovery.freshCount})` },
            ].map((lg) => (
              <View key={lg.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: lg.color }} />
                <Text style={{ color: C.secondary, fontSize: 10.5, fontWeight: '700' }}>{lg.label}</Text>
              </View>
            ))}
          </View>
        )}

        <Text className="mt-2 px-4 text-center text-[10.5px] leading-4 text-muted">
          Tap any muscle to inspect {layer === 'freshness' ? 'recovery window' : 'ranks'} · switch to Tendons for anchor rings
        </Text>
      </View>

      <BodygraphShareModal
        visible={shareOpen}
        sex={sex}
        mode={layer === 'freshness' ? 'freshness' : 'ranks'}
        areaRanks={areaRanks}
        recovery={recovery}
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
