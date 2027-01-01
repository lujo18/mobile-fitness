import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Chip, Input } from 'heroui-native';
import { ChevronLeft, Copy, History, Pin, Shield, SlidersHorizontal, Trophy } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Linking, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import {
  BODY_VIEW_STYLES,
  buildHeatmapHighlights,
  HEATMAP_SCALES,
  MUSCLE_TO_BODY_AREA,
  MuscleMapView,
  type MuscleSlug,
} from '@/components/bodygraph/musclemap';
import { AcwrDot, MuscleRankBadge, TendonMaterialBadge } from '@/components/bodygraph/RankBadges';
import { MetricAreaChart } from '@/components/charts/BodyMetricCharts';
import { ExerciseMediaPlayer } from '@/components/common/ExerciseMediaPlayer';
import { TENDON_MAP } from '@/data/catalog';
import { formatWeight, fromGrams } from '@/engines/calc';
import { scoreToTendonRank } from '@/engines/ranking';
import { findNearestBodyweightG } from '@/engines/recalc';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import type { BodyAreaId, WeightUnit } from '@/types/domain';

const REP_LADDER = [1, 3, 5, 8, 10, 12];
const REST_PRESETS = [null, 60, 90, 120, 180] as const;

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const {
    data,
    exerciseMap,
    exerciseRanks,
    currentBodyweightG,
    setExercisePref,
    createCustomExercise,
  } = useSinew();

  const tokens = useSyncUniwindTheme(data.profile.themeMode);
  const ex = id ? exerciseMap.get(id) : undefined;
  const prefs = id ? data.exercisePrefs[id] : undefined;

  const [note, setNote] = useState(prefs?.pinnedNote ?? '');
  const [noteSaved, setNoteSaved] = useState(false);
  const [chartMetric, setChartMetric] = useState<'e1rm' | 'maxWeight' | 'bestSetVol' | 'volume' | 'bwRatio'>('e1rm');
  const [compareId, setCompareId] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<'1M' | '3M' | '6M' | '1Y' | 'All'>('All');

  const unit = prefs?.unitOverride ?? data.profile.preferredUnit;

  // Compute Rep-Max PR Ladder, chart series across 5 metrics (incl. BW Ratio), and compare options
  const { repLadder, historyRows, fullChartSeries, compareCandidates, compareSeries } = useMemo(() => {
    if (!ex) {
      return {
        repLadder: new Map<number, { weightG: number; reps: number; date: string }>(),
        historyRows: [],
        fullChartSeries: [],
        compareCandidates: [] as Array<{ id: string; name: string }>,
        compareSeries: [] as Array<{ label: string; value: number; timestamp: number }>,
      };
    }

    const bestByBracket = new Map<number, { weightG: number; reps: number; date: string }>();
    const rows: Array<{ sessionId: string; date: string; sessionName: string; setCount: number; topLabel: string; volumeG: number }> = [];
    const points: Array<{
      date: string;
      label: string;
      timestamp: number;
      e1rm: number;
      maxWeight: number;
      bestSetVol: number;
      volume: number;
      bwRatio: number;
    }> = [];
    const otherExerciseIds = new Set<string>();

    const cutoffDays: Record<'1M' | '3M' | '6M' | '1Y' | 'All', number> = {
      '1M': 30,
      '3M': 90,
      '6M': 180,
      '1Y': 365,
      All: 99999,
    };
    const cutoffMs = Date.now() - cutoffDays[timeframe] * 86400000;
    const comparePts: Array<{ label: string; value: number; timestamp: number }> = [];

    for (const ses of data.sessions) {
      for (const se of ses.exercises) {
        if (se.exerciseId !== ex.id) otherExerciseIds.add(se.exerciseId);
      }

      const sesMs = Date.parse(ses.completedAt ?? ses.startedAt);
      if (compareId && Number.isFinite(sesMs) && sesMs >= cutoffMs) {
        const cmpEx = ses.exercises.find((se) => se.exerciseId === compareId);
        if (cmpEx) {
          const cmpDone = cmpEx.sets.filter((s) => s.isCompleted && s.setType !== 'warmup');
          if (cmpDone.length > 0) {
            const topCmp = Math.max(...cmpDone.map((s) => s.e1rmG ?? s.weightG ?? 0));
            if (topCmp > 0) {
              comparePts.push({ label: ses.workoutDate.slice(5), value: topCmp, timestamp: sesMs });
            }
          }
        }
      }

      const found = ses.exercises.find((se) => se.exerciseId === ex.id);
      if (!found) continue;
      const done = found.sets.filter((s) => s.isCompleted && s.setType !== 'warmup');
      if (done.length === 0) continue;

      let totalVol = 0;
      let bestSetVol = 0;
      let maxWeight = 0;
      let bestE1rm = 0;
      let topSet = done[0];
      for (const s of done) {
        totalVol += s.setVolumeG;
        if (s.setVolumeG > bestSetVol) bestSetVol = s.setVolumeG;
        if ((s.weightG ?? 0) > maxWeight) maxWeight = s.weightG ?? 0;
        if ((s.e1rmG ?? 0) > bestE1rm) bestE1rm = s.e1rmG ?? 0;
        if ((s.e1rmG ?? s.weightG ?? 0) > (topSet.e1rmG ?? topSet.weightG ?? 0)) topSet = s;
        if (s.weightG && s.reps) {
          for (const bracket of REP_LADDER) {
            if (s.reps >= bracket) {
              const prev = bestByBracket.get(bracket);
              if (!prev || s.weightG > prev.weightG) {
                bestByBracket.set(bracket, { weightG: s.weightG, reps: s.reps, date: ses.workoutDate });
              }
            }
          }
        }
      }

      if (Number.isFinite(sesMs) && sesMs >= cutoffMs) {
        const bwG = findNearestBodyweightG(data.bodyweightLogs, ses.completedAt ?? ses.startedAt, currentBodyweightG);
        const bwRatio = bwG > 0 && bestE1rm > 0 ? Math.round((bestE1rm / bwG) * 100) / 100 : 0;
        points.push({
          date: ses.workoutDate,
          label: ses.workoutDate.slice(5),
          timestamp: sesMs,
          e1rm: Math.round(fromGrams(bestE1rm, unit, 1)),
          maxWeight: Math.round(fromGrams(maxWeight, unit, 1)),
          bestSetVol: Math.round(fromGrams(bestSetVol, unit, 0)),
          volume: Math.round(fromGrams(totalVol, unit, 0)),
          bwRatio,
        });
      }

      const topLabel =
        ex.loadMode === 'timed'
          ? `${topSet.durationSec ?? 0}s hold`
          : topSet.weightG && topSet.reps
            ? `${formatWeight(topSet.weightG, unit)} × ${topSet.reps}`
            : 'Completed';

      rows.push({
        sessionId: ses.id,
        date: ses.workoutDate,
        sessionName: ses.name,
        setCount: done.length,
        topLabel,
        volumeG: totalVol,
      });
    }

    const cmpList = [...otherExerciseIds]
      .map((cid) => ({ id: cid, name: exerciseMap.get(cid)?.name ?? cid }))
      .slice(0, 6);

    const revCmp = comparePts.reverse();
    const normCmp =
      revCmp.length > 0 && revCmp[0].value > 0
        ? revCmp.map((pt) => ({
            label: pt.label,
            timestamp: pt.timestamp,
            value: Math.round(((pt.value - revCmp[0].value) / revCmp[0].value) * 1000) / 10,
          }))
        : [];

    return {
      repLadder: bestByBracket,
      historyRows: rows.slice(0, 8),
      fullChartSeries: points.reverse(),
      compareCandidates: cmpList,
      compareSeries: normCmp,
    };
  }, [ex, data.sessions, data.bodyweightLogs, currentBodyweightG, exerciseMap, compareId, unit, timeframe]);

  if (!ex) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text className="text-foreground">Exercise not found.</Text>
        <Button className="mt-4" onPress={() => router.back()}>
          <Button.Label>Go Back</Button.Label>
        </Button>
      </SafeAreaView>
    );
  }

  const rankSummary = exerciseRanks.get(ex.id);

  const handleClone = () => {
    const cloned = createCustomExercise({
      name: `${ex.name} (Custom)`,
      equipment: ex.equipment,
      loadMode: ex.loadMode,
      volumeMultiplier: ex.volumeMultiplier,
      isUnilateral: ex.isUnilateral,
      primaryArea: ex.muscleWeights[0]?.bodyAreaId ?? 'chest',
      primaryTendon: ex.tendonWeights[0]?.tendonId ?? 'shoulder_complex',
      clonedFromId: ex.id,
    });
    router.replace(`/exercise/${cloned.id}`);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 16 }}>
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 flex-row items-center gap-3">
            <Pressable onPress={() => router.back()} className="rounded-full bg-surface-secondary p-2">
              <ChevronLeft size={20} color={tokens.icon} />
            </Pressable>
            <View className="flex-1">
              <Text className="text-xl font-extrabold text-foreground" numberOfLines={1}>
                {ex.name}
              </Text>
              <Text className="text-xs capitalize text-muted">
                {ex.equipment} · {ex.movementPattern.replace('_', ' ')}
                {ex.volumeMultiplier === 2 ? ' · Double Volume (Per-Hand)' : ''}
                {ex.isSystem ? '' : ' · Custom'}
              </Text>
            </View>
          </View>
          {ex.isSystem && (
            <Button size="sm" variant="secondary" onPress={handleClone}>
              <Copy size={13} color={tokens.accent} />
              <Button.Label>Clone</Button.Label>
            </Button>
          )}
        </View>

        {/* Animated Exercise Demo Player */}
        <ExerciseMediaPlayer media={ex.media} name={ex.name} mode="hero" />

        {/* Rank Summary */}
        <Card className="p-4">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="text-xs font-bold uppercase text-muted">Strength Rank</Text>
              <Text className="mt-1 text-2xl font-extrabold text-foreground">
                {rankSummary ? `Top ${(100 - rankSummary.rank.percentile).toFixed(0)}%` : 'Unranked'}
              </Text>
              {rankSummary && (
                <Text className="text-xs text-muted">
                  All-Time e1RM PR: {formatWeight(rankSummary.allTimePrG, unit)}
                </Text>
              )}
            </View>
            {rankSummary && (
              <MuscleRankBadge
                tier={rankSummary.rank.tier}
                subTier={rankSummary.rank.subTier}
                paletteMode={data.bodyDisplayPrefs.rankPaletteMode}
              />
            )}
          </View>
        </Card>

        {/* Target Muscles Mini Front + Back Map */}
        {ex.muscleWeights.length > 0 && (() => {
          const weightByArea = new Map<BodyAreaId, number>();
          for (const mw of ex.muscleWeights) {
            weightByArea.set(mw.bodyAreaId, Math.max(weightByArea.get(mw.bodyAreaId) ?? 0, mw.weight));
          }
          const entries = (Object.entries(MUSCLE_TO_BODY_AREA) as Array<[MuscleSlug, BodyAreaId | null]>)
            .filter(([, area]) => area && weightByArea.has(area))
            .map(([muscle, area]) => ({
              muscle,
              intensity: weightByArea.get(area as BodyAreaId) ?? 0,
            }));
          const highlights = buildHeatmapHighlights(entries, {
            colorScale:
              data.bodyDisplayPrefs.rankPaletteMode === 'vivid'
                ? HEATMAP_SCALES.thermalSmooth
                : HEATMAP_SCALES.citron,
          });
          const gender = data.bodyDisplayPrefs.anatomyGender;
          return (
            <Card className="gap-3 p-4">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-foreground">Target Muscles</Text>
                <Text className="text-[10px] font-bold uppercase tracking-wider text-muted">
                  Primary · Synergists
                </Text>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-evenly',
                  alignItems: 'center',
                  backgroundColor: '#111114',
                  borderRadius: 16,
                  paddingVertical: 10,
                  borderWidth: 0.75,
                  borderColor: 'rgba(255,255,255,0.08)',
                }}>
                {(['front', 'back'] as const).map((viewSide) => (
                  <View key={viewSide} style={{ alignItems: 'center', gap: 4 }}>
                    <MuscleMapView
                      gender={gender}
                      side={viewSide}
                      width={gender === 'female' ? 92 : 104}
                      height={gender === 'female' ? 204 : 182}
                      style={BODY_VIEW_STYLES.citronCadre}
                      highlights={highlights}
                      showSubGroups={false}
                    />
                    <Text style={{ color: '#6C6C73', fontSize: 8.5, fontWeight: '800', letterSpacing: 1.5 }}>
                      {viewSide.toUpperCase()}
                    </Text>
                  </View>
                ))}
              </View>
              <View className="flex-row flex-wrap gap-1.5">
                {ex.muscleWeights.map((mw) => (
                  <Chip
                    key={mw.bodyAreaId}
                    size="sm"
                    variant={mw.isPrimary ? 'soft' : 'secondary'}
                    color={mw.isPrimary ? 'accent' : 'default'}>
                    <Chip.Label className="text-[10px] capitalize">
                      {mw.bodyAreaId} · {Math.round(mw.weight * 100)}%
                    </Chip.Label>
                  </Chip>
                ))}
              </View>
            </Card>
          );
        })()}

        {/* Progress Curve (5 metrics incl. BW Ratio + Compare overlay + 1M/3M/6M/1Y/All) */}
        <Card className="gap-2.5 p-4">
          <Text className="text-sm font-bold text-foreground">
            {compareId && compareSeries.length > 0
              ? 'Normalized Comparison (% vs Start)'
              : chartMetric === 'bwRatio'
                ? 'Strength-to-Bodyweight Ratio (× BW)'
                : `Progress Curve (${unit})`}
          </Text>
          <View className="flex-row flex-wrap gap-1">
            {([
              { id: 'e1rm', label: 'e1RM' },
              { id: 'maxWeight', label: 'Max Wt' },
              { id: 'bestSetVol', label: 'Best Set' },
              { id: 'volume', label: 'Total Vol' },
              { id: 'bwRatio', label: '× BW' },
            ] as const).map((m) => (
              <Chip
                key={m.id}
                size="sm"
                variant={chartMetric === m.id ? 'primary' : 'secondary'}
                onPress={() => setChartMetric(m.id)}>
                <Chip.Label className="text-[10px]">{m.label}</Chip.Label>
              </Chip>
            ))}
          </View>
          <View className="flex-row gap-1">
            {(['1M', '3M', '6M', '1Y', 'All'] as const).map((tf) => (
              <Chip
                key={tf}
                size="sm"
                variant={timeframe === tf ? 'soft' : 'secondary'}
                color={timeframe === tf ? 'accent' : 'default'}
                onPress={() => setTimeframe(tf)}>
                <Chip.Label className="text-[10px]">{tf}</Chip.Label>
              </Chip>
            ))}
          </View>
          {(() => {
            const comparing = Boolean(compareId && compareSeries.length > 0);
            const rawPrimary = fullChartSeries.map((p) => ({
              label: p.label,
              timestamp: p.timestamp,
              value: p[chartMetric],
            }));
            const base = rawPrimary[0]?.value ?? 0;
            const plotPoints =
              comparing && base > 0
                ? rawPrimary.map((p) => ({
                    ...p,
                    value: Math.round(((p.value - base) / base) * 1000) / 10,
                  }))
                : rawPrimary;
            return (
              <MetricAreaChart
                points={plotPoints}
                primaryLabel={ex.name}
                comparisonPoints={comparing ? compareSeries : undefined}
                comparisonLabel={comparing ? exerciseMap.get(compareId!)?.name : undefined}
                signed={comparing}
                unitLabel={comparing ? '%' : chartMetric === 'bwRatio' ? '×BW' : unit}
                emptyMessage="Log this exercise in a workout to unlock its trend curve"
              />
            );
          })()}

          {compareCandidates.length > 0 && (
            <View className="gap-1.5 border-t border-[#303034] pt-2">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-muted">
                Compare % Change With
              </Text>
              <View className="flex-row flex-wrap gap-1">
                {compareId && (
                  <Chip size="sm" variant="secondary" onPress={() => setCompareId(null)}>
                    <Chip.Label className="text-[10px]">Clear</Chip.Label>
                  </Chip>
                )}
                {compareCandidates.map((cand) => (
                  <Chip
                    key={cand.id}
                    size="sm"
                    variant={compareId === cand.id ? 'primary' : 'secondary'}
                    onPress={() => setCompareId(compareId === cand.id ? null : cand.id)}>
                    <Chip.Label className="text-[10px]">{cand.name.slice(0, 18)}</Chip.Label>
                  </Chip>
                ))}
              </View>
            </View>
          )}
        </Card>

        {/* PR Rep-Max Ladder */}
        {ex.loadMode !== 'timed' && (
          <Card className="gap-2.5 p-4">
            <View className="flex-row items-center gap-2">
              <Trophy size={15} color="#E3FF1F" />
              <Text className="text-sm font-bold text-foreground">Rep-Max PR Ladder</Text>
            </View>
            <View className="flex-row flex-wrap gap-2">
              {REP_LADDER.map((rep) => {
                const hit = repLadder.get(rep);
                return (
                  <View key={rep} className="w-[31%] rounded-xl bg-surface-secondary px-2.5 py-2">
                    <Text className="text-[10px] font-bold uppercase text-muted">{rep}RM</Text>
                    <Text className="mt-0.5 text-sm font-extrabold text-foreground">
                      {hit ? `${fromGrams(hit.weightG, unit, 1)}` : '—'}
                    </Text>
                    <Text className="text-[9px] text-muted">{hit ? unit : 'No log'}</Text>
                  </View>
                );
              })}
            </View>
          </Card>
        )}

        {/* Per-Exercise Unit & Rest Overrides */}
        <Card className="gap-3 p-4">
          <View className="flex-row items-center gap-2">
            <SlidersHorizontal size={15} color="#E3FF1F" />
            <Text className="text-sm font-bold text-foreground">Exercise Overrides</Text>
          </View>
          <View>
            <Text className="mb-1.5 text-[11px] font-semibold text-muted">Weight Unit Override</Text>
            <View className="flex-row gap-1.5">
              {([null, 'lb', 'kg'] as Array<WeightUnit | null>).map((u) => (
                <Chip
                  key={u ?? 'default'}
                  size="sm"
                  variant={(prefs?.unitOverride ?? null) === u ? 'primary' : 'secondary'}
                  onPress={() => setExercisePref(ex.id, { unitOverride: u })}>
                  <Chip.Label className="uppercase">{u ?? `App (${data.profile.preferredUnit})`}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
          <View>
            <Text className="mb-1.5 text-[11px] font-semibold text-muted">Default Rest Timer</Text>
            <View className="flex-row flex-wrap gap-1.5">
              {REST_PRESETS.map((r) => (
                <Chip
                  key={r ?? 'default'}
                  size="sm"
                  variant={(prefs?.restSecOverride ?? null) === r ? 'primary' : 'secondary'}
                  onPress={() => setExercisePref(ex.id, { restSecOverride: r })}>
                  <Chip.Label>{r ? `${r}s` : `Std (${ex.defaultRestSec}s)`}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
        </Card>

        {/* Muscle & Tendon Biomechanical Breakdown */}
        <Card className="p-4">
          <View className="mb-2.5 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Shield size={16} color={tokens.accent} />
              <Text className="text-sm font-bold text-foreground">Linked Tendon Anchors</Text>
            </View>
            <Chip size="sm" variant="soft" color={ex.mappingConfidence === 'curated' ? 'success' : 'default'}>
              <Chip.Label className="text-[10px] capitalize">{ex.mappingConfidence}</Chip.Label>
            </Chip>
          </View>
          <View className="gap-2.5">
            {ex.tendonWeights.map((tw) => {
              const anchor = TENDON_MAP[tw.tendonId];
              const st = data.tendonStates[tw.tendonId];
              const tr = scoreToTendonRank(st.score);
              return (
                <View key={tw.tendonId} className="rounded-xl bg-surface-secondary p-3">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-sm font-bold text-foreground">{anchor.displayName}</Text>
                    <Text style={{ color: tokens.accent }} className="text-xs font-bold">
                      {Math.round(tw.weight * 100)}% load
                    </Text>
                  </View>
                  {tw.note && <Text className="mt-0.5 text-xs text-muted">{tw.note}</Text>}
                  <View className="mt-2">
                    <TendonMaterialBadge
                      tier={tr.tier}
                      confidence={st.confidence}
                      paletteMode={data.bodyDisplayPrefs.rankPaletteMode}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </Card>

        {/* Recent Exercise History */}
        {historyRows.length > 0 && (
          <Card className="gap-2 p-4">
            <View className="flex-row items-center gap-2">
              <History size={15} color={tokens.accent} />
              <Text className="text-sm font-bold text-foreground">Recent Logs ({historyRows.length})</Text>
            </View>
            {historyRows.map((row) => (
              <View
                key={row.sessionId}
                className="flex-row items-center justify-between border-b border-[#303034]/60 py-1.5">
                <View className="flex-1 pr-2">
                  <Text className="text-xs font-semibold text-foreground" numberOfLines={1}>
                    {row.sessionName}
                  </Text>
                  <Text className="text-[10px] text-muted">
                    {row.date} · {row.setCount} sets
                  </Text>
                </View>
                <Text className="text-xs font-bold text-foreground">{row.topLabel}</Text>
              </View>
            ))}
          </Card>
        )}

        {/* Pinned Note Editor */}
        <Card className="p-4">
          <View className="mb-2 flex-row items-center gap-2">
            <Pin size={15} color="#E3FF1F" />
            <Text className="text-sm font-bold text-foreground">Pinned Note (Global)</Text>
          </View>
          <Input
            placeholder="Seat height, cable pin, grip cue..."
            value={note}
            onChangeText={(txt) => {
              setNote(txt);
              setNoteSaved(false);
            }}
          />
          <Button
            size="sm"
            variant="secondary"
            className="mt-2.5"
            onPress={() => {
              setExercisePref(ex.id, { pinnedNote: note.trim() });
              setNoteSaved(true);
            }}>
            <Button.Label>{noteSaved ? 'Saved ✓' : 'Save Pinned Note'}</Button.Label>
          </Button>
        </Card>

        {(Boolean(ex.instructions) || (ex.tips && ex.tips.length > 0)) && (
          <Card className="gap-2 p-4">
            <Text className="text-sm font-bold text-foreground">Form Cues</Text>
            {Boolean(ex.instructions) && (
              <Text className="text-xs leading-5 text-muted">{ex.instructions}</Text>
            )}
            {ex.tips && ex.tips.length > 0 && (
              <View className="mt-1 gap-1.5 border-t border-[#303034] pt-2">
                <Text className="text-[10.5px] font-bold uppercase tracking-wider text-[#E3FF1F]">
                  Coaching Tips
                </Text>
                {ex.tips.map((tip, idx) => (
                  <Text key={idx} className="text-xs leading-4 text-muted">
                    • {tip}
                  </Text>
                ))}
              </View>
            )}
          </Card>
        )}

        {ex.media?.source === 'repdb' && (
          <Pressable
            onPress={() => Linking.openURL('https://repdb.co').catch(() => {})}
            className="items-center py-1">
            <Text className="text-[11px] text-muted">
              Exercise data &amp; illustrations by{' '}
              <Text className="font-bold text-[#E3FF1F]">RepDB (repdb.co)</Text>
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
