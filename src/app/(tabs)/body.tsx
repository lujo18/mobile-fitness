import { useRouter } from 'expo-router';
import { Button, Card, Chip, Input } from 'heroui-native';
import { Award, Ruler, Scale, Shield } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { ActivityRingCluster } from '@/components/bodygraph/ActivityRingCluster';
import { BodygraphSVG } from '@/components/bodygraph/BodygraphSVG';
import { MUSCLE_DISPLAY_NAMES } from '@/components/bodygraph/musclemap';
import { AcwrDot, MuscleRankBadge, TendonMaterialBadge } from '@/components/bodygraph/RankBadges';
import { ChassisGapChart, PainHistoryChart } from '@/components/charts/SinewCharts';
import { BODY_AREAS, TENDON_ANCHORS, TENDON_MAP } from '@/data/catalog';
import { fromGrams } from '@/engines/calc';
import { computeSideAsymmetryList } from '@/engines/muscleMapBridge';
import { scoreToTendonRank } from '@/engines/ranking';
import { computeMuscleRecovery } from '@/engines/recovery';
import { evaluateTendonWarning } from '@/engines/tendon';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import type { BodyAreaId, TendonId } from '@/types/domain';

const CHASSIS_PAIRS: Array<{ label: string; areaId: BodyAreaId; tendonId: TendonId }> = [
  { label: 'Chest', areaId: 'chest', tendonId: 'shoulder_complex' },
  { label: 'Biceps', areaId: 'biceps', tendonId: 'elbow_anterior_flexor' },
  { label: 'Triceps', areaId: 'triceps', tendonId: 'elbow_posterior_extensor' },
  { label: 'Quads', areaId: 'quads', tendonId: 'knee_patellar_quad' },
  { label: 'Hams', areaId: 'hamstrings', tendonId: 'hip_posterior' },
  { label: 'Calves', areaId: 'calves', tendonId: 'ankle_achilles' },
];

export default function BodyScreen() {
  const router = useRouter();
  const {
    data,
    areaRanks,
    muscleSideCache,
    topSideAsymmetry,
    updateBodyDisplayPrefs,
    exerciseMap,
    currentBodyweightG,
    logBodyweight,
    logTendonBenchmark,
    launchTendonArmor,
  } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);

  const unit = data.profile.preferredUnit;
  const bwDisplay = fromGrams(currentBodyweightG, unit, 1);

  const [bwInput, setBwInput] = useState(String(bwDisplay));
  const [testTendonId, setTestTendonId] = useState<TendonId | null>(null);
  const [testVal, setTestVal] = useState('30');
  const [testPain, setTestPain] = useState(0);

  const activeAnchor = testTendonId ? TENDON_ANCHORS.find((t) => t.id === testTendonId) : null;

  const recovery = useMemo(
    () =>
      computeMuscleRecovery(
        data.sessions,
        exerciseMap,
        BODY_AREAS.map((b) => b.id),
        Date.now()
      ),
    [data.sessions, exerciseMap]
  );

  const asymmetryItems = useMemo(
    () => computeSideAsymmetryList(muscleSideCache, 10, 25000),
    [muscleSideCache]
  );

  const strengthAvg = useMemo(() => {
    const vals = Object.values(areaRanks)
      .map((a) => a.rank.score1000)
      .filter((s) => s > 0);
    return vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  }, [areaRanks]);

  const tendonAvg = useMemo(() => {
    const vals = Object.values(data.tendonStates).map((t) => t.score);
    return vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 300;
  }, [data.tendonStates]);

  const paletteMode = data.bodyDisplayPrefs.rankPaletteMode;

  const gapPairs = CHASSIS_PAIRS.map((pair) => {
    const muscleScore = areaRanks[pair.areaId]?.rank.score1000 ?? 0;
    const tendonScore = data.tendonStates[pair.tendonId]?.score ?? 0;
    return {
      label: pair.label,
      muscleScore,
      tendonScore,
      gap: Math.max(0, muscleScore - tendonScore),
    };
  });

  const handleSaveBenchmark = () => {
    if (!testTendonId) return;
    const val = Number(testVal);
    if (!Number.isFinite(val) || val <= 0) return;
    logTendonBenchmark(testTendonId, val, testPain);
    setTestTendonId(null);
  };

  const bottomPad = data.activeSession ? 176 : 112;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: bottomPad, gap: 16 }}>
        <View className="flex-row items-center justify-between gap-2">
          <View>
            <Text className="text-xs font-bold uppercase tracking-widest text-muted">Engine vs. Chassis</Text>
            <Text className="text-3xl font-extrabold tracking-tight text-foreground">BODY</Text>
          </View>
          <View className="flex-row items-center gap-2">
            <Button size="sm" variant="secondary" onPress={() => router.push('/tools/awards')}>
              <Award size={14} color="#E3FF1F" />
              <Button.Label>Awards</Button.Label>
            </Button>
            <Button size="sm" variant="secondary" onPress={() => router.push('/tools/measurements')}>
              <Ruler size={14} color="#E3FF1F" />
              <Button.Label>Measure</Button.Label>
            </Button>
          </View>
        </View>

        {/* Apple Fitness-inspired Concentric Rings Telemetry Hero */}
        <Card className="p-4">
          <ActivityRingCluster
            size={88}
            strokeWidth={7.5}
            showLegend
            rings={[
              {
                id: 'body_engine',
                label: 'Engine Avg',
                valueText: strengthAvg > 0 ? `${strengthAvg}` : '—',
                progress: strengthAvg / 1000,
                colors: paletteMode === 'vivid' ? ['#68A4FF', '#3B82F6'] : ['#FFFFFF', '#A1A1AA'],
                trackColor: 'rgba(104,164,255,0.16)',
              },
              {
                id: 'body_chassis',
                label: 'Chassis Avg',
                valueText: `${tendonAvg}`,
                progress: tendonAvg / 1000,
                colors: ['#E3FF1F', '#84CC16'],
                trackColor: 'rgba(227,255,31,0.15)',
              },
              {
                id: 'body_fresh',
                label: 'Fresh Groups',
                valueText: `${recovery.freshCount}/11`,
                progress: recovery.freshCount / 11,
                colors: paletteMode === 'vivid' ? ['#5EEAD4', '#0F766E'] : ['#C4DC20', '#5B6718'],
                trackColor: 'rgba(94,234,212,0.14)',
              },
            ]}
          />
        </Card>

        {/* Interactive Front/Back Male/Female MuscleMap Bodygraph */}
        <Card className="p-4">
          <BodygraphSVG
            areaRanks={areaRanks}
            tendonStates={data.tendonStates}
            recovery={recovery}
            sessions={data.sessions}
            exerciseMap={exerciseMap}
            muscleSideCache={muscleSideCache}
            topSideAsymmetry={topSideAsymmetry}
            asymmetryItems={asymmetryItems}
            displayPrefs={data.bodyDisplayPrefs}
            onUpdateDisplayPrefs={updateBodyDisplayPrefs}
            latestPromotion={data.rankHistory[0] ?? null}
            displayName={data.profile.displayName}
            defaultSex={data.profile.sex === 'female' ? 'female' : 'male'}
            isDark={tokens.isDark}
            onSelectTendon={(tid) => {
              const st = data.tendonStates[tid];
              setTestVal(String(st.latestTestValue ?? 30));
              setTestPain(0);
            }}
            onViewTendonTrend={(tid) => router.push(`/tendon/${tid}`)}
            onLaunchArmor={(tid) => {
              launchTendonArmor(tid);
              router.push('/workout/active');
            }}
          />
        </Card>

        {/* Unilateral Symmetry & Balance Panel */}
        <Card className="gap-2.5 p-4">
          <View className="flex-row items-start justify-between gap-2">
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text className="text-sm font-bold text-foreground">Symmetry &amp; Balance (28d L/R)</Text>
              <Text className="text-xs text-muted">
                Flags left/right volume imbalances (&gt;10%) from your logged sets
              </Text>
            </View>
            <Text style={{ flexShrink: 0 }} className="pt-0.5 text-xs font-extrabold text-[#5EEAD4]">
              {asymmetryItems.length === 0 ? 'Balanced' : `${asymmetryItems.length} Flagged`}
            </Text>
          </View>
          {asymmetryItems.length === 0 ? (
            <Text className="text-xs text-muted">
              No unilateral imbalances detected — keep logging Split L/R dumbbell or single-leg sets to monitor symmetry.
            </Text>
          ) : (
            <View className="gap-2">
              {asymmetryItems.slice(0, 4).map((item) => {
                const total = Math.max(1, item.leftVolume28dG + item.rightVolume28dG);
                const lPct = Math.round((item.leftVolume28dG / total) * 100);
                const rPct = 100 - lPct;
                return (
                  <View key={item.muscleSlug} style={{ backgroundColor: '#222227', borderRadius: 12, padding: 10, gap: 6 }}>
                    <View className="flex-row items-center justify-between">
                      <Text className="text-xs font-bold text-foreground">
                        {MUSCLE_DISPLAY_NAMES[item.muscleSlug]}
                      </Text>
                      <Text style={{ color: '#FF7B57', fontSize: 10.5, fontWeight: '800' }}>
                        +{item.deltaPct}% {item.dominant.toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden', gap: 2 }}>
                      <View style={{ flex: Math.max(10, lPct), backgroundColor: item.dominant === 'left' ? '#FF6B4A' : '#5EEAD4' }} />
                      <View style={{ flex: Math.max(10, rPct), backgroundColor: item.dominant === 'right' ? '#FF6B4A' : '#5EEAD4' }} />
                    </View>
                    <Text className="text-[10.5px] text-muted">
                      Catch-up pick: {item.suggestedExercise} ({item.dominant === 'left' ? 'Right' : 'Left'} side first)
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </Card>

        {/* Engine vs. Chassis Gap Chart */}
        <Card className="p-4">
          <View className="mb-2">
            <Text className="text-sm font-bold text-foreground">Engine vs. Chassis Gap</Text>
            <Text className="text-xs text-muted">
              Spots where muscle strength outpaces tendon durability (0–1000 scale)
            </Text>
          </View>
          <ChassisGapChart pairs={gapPairs} isDark={tokens.isDark} />
        </Card>

        {/* Bodyweight quick log */}
        <Card className="p-4">
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-row items-center gap-2">
              <Scale size={18} color="#E3FF1F" />
              <View>
                <Text className="text-sm font-bold text-foreground">Bodyweight</Text>
                <Text className="text-xs text-muted">Scales all strength percentiles</Text>
              </View>
            </View>
            <View className="flex-row items-center gap-2">
              <Input
                className="w-20 text-center"
                keyboardType="decimal-pad"
                value={bwInput}
                onChangeText={setBwInput}
              />
              <Button
                size="sm"
                onPress={() => {
                  const n = Number(bwInput);
                  if (Number.isFinite(n) && n > 40) logBodyweight(n, unit);
                }}>
                <Button.Label>Save</Button.Label>
              </Button>
            </View>
          </View>
        </Card>

        {/* 11 Muscle Areas (Wood -> Olympian) */}
        <View className="gap-2">
          <Text className="text-xs font-bold uppercase tracking-wider text-muted">
            Muscle Areas (Top-3 Weighted Blend)
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {BODY_AREAS.map((area) => {
              const summary = areaRanks[area.id];
              const hasRank = summary.rank.score1000 > 0;
              return (
                <Card key={area.id} className="w-[48.5%] p-3">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-bold text-foreground">{area.label}</Text>
                    <Text className="text-xs font-bold text-muted">{hasRank ? summary.rank.score1000 : '—'}</Text>
                  </View>
                  <View className="mt-2">
                    {hasRank ? (
                      <MuscleRankBadge tier={summary.rank.tier} subTier={summary.rank.subTier} paletteMode={paletteMode} compact />
                    ) : (
                      <Text className="text-[11px] text-muted">Unranked yet</Text>
                    )}
                  </View>
                  {summary.topContributors[0] && (
                    <Pressable
                      onPress={() => router.push(`/exercise/${summary.topContributors[0].exerciseId}`)}
                      className="mt-1.5">
                      <Text className="text-[10px] text-[#E3FF1F]" numberOfLines={1}>
                        Top: {summary.topContributors[0].exerciseName}
                      </Text>
                    </Pressable>
                  )}
                </Card>
              );
            })}
          </View>
        </View>

        {/* Morning Joint Check / Pain History */}
        <Card className="gap-2 p-4">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-bold text-foreground">Morning Joint Check History (0–10)</Text>
            <Text className="text-[11px] text-muted">{data.morningChecks.length} logged</Text>
          </View>
          <PainHistoryChart
            isDark={tokens.isDark}
            checks={[...data.morningChecks]
              .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
              .slice(-10)
              .map((c) => ({
                dateLabel: c.recordedAt.slice(5, 10),
                painScore: c.painScore,
                tendonShort: (TENDON_MAP[c.tendonId]?.displayName ?? c.tendonId).split(' ')[0],
                zone: c.zoneResult,
              }))}
          />
        </Card>

        {/* 8 Tendon Anchors (6 Material Tiers + Confidence Rings + Source Transparency) */}
        <View className="gap-2">
          <View className="flex-row items-center gap-1.5">
            <Shield size={14} color="#E3FF1F" />
            <Text className="text-xs font-bold uppercase tracking-wider text-[#E3FF1F]">
              Tendon & Joint Durability (6 Material Tiers)
            </Text>
          </View>

          {TENDON_ANCHORS.map((anchor) => {
            const st = data.tendonStates[anchor.id];
            const tr = scoreToTendonRank(st.score);
            const warn = evaluateTendonWarning(st);
            return (
              <Card key={anchor.id} className="p-4">
                <View className="flex-row items-start justify-between gap-2">
                  <View className="flex-1">
                    <Text className="text-base font-bold text-foreground">{anchor.displayName}</Text>
                    <Text className="mt-0.5 text-xs text-muted">{anchor.anatomicalNote}</Text>
                  </View>
                  <AcwrDot level={warn.level} label={`${st.score}`} />
                </View>

                <View className="mt-2.5 flex-row flex-wrap items-center justify-between gap-2">
                  <TendonMaterialBadge tier={tr.tier} confidence={st.confidence} paletteMode={paletteMode} />
                  <Chip size="sm" variant="secondary">
                    <Chip.Label className="text-[10px]">
                      {anchor.benchmarkSourceType === 'clinical_norm'
                        ? 'Clinical Norm'
                        : 'BW Coaching Benchmark'}
                    </Chip.Label>
                  </Chip>
                </View>

                <View className="mt-3 flex-row items-center justify-between">
                  <Text className="text-[11px] text-muted">
                    ACWR: {st.acwr.toFixed(2)}×
                    {st.affectedSide !== 'none' ? ` · Side: ${st.affectedSide}` : ''}
                    {st.latestTestValue !== null ? ` · Test: ${st.latestTestValue}` : ''}
                  </Text>
                  <View className="flex-row items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => router.push(`/tendon/${anchor.id}`)}>
                      <Button.Label>Trends</Button.Label>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        setTestTendonId(anchor.id);
                        setTestVal(String(st.latestTestValue ?? 30));
                        setTestPain(0);
                      }}>
                      <Button.Label>{st.baselineTestValue ? 'Re-Test' : 'Calibrate'}</Button.Label>
                    </Button>
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      </ScrollView>

      {/* Quick Tendon Field Benchmark Modal */}
      <Modal visible={Boolean(activeAnchor)} transparent animationType="fade" onRequestClose={() => setTestTendonId(null)}>
        <SafeAreaView className="flex-1 justify-end bg-black/60">
          <Card className="mx-3 mb-4 gap-3 rounded-3xl p-5">
            <Text className="text-lg font-bold text-foreground">
              Calibrate: {activeAnchor?.displayName}
            </Text>
            <Text className="text-xs text-muted">
              {activeAnchor?.benchmarkSourceType === 'clinical_norm'
                ? 'Anchored to published age/sex clinical norms.'
                : 'Uses BW-scaled coaching standards (transparently labeled).'}
            </Text>
            <View>
              <Text className="mb-1 text-xs font-semibold text-muted">
                Measured output ({activeAnchor?.id === 'ankle_achilles' ? 'single-leg reps' : 'hold seconds'})
              </Text>
              <Input keyboardType="number-pad" value={testVal} onChangeText={setTestVal} />
            </View>
            <View>
              <Text className="mb-1.5 text-xs font-semibold text-muted">Joint pain (0–10)</Text>
              <View className="flex-row gap-2">
                {[0, 2, 4, 6].map((p) => (
                  <Chip
                    key={p}
                    size="sm"
                    variant={testPain === p ? 'primary' : 'secondary'}
                    onPress={() => setTestPain(p)}>
                    <Chip.Label>{p === 6 ? '5+' : `${p}`}</Chip.Label>
                  </Chip>
                ))}
              </View>
            </View>
            <View className="mt-2 flex-row gap-2">
              <Button variant="secondary" className="flex-1" onPress={() => setTestTendonId(null)}>
                <Button.Label>Cancel</Button.Label>
              </Button>
              <Button className="flex-1" onPress={handleSaveBenchmark}>
                <Button.Label>Save Benchmark</Button.Label>
              </Button>
            </View>
          </Card>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
