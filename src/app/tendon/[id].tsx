import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Activity, ChevronLeft, Share2, Shield, ShieldCheck } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { RankEmblem } from '@/components/bodygraph/rankAssets';
import { AcwrDot, getTendonTierPalette, TendonMaterialBadge } from '@/components/bodygraph/RankBadges';
import { TendonSchematicSvg } from '@/components/bodygraph/TendonSchematicSvg';
import { MetricAreaChart } from '@/components/charts/BodyMetricCharts';
import { TENDON_ARMOR_RECIPES, TENDON_MAP } from '@/data/catalog';
import { scoreToTendonRank } from '@/engines/ranking';
import {
  computeTendonHistorySeries,
  evaluateTendonWarning,
  getStarterTendonPrior,
} from '@/engines/tendon';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';
import type { TendonId } from '@/types/domain';
import { sharePosterCapture } from '@/utils/sharePoster';

const C = CITRON_CADRE.colors;

type TendonChartMode = 'score' | 'acwr' | 'pain';
type TimeframeId = '1M' | '3M' | '6M' | 'ALL';

const TIMEFRAMES: Array<{ id: TimeframeId; label: string; days: number | null }> = [
  { id: '1M', label: '1M', days: 30 },
  { id: '3M', label: '3M', days: 90 },
  { id: '6M', label: '6M', days: 180 },
  { id: 'ALL', label: 'All', days: null },
];

export default function TendonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { data, exerciseMap, launchTendonArmor } = useSinew();
  useSyncUniwindTheme(data.profile.themeMode);

  const tendonId = (id && id in TENDON_MAP ? id : 'shoulder_complex') as TendonId;
  const anchor = TENDON_MAP[tendonId];
  const state = data.tendonStates[tendonId];
  const rank = scoreToTendonRank(state.score);
  const warn = evaluateTendonWarning(state);
  const recipe = TENDON_ARMOR_RECIPES[tendonId];
  const paletteMode = data.bodyDisplayPrefs.rankPaletteMode;
  const tierSwatch = getTendonTierPalette(rank.tier, paletteMode);

  const [chartMode, setChartMode] = useState<TendonChartMode>('acwr');
  const [timeframe, setTimeframe] = useState<TimeframeId>('3M');
  const [shareOpen, setShareOpen] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const shareRef = useRef<React.ComponentRef<typeof View> | null>(null);

  const tfMeta = TIMEFRAMES.find((t) => t.id === timeframe) ?? TIMEFRAMES[1];
  const cutoffMs = tfMeta.days === null ? 0 : Date.now() - tfMeta.days * 86_400_000;

  const history = useMemo(() => {
    const starter = getStarterTendonPrior(
      data.profile.trainingAge,
      data.profile.ageYears,
      data.crankyTendons.includes(tendonId)
    ).score;
    return computeTendonHistorySeries(
      data.sessions,
      data.morningChecks,
      exerciseMap,
      tendonId,
      starter,
      data.profile.ageYears,
      cutoffMs
    );
  }, [data.sessions, data.morningChecks, data.profile.trainingAge, data.profile.ageYears, data.crankyTendons, exerciseMap, tendonId, cutoffMs]);

  const points = useMemo(() => {
    if (chartMode === 'score') {
      return history.map((h) => ({ label: h.label, value: h.score, timestamp: h.timestamp }));
    }
    if (chartMode === 'acwr') {
      return history.map((h) => ({ label: h.label, value: h.acwr, timestamp: h.timestamp }));
    }
    return history
      .filter((h) => h.painScore !== null)
      .map((h) => ({ label: h.label, value: h.painScore as number, timestamp: h.timestamp }));
  }, [history, chartMode]);

  const handleStartArmor = () => {
    launchTendonArmor(tendonId);
    router.push('/workout/active');
  };

  const handleShareTendon = async () => {
    const res = await sharePosterCapture({
      viewRef: shareRef.current,
      fileName: `sinew-tendon-${tendonId}`,
      summaryText: `Sinew Chassis: ${anchor.displayName} — ${tierSwatch.label.toUpperCase()} (${state.score}/1000, ACWR ${state.acwr.toFixed(2)}×, ${state.cleanWeeksStreak} clean wks)`,
    });
    setShareMsg(res.message);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.canvas }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 68, gap: 16 }}>
        {/* Header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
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
              TENDON &amp; JOINT TELEMETRY
            </Text>
            <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800' }} numberOfLines={1}>
              {anchor.displayName}
            </Text>
          </View>
          <Pressable
            accessibilityLabel="Share tendon durability card"
            onPress={() => {
              setShareMsg(null);
              setShareOpen(true);
            }}
            style={{
              width: 34,
              height: 34,
              borderRadius: 9999,
              backgroundColor: C.surface,
              borderWidth: 0.75,
              borderColor: C.hairline,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            <Share2 size={14} color={C.citron} />
          </Pressable>
          <AcwrDot level={warn.level} label={`${state.score}`} />
        </View>

        {/* Hero Status Card */}
        <LinearGradient
          colors={[tierSwatch.bg, C.surface]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            borderRadius: 20,
            padding: 16,
            borderWidth: 1.25,
            borderColor: tierSwatch.border,
            gap: 12,
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <TendonMaterialBadge tier={rank.tier} confidence={state.confidence} paletteMode={paletteMode} />
            <View style={{ backgroundColor: C.raised, borderRadius: 9999, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={{ color: C.secondary, fontSize: 10.5, fontWeight: '700' }}>
                {anchor.benchmarkSourceType === 'clinical_norm' ? 'Clinical Norm' : 'BW Coaching Benchmark'}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                backgroundColor: 'rgba(12,12,13,0.55)',
                borderRadius: 16,
                padding: 4,
                borderWidth: 0.75,
                borderColor: 'rgba(255,255,255,0.08)',
              }}>
              <TendonSchematicSvg
                tendonId={tendonId}
                warningLevel={warn.level}
                confidence={state.confidence}
                size={88}
              />
            </View>
            <Text style={{ flex: 1, minWidth: 0, color: C.text, fontSize: 12.5, lineHeight: 18 }}>
              {anchor.anatomicalNote}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[
              { k: 'DURABILITY', v: `${state.score}/1000` },
              { k: 'ACWR', v: `${state.acwr.toFixed(2)}×` },
              { k: 'CLEAN WKS', v: `${state.cleanWeeksStreak}` },
            ].map((st) => (
              <View key={st.k} style={{ flex: 1, backgroundColor: C.raised, borderRadius: 12, padding: 10, gap: 2 }}>
                <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700', letterSpacing: 1 }}>{st.k}</Text>
                <Text style={{ color: C.ink, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] }}>{st.v}</Text>
              </View>
            ))}
          </View>

          {warn.reasons.length > 0 && (
            <View style={{ backgroundColor: C.citronWash, borderRadius: 12, padding: 10, gap: 2 }}>
              {warn.reasons.map((r) => (
                <Text key={r} style={{ color: C.citron, fontSize: 11.5, fontWeight: '700' }}>
                  • {r}
                </Text>
              ))}
            </View>
          )}
        </LinearGradient>

        {/* Tendon Durability Share Card Modal */}
        <Modal visible={shareOpen} transparent animationType="fade" onRequestClose={() => setShareOpen(false)}>
          <SafeAreaView style={{ flex: 1, backgroundColor: 'rgba(12,12,13,0.96)', justifyContent: 'center', padding: 20 }}>
            <View style={{ alignItems: 'center', gap: 14 }}>
              <View ref={shareRef} collapsable={false} style={{ width: '100%', maxWidth: 328 }}>
                <LinearGradient
                  colors={[tierSwatch.grad[1], '#121216', '#0C0C0D']}
                  style={{
                    borderRadius: 26,
                    borderWidth: 1.5,
                    borderColor: tierSwatch.border,
                    padding: 24,
                    alignItems: 'center',
                    gap: 12,
                  }}>
                  <Text style={{ color: tierSwatch.fg, fontSize: 10.5, fontWeight: '900', letterSpacing: 1.8 }}>
                    TENDON DURABILITY CARD
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                    <RankEmblem kind="tendon" tier={rank.tier} size={96} borderColor={tierSwatch.border} />
                    <TendonSchematicSvg
                      tendonId={tendonId}
                      warningLevel={warn.level}
                      confidence={state.confidence}
                      size={88}
                    />
                  </View>
                  <Text style={{ color: tierSwatch.fg, fontSize: 30, fontWeight: '900', textTransform: 'uppercase' }}>
                    {tierSwatch.label}
                  </Text>
                  <Text style={{ color: C.ink, fontSize: 15, fontWeight: '800', textAlign: 'center' }}>
                    {anchor.displayName}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
                    <View style={{ alignItems: 'center' }}>
                      <Text style={{ color: C.ink, fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{state.score}</Text>
                      <Text style={{ color: C.tertiary, fontSize: 9, fontWeight: '700' }}>SCORE</Text>
                    </View>
                    <View style={{ alignItems: 'center' }}>
                      <Text style={{ color: C.citron, fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{state.acwr.toFixed(2)}×</Text>
                      <Text style={{ color: C.tertiary, fontSize: 9, fontWeight: '700' }}>ACWR</Text>
                    </View>
                    <View style={{ alignItems: 'center' }}>
                      <Text style={{ color: '#5EEAD4', fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{state.cleanWeeksStreak}</Text>
                      <Text style={{ color: C.tertiary, fontSize: 9, fontWeight: '700' }}>CLEAN WK</Text>
                    </View>
                  </View>
                  <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '800', letterSpacing: 3, marginTop: 4 }}>
                    SINEW
                  </Text>
                </LinearGradient>
              </View>
              {shareMsg && <Text style={{ color: C.citron, fontSize: 12, fontWeight: '700' }}>{shareMsg}</Text>}
              <View style={{ flexDirection: 'row', gap: 10, width: '100%', maxWidth: 328 }}>
                <Pressable onPress={() => setShareOpen(false)} style={{ flex: 1, backgroundColor: C.surface, borderRadius: 9999, paddingVertical: 12, alignItems: 'center' }}>
                  <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '800' }}>Close</Text>
                </Pressable>
                <Pressable onPress={handleShareTendon} style={{ flex: 1, backgroundColor: C.citron, borderRadius: 9999, paddingVertical: 12, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
                  <Share2 size={14} color={C.onCitron} />
                  <Text style={{ color: C.onCitron, fontSize: 13.5, fontWeight: '800' }}>Share</Text>
                </Pressable>
              </View>
            </View>
          </SafeAreaView>
        </Modal>

        {/* Timeframe & Chart Mode */}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {TIMEFRAMES.map((tf) => {
            const active = timeframe === tf.id;
            return (
              <Pressable
                key={tf.id}
                onPress={() => setTimeframe(tf.id)}
                style={{
                  flex: 1,
                  paddingVertical: 7,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: active ? C.citron : C.surface,
                  borderWidth: active ? 0 : 0.75,
                  borderColor: C.hairline,
                }}>
                <Text style={{ color: active ? C.onCitron : C.secondary, fontSize: 11.5, fontWeight: '800' }}>
                  {tf.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View
          style={{
            backgroundColor: C.surface,
            borderRadius: 20,
            padding: 16,
            borderWidth: 0.75,
            borderColor: C.hairline,
            gap: 12,
          }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(
              [
                { id: 'acwr', label: 'ACWR Load' },
                { id: 'score', label: 'Durability' },
                { id: 'pain', label: '24h Pain' },
              ] as const
            ).map((m) => {
              const active = chartMode === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setChartMode(m.id)}
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: 10,
                    alignItems: 'center',
                    backgroundColor: active ? C.raised : 'transparent',
                    borderWidth: active ? 1 : 0.5,
                    borderColor: active ? C.citron : C.hairline,
                  }}>
                  <Text style={{ color: active ? C.citron : C.secondary, fontSize: 11.5, fontWeight: '800' }}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <MetricAreaChart
            points={points}
            primaryLabel={
              chartMode === 'acwr' ? 'ACWR' : chartMode === 'score' ? 'Durability' : 'Morning Pain'
            }
            unitLabel={chartMode === 'acwr' ? '×' : chartMode === 'score' ? 'pts' : '/10'}
            referenceLines={
              chartMode === 'acwr'
                ? [
                    { value: 1.3, label: '1.3× Ramp', color: '#A9A9AF' },
                    { value: 1.5, label: '1.5× Spike', color: '#E3FF1F' },
                  ]
                : chartMode === 'pain'
                  ? [{ value: 3, label: 'Amber (3)', color: '#A9A9AF' }]
                  : undefined
            }
            emptyMessage={
              chartMode === 'pain'
                ? `Log a 24h morning stiffness check for ${anchor.displayName} to track pain history.`
                : `Complete a workout loading ${anchor.displayName} to unlock your ${chartMode.toUpperCase()} curve.`
            }
          />
        </View>

        {/* 1-Tap 5-Min Tendon Armor Micro-Routine */}
        <View
          style={{
            backgroundColor: C.surface,
            borderRadius: 20,
            padding: 16,
            borderWidth: 0.75,
            borderColor: C.hairline,
            gap: 10,
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={17} color={C.citron} />
            <Text style={{ color: C.ink, fontSize: 14, fontWeight: '800' }}>{recipe.title}</Text>
          </View>
          <Text style={{ color: C.secondary, fontSize: 12, lineHeight: 17 }}>{recipe.cue}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {recipe.exerciseIds.map((exId) => {
              const ex = exerciseMap.get(exId);
              if (!ex) return null;
              return (
                <View key={exId} style={{ backgroundColor: C.raised, borderRadius: 9999, paddingHorizontal: 10, paddingVertical: 5 }}>
                  <Text style={{ color: C.text, fontSize: 11, fontWeight: '600' }}>{ex.name}</Text>
                </View>
              );
            })}
          </View>
          <Pressable
            onPress={handleStartArmor}
            style={{
              marginTop: 2,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              backgroundColor: C.citron,
              borderRadius: 9999,
              paddingVertical: 12,
            }}>
            <Shield size={15} color={C.onCitron} />
            <Text style={{ color: C.onCitron, fontSize: 13.5, fontWeight: '800' }}>
              Launch {recipe.durationMin}-Min Armor Workout →
            </Text>
          </Pressable>
        </View>

        {/* Recent Morning Pain Checks */}
        <View
          style={{
            backgroundColor: C.surface,
            borderRadius: 20,
            padding: 16,
            borderWidth: 0.75,
            borderColor: C.hairline,
            gap: 6,
          }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Activity size={14} color={C.citron} />
            <Text style={{ color: C.tertiary, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.2 }}>
              24H STIFFNESS CHECKS
            </Text>
          </View>
          {data.morningChecks.filter((m) => m.tendonId === tendonId).length === 0 ? (
            <Text style={{ color: C.secondary, fontSize: 12 }}>No check-ins recorded for this anchor yet.</Text>
          ) : (
            data.morningChecks
              .filter((m) => m.tendonId === tendonId)
              .slice(0, 10)
              .map((chk) => (
                <View
                  key={chk.id}
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottomWidth: 0.5,
                    borderBottomColor: C.hairline,
                    paddingVertical: 8,
                  }}>
                  <Text style={{ color: C.secondary, fontSize: 12 }}>
                    {chk.recordedAt.slice(0, 10)} · {chk.side}
                  </Text>
                  <Text style={{ color: chk.painScore >= 5 ? C.citron : C.ink, fontSize: 13, fontWeight: '800' }}>
                    {chk.painScore}/10 ({chk.zoneResult})
                  </Text>
                </View>
              ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
