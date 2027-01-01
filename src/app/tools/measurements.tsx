import { useRouter } from 'expo-router';
import { Button, Input } from 'heroui-native';
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Pencil,
  Ruler,
  Scale,
  Target,
  Trash2,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import {
  MetricAreaChart,
  MiniSparkline,
  RelativeSizeAreaChart,
} from '@/components/charts/BodyMetricCharts';
import {
  BodyAreaIcon,
  DisplayModeIcon,
  MeasurementIcon,
} from '@/components/common/BodyIcons';
import { BODY_AREAS } from '@/data/catalog';
import {
  computeBodyAreaAnalytics,
  computeRelativeSizeSeries,
  computeSymmetryGap,
  type BodyAreaDisplayMode,
} from '@/engines/bodyAnalytics';
import { fromGrams } from '@/engines/calc';
import { CITRON_CADRE } from '@/theme/tokens';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import type { BodyAreaId } from '@/types/domain';

const C = CITRON_CADRE.colors;

type HubTab = 'overview' | 'detail' | 'areas';
type TimeframeId = '1M' | '3M' | '6M' | '1Y' | 'ALL';

const TIMEFRAMES: Array<{ id: TimeframeId; label: string; days: number | null }> = [
  { id: '1M', label: '1M', days: 30 },
  { id: '3M', label: '3M', days: 90 },
  { id: '6M', label: '6M', days: 180 },
  { id: '1Y', label: '1Y', days: 365 },
  { id: 'ALL', label: 'All', days: null },
];

const METRICS = [
  { id: 'bodyweight', label: 'Bodyweight', unit: 'bw', placeholderLb: '175', placeholderKg: '80' },
  { id: 'bodyfat_pct', label: 'Bodyfat', unit: '%', placeholderLb: '15.0', placeholderKg: '15.0' },
  { id: 'neck_cm', label: 'Neck', unit: 'cm', placeholderLb: '38.0', placeholderKg: '38.0' },
  { id: 'shoulders_cm', label: 'Shoulders', unit: 'cm', placeholderLb: '118.0', placeholderKg: '118.0' },
  { id: 'chest_cm', label: 'Chest', unit: 'cm', placeholderLb: '102.0', placeholderKg: '102.0' },
  { id: 'waist_cm', label: 'Waist', unit: 'cm', placeholderLb: '82.0', placeholderKg: '82.0' },
  { id: 'hips_cm', label: 'Hips', unit: 'cm', placeholderLb: '96.0', placeholderKg: '96.0' },
  { id: 'bicep_l_cm', label: 'Bicep L', unit: 'cm', placeholderLb: '37.5', placeholderKg: '37.5' },
  { id: 'bicep_r_cm', label: 'Bicep R', unit: 'cm', placeholderLb: '37.5', placeholderKg: '37.5' },
  { id: 'forearm_l_cm', label: 'Forearm L', unit: 'cm', placeholderLb: '30.0', placeholderKg: '30.0' },
  { id: 'forearm_r_cm', label: 'Forearm R', unit: 'cm', placeholderLb: '30.0', placeholderKg: '30.0' },
  { id: 'thigh_l_cm', label: 'Thigh L', unit: 'cm', placeholderLb: '58.0', placeholderKg: '58.0' },
  { id: 'thigh_r_cm', label: 'Thigh R', unit: 'cm', placeholderLb: '58.0', placeholderKg: '58.0' },
  { id: 'calf_l_cm', label: 'Calf L', unit: 'cm', placeholderLb: '38.0', placeholderKg: '38.0' },
  { id: 'calf_r_cm', label: 'Calf R', unit: 'cm', placeholderLb: '38.0', placeholderKg: '38.0' },
] as const;

const SIZE_METRIC_IDS = [
  'chest_cm',
  'waist_cm',
  'shoulders_cm',
  'hips_cm',
  'neck_cm',
  'bicep_l_cm',
  'bicep_r_cm',
  'forearm_l_cm',
  'forearm_r_cm',
  'thigh_l_cm',
  'thigh_r_cm',
  'calf_l_cm',
  'calf_r_cm',
];

const LIMB_PAIRS: Record<string, { left: string; right: string; label: string }> = {
  bicep_l_cm: { left: 'bicep_l_cm', right: 'bicep_r_cm', label: 'Bicep' },
  bicep_r_cm: { left: 'bicep_l_cm', right: 'bicep_r_cm', label: 'Bicep' },
  forearm_l_cm: { left: 'forearm_l_cm', right: 'forearm_r_cm', label: 'Forearm' },
  forearm_r_cm: { left: 'forearm_l_cm', right: 'forearm_r_cm', label: 'Forearm' },
  thigh_l_cm: { left: 'thigh_l_cm', right: 'thigh_r_cm', label: 'Thigh' },
  thigh_r_cm: { left: 'thigh_l_cm', right: 'thigh_r_cm', label: 'Thigh' },
  calf_l_cm: { left: 'calf_l_cm', right: 'calf_r_cm', label: 'Calf' },
  calf_r_cm: { left: 'calf_l_cm', right: 'calf_r_cm', label: 'Calf' },
};

const DISPLAY_MODES: Array<{ id: BodyAreaDisplayMode; label: string; short: string; desc: string }> = [
  {
    id: 'progression',
    label: 'Weight Progression',
    short: 'Progression',
    desc: '% change in best e1RM / top working load',
  },
  {
    id: 'volume',
    label: 'Volume Lifted',
    short: 'Volume',
    desc: 'Weighted tonnage attributed via muscle share',
  },
  {
    id: 'frequency',
    label: 'Frequency Hit',
    short: 'Frequency',
    desc: 'Sessions hitting each muscle group & avg/wk',
  },
];

function formatCompact(n: number): string {
  if (Math.abs(n) >= 10000) return `${(n / 1000).toFixed(1)}k`;
  return Math.round(n).toLocaleString();
}

export default function MeasurementsScreen() {
  const router = useRouter();
  const {
    data,
    exerciseMap,
    logBodyweight,
    updateBodyweight,
    deleteBodyweight,
    logBodyMeasurement,
    updateBodyMeasurement,
    deleteBodyMeasurement,
    setMetricGoal,
  } = useSinew();
  useSyncUniwindTheme(data.profile.themeMode);
  const bwUnit = data.profile.preferredUnit;

  const [tab, setTab] = useState<HubTab>('overview');
  const [timeframe, setTimeframe] = useState<TimeframeId>('3M');
  const [selectedMetric, setSelectedMetric] = useState<string>('bodyweight');
  const [quickBwDraft, setQuickBwDraft] = useState('');
  const [valueDraft, setValueDraft] = useState('');
  const [dateDraft, setDateDraft] = useState('');
  const [goalDraft, setGoalDraft] = useState('');
  const [editingRow, setEditingRow] = useState<{ id: string; value: string; date: string } | null>(null);
  const [relativeSelected, setRelativeSelected] = useState<string[]>([
    'chest_cm',
    'waist_cm',
    'shoulders_cm',
    'bicep_l_cm',
  ]);
  const [areaDisplayMode, setAreaDisplayMode] = useState<BodyAreaDisplayMode>('progression');
  const [selectedAreaId, setSelectedAreaId] = useState<BodyAreaId>('chest');

  const nowMs = Date.now();
  const tfMeta = TIMEFRAMES.find((t) => t.id === timeframe) ?? TIMEFRAMES[1];
  const cutoffMs = tfMeta.days === null ? 0 : nowMs - tfMeta.days * 86400_000;

  const weeksSpan = useMemo(() => {
    if (tfMeta.days !== null) return Math.max(1, tfMeta.days / 7);
    if (data.sessions.length === 0) return 4;
    const earliest = Math.min(
      ...data.sessions.map((s) => Date.parse(s.completedAt ?? s.startedAt)).filter(Number.isFinite)
    );
    if (!Number.isFinite(earliest)) return 4;
    return Math.max(1, (nowMs - earliest) / (7 * 86400_000));
  }, [tfMeta.days, data.sessions, nowMs]);

  // Unified chronological rows for every metric inside the selected timeframe
  const metricSeriesMap = useMemo(() => {
    const map: Record<
      string,
      Array<{ id: string; label: string; value: number; recordedAt: string }>
    > = {};

    map.bodyweight = [...data.bodyweightLogs]
      .filter((e) => Date.parse(e.recordedAt) >= cutoffMs)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
      .map((e) => ({
        id: e.id,
        label: e.recordedAt.slice(5, 10),
        value: Math.round(fromGrams(e.weightG, bwUnit, 1) * 10) / 10,
        recordedAt: e.recordedAt,
      }));

    for (const m of METRICS) {
      if (m.id === 'bodyweight') continue;
      map[m.id] = data.bodyMeasurements
        .filter((row) => row.metric === m.id && Date.parse(row.recordedAt) >= cutoffMs)
        .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
        .map((row) => ({
          id: row.id,
          label: row.recordedAt.slice(5, 10),
          value: Math.round(row.value * 10) / 10,
          recordedAt: row.recordedAt,
        }));
    }
    return map;
  }, [data.bodyweightLogs, data.bodyMeasurements, cutoffMs, bwUnit]);

  const bwAllLatest = useMemo(() => {
    if (data.bodyweightLogs.length === 0) return null;
    const sorted = [...data.bodyweightLogs].sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
    const latest = Math.round(fromGrams(sorted[0].weightG, bwUnit, 1) * 10) / 10;
    const prev = sorted[1] ? Math.round(fromGrams(sorted[1].weightG, bwUnit, 1) * 10) / 10 : null;
    return {
      latest,
      delta: prev !== null ? Math.round((latest - prev) * 10) / 10 : null,
      count: sorted.length,
    };
  }, [data.bodyweightLogs, bwUnit]);

  // Normalized relative size area tracks (falls back gracefully to any metrics with data)
  const relativeMetricsCatalog = useMemo(
    () =>
      METRICS.filter((m) => SIZE_METRIC_IDS.includes(m.id)).map((m) => ({
        id: m.id,
        label: m.label,
      })),
    []
  );

  const relativeTracks = useMemo(() => {
    const selectedDefs = relativeMetricsCatalog.filter((m) => relativeSelected.includes(m.id));
    const tracks = computeRelativeSizeSeries(data.bodyMeasurements, selectedDefs, cutoffMs);
    if (tracks.length > 0) return tracks;
    return computeRelativeSizeSeries(data.bodyMeasurements, relativeMetricsCatalog, cutoffMs).slice(0, 4);
  }, [data.bodyMeasurements, relativeMetricsCatalog, relativeSelected, cutoffMs]);

  const toggleRelativeMetric = (id: string) => {
    setRelativeSelected((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  // Active metric details for Log & Detail tab
  const activeMetric = METRICS.find((m) => m.id === selectedMetric) ?? METRICS[0];
  const activeDisplayUnit = activeMetric.unit === 'bw' ? bwUnit : activeMetric.unit;
  const activeRows = metricSeriesMap[selectedMetric] ?? [];
  const activeLatest = activeRows.length > 0 ? activeRows[activeRows.length - 1] : null;
  const activePrev = activeRows.length > 1 ? activeRows[activeRows.length - 2] : null;
  const activeStart = activeRows.length > 1 ? activeRows[0] : null;
  const activeDeltaPrev =
    activeLatest && activePrev ? Math.round((activeLatest.value - activePrev.value) * 10) / 10 : null;
  const activeDeltaStart =
    activeLatest && activeStart ? Math.round((activeLatest.value - activeStart.value) * 10) / 10 : null;

  // L/R symmetry pair comparison
  const limbPair = LIMB_PAIRS[selectedMetric] ?? null;
  const symmetryData = useMemo(() => {
    if (!limbPair) return null;
    const leftRows = metricSeriesMap[limbPair.left] ?? [];
    const rightRows = metricSeriesMap[limbPair.right] ?? [];
    const gap = computeSymmetryGap(
      leftRows.map((r) => r.value),
      rightRows.map((r) => r.value)
    );
    const isLeftPrimary = selectedMetric === limbPair.left;
    return {
      ...limbPair,
      gap,
      comparisonLabel: isLeftPrimary ? `${limbPair.label} R` : `${limbPair.label} L`,
      comparisonPoints: (isLeftPrimary ? rightRows : leftRows).map((r) => ({
        label: r.label,
        value: r.value,
      })),
    };
  }, [limbPair, metricSeriesMap, selectedMetric]);

  // Body areas analytics
  const areaAnalyticsMap = useMemo(
    () =>
      computeBodyAreaAnalytics(
        data.sessions,
        exerciseMap,
        BODY_AREAS.map((b) => b.id),
        cutoffMs,
        weeksSpan,
        bwUnit
      ),
    [data.sessions, exerciseMap, cutoffMs, weeksSpan, bwUnit]
  );

  const rankedAreas = useMemo(() => {
    return BODY_AREAS.map((meta) => ({
      meta,
      stats: areaAnalyticsMap[meta.id],
    })).sort((a, b) => {
      if (areaDisplayMode === 'progression') {
        if (b.stats.progressionPct !== a.stats.progressionPct) {
          return b.stats.progressionPct - a.stats.progressionPct;
        }
        return b.stats.sessionCount - a.stats.sessionCount;
      }
      if (areaDisplayMode === 'volume') return b.stats.totalVolume - a.stats.totalVolume;
      return b.stats.sessionCount - a.stats.sessionCount;
    });
  }, [areaAnalyticsMap, areaDisplayMode]);

  const maxAreaMetric = useMemo(() => {
    if (areaDisplayMode === 'progression') {
      return Math.max(5, ...rankedAreas.map((r) => Math.abs(r.stats.progressionPct)));
    }
    if (areaDisplayMode === 'volume') {
      return Math.max(1, ...rankedAreas.map((r) => r.stats.totalVolume));
    }
    return Math.max(1, ...rankedAreas.map((r) => r.stats.sessionCount));
  }, [rankedAreas, areaDisplayMode]);

  const selectedAreaMeta = BODY_AREAS.find((b) => b.id === selectedAreaId) ?? BODY_AREAS[0];
  const selectedAreaStats = areaAnalyticsMap[selectedAreaMeta.id];
  const selectedAreaPoints = useMemo(
    () =>
      selectedAreaStats.series.map((pt) => ({
        label: pt.label,
        value:
          areaDisplayMode === 'progression'
            ? pt.progressionPct
            : areaDisplayMode === 'volume'
              ? pt.volume
              : pt.frequency,
      })),
    [selectedAreaStats, areaDisplayMode]
  );

  const handleQuickBwLog = () => {
    const n = Number(quickBwDraft);
    if (!Number.isFinite(n) || n <= 20) return;
    logBodyweight(n, bwUnit);
    setQuickBwDraft('');
  };

  const parseDateInput = (raw: string): string | undefined => {
    const trimmed = raw.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return undefined;
    const ms = Date.parse(`${trimmed}T12:00:00Z`);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
  };

  const activeGoal = data.profile.metricGoals?.[selectedMetric] ?? null;

  const handleSaveDetail = () => {
    const n = Number(valueDraft);
    if (!Number.isFinite(n) || n <= 0) return;
    const backdateIso = parseDateInput(dateDraft);
    if (selectedMetric === 'bodyweight') {
      logBodyweight(n, bwUnit, backdateIso);
    } else {
      logBodyMeasurement(selectedMetric, n, backdateIso);
    }
    setValueDraft('');
    setDateDraft('');
  };

  const handleSaveGoal = () => {
    const n = Number(goalDraft);
    if (!Number.isFinite(n) || n <= 0) return;
    setMetricGoal(selectedMetric, n);
    setGoalDraft('');
  };

  const handleSaveEdit = () => {
    if (!editingRow) return;
    const n = Number(editingRow.value);
    if (!Number.isFinite(n) || n <= 0) return;
    const iso = parseDateInput(editingRow.date);
    if (selectedMetric === 'bodyweight') {
      updateBodyweight(editingRow.id, n, bwUnit, iso);
    } else {
      updateBodyMeasurement(editingRow.id, n, iso);
    }
    setEditingRow(null);
  };

  const openMetricDetail = (metricId: string) => {
    setSelectedMetric(metricId);
    setValueDraft('');
    setDateDraft('');
    setGoalDraft('');
    setEditingRow(null);
    setTab('detail');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.canvas }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 68, gap: 16 }}>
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
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700', letterSpacing: 1.5 }}>
              BODY &amp; TRAINING ANALYTICS
            </Text>
            <Text
              numberOfLines={1}
              style={{ color: C.ink, fontSize: 19, fontWeight: '800', letterSpacing: 0.2 }}>
              MEASUREMENTS &amp; WEIGHT
            </Text>
          </View>
        </View>

        {/* Timeframe Selector */}
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {TIMEFRAMES.map((tf) => {
            const active = timeframe === tf.id;
            return (
              <Pressable
                key={tf.id}
                onPress={() => setTimeframe(tf.id)}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  borderRadius: 12,
                  alignItems: 'center',
                  backgroundColor: active ? C.citron : C.surface,
                  borderWidth: active ? 0 : 0.75,
                  borderColor: C.hairline,
                }}>
                <Text
                  style={{
                    color: active ? C.onCitron : C.secondary,
                    fontSize: 11.5,
                    fontWeight: '800',
                  }}>
                  {tf.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* 3-Tab Segmented Bar with Icons */}
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: C.surface,
            borderRadius: 14,
            padding: 4,
            borderWidth: 0.75,
            borderColor: C.hairline,
            gap: 4,
          }}>
          {(
            [
              { id: 'overview', label: 'Overview', Icon: LayoutGrid },
              { id: 'detail', label: 'Log & Detail', Icon: Ruler },
              { id: 'areas', label: 'Body Areas', Icon: Activity },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <Pressable
                key={id}
                onPress={() => setTab(id)}
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  paddingVertical: 9,
                  borderRadius: 10,
                  backgroundColor: active ? C.raised : 'transparent',
                  borderWidth: active ? 0.75 : 0,
                  borderColor: active ? C.hairline : 'transparent',
                }}>
                <Icon size={13.5} color={active ? C.citron : C.secondary} />
                <Text
                  style={{
                    color: active ? C.ink : C.secondary,
                    fontSize: 11.5,
                    fontWeight: active ? '800' : '600',
                  }}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* ==================== TAB 1: OVERVIEW ==================== */}
        {tab === 'overview' && (
          <View style={{ gap: 16 }}>
            {/* Hero Bodyweight Quick-Log Card (single citron-outlined hero card) */}
            <View
              style={{
                backgroundColor: C.surface,
                borderRadius: 20,
                padding: 16,
                borderWidth: 1.5,
                borderColor: C.citron,
                gap: 12,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      backgroundColor: C.citronWash,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Scale size={18} color={C.citron} />
                  </View>
                  <View>
                    <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700', letterSpacing: 1.2 }}>
                      BODYWEIGHT ({bwUnit.toUpperCase()})
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                      <Text style={{ color: C.ink, fontSize: 26, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                        {bwAllLatest ? bwAllLatest.latest : '--'}
                      </Text>
                      {bwAllLatest && bwAllLatest.delta !== null && (
                        <Text
                          style={{
                            color: bwAllLatest.delta === 0 ? C.secondary : C.citron,
                            fontSize: 12,
                            fontWeight: '800',
                            fontVariant: ['tabular-nums'],
                          }}>
                          {bwAllLatest.delta > 0 ? `+${bwAllLatest.delta}` : bwAllLatest.delta} {bwUnit}
                        </Text>
                      )}
                    </View>
                  </View>
                </View>

                <Pressable onPress={() => openMetricDetail('bodyweight')}>
                  <MiniSparkline values={(metricSeriesMap.bodyweight ?? []).map((r) => r.value)} width={82} height={34} />
                </Pressable>
              </View>

              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <View className="min-w-0 flex-1">
                  <Input
                    className="border border-[#303034]"
                    style={{ width: '100%', minWidth: 0 }}
                    keyboardType="decimal-pad"
                    placeholder={
                      bwAllLatest
                        ? `Log weight (${bwAllLatest.latest} ${bwUnit})`
                        : `Log weight (${bwUnit === 'lb' ? '175.0' : '80.0'})`
                    }
                    value={quickBwDraft}
                    onChangeText={setQuickBwDraft}
                  />
                </View>
                <Button onPress={handleQuickBwLog} style={{ backgroundColor: C.citron }}>
                  <Button.Label style={{ color: C.onCitron, fontWeight: '800' }}>Log</Button.Label>
                </Button>
              </View>
            </View>

            {/* Relative Body Area Size Area Chart */}
            <View
              style={{
                backgroundColor: C.surface,
                borderRadius: 20,
                padding: 16,
                borderWidth: 0.75,
                borderColor: C.hairline,
                gap: 12,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <BarChart3 size={16} color={C.citron} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '800', letterSpacing: 0.4 }}>
                      RELATIVE BODY SIZE (%)
                    </Text>
                    <Text style={{ color: C.secondary, fontSize: 11 }}>
                      Normalized area graph · compare up to 4 metrics
                    </Text>
                  </View>
                </View>
              </View>

              <RelativeSizeAreaChart tracks={relativeTracks} height={185} />

              {/* Selectable Metric Chips with Icons */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {relativeMetricsCatalog.map((m) => {
                  const active = relativeSelected.includes(m.id);
                  const hasData = (metricSeriesMap[m.id]?.length ?? 0) > 0;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => toggleRelativeMetric(m.id)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        paddingHorizontal: 9,
                        paddingVertical: 6,
                        borderRadius: 9999,
                        backgroundColor: active ? C.citron : C.raised,
                        borderWidth: active ? 0 : 0.75,
                        borderColor: hasData ? C.hairline : C.hairlineSubtle,
                        opacity: active || hasData ? 1 : 0.7,
                      }}>
                      <MeasurementIcon
                        metricId={m.id}
                        size={12}
                        color={active ? C.onCitron : hasData ? C.citron : C.secondary}
                      />
                      <Text
                        style={{
                          color: active ? C.onCitron : C.text,
                          fontSize: 11,
                          fontWeight: active ? '800' : '600',
                        }}>
                        {m.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* All 15 Metrics Overview Grid */}
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: C.tertiary, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.4 }}>
                  ALL METRICS ({METRICS.length})
                </Text>
                <Text style={{ color: C.secondary, fontSize: 11 }}>Tap any card to log &amp; graph</Text>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {METRICS.map((m) => {
                  const series = metricSeriesMap[m.id] ?? [];
                  const latest = series.length > 0 ? series[series.length - 1] : null;
                  const first = series.length > 1 ? series[0] : null;
                  const delta =
                    latest && first ? Math.round((latest.value - first.value) * 10) / 10 : null;
                  const u = m.unit === 'bw' ? bwUnit : m.unit;

                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => openMetricDetail(m.id)}
                      style={{
                        width: '48.4%',
                        flexGrow: 1,
                        backgroundColor: C.surface,
                        borderRadius: 16,
                        padding: 12,
                        borderWidth: 0.75,
                        borderColor: C.hairline,
                        gap: 8,
                      }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                          <MeasurementIcon metricId={m.id} size={14} color={C.citron} />
                          <Text
                            numberOfLines={1}
                            style={{ color: C.text, fontSize: 12, fontWeight: '700', flexShrink: 1 }}>
                            {m.label}
                          </Text>
                        </View>
                        <ChevronRight size={13} color={C.tertiary} />
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
                        <View style={{ gap: 2 }}>
                          <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                            {latest ? latest.value : '--'}
                            <Text style={{ color: C.secondary, fontSize: 11, fontWeight: '600' }}> {u}</Text>
                          </Text>
                          {delta !== null ? (
                            <Text
                              style={{
                                color: delta >= 0 ? C.citron : C.secondary,
                                fontSize: 10.5,
                                fontWeight: '800',
                                fontVariant: ['tabular-nums'],
                              }}>
                              {delta > 0 ? `+${delta}` : delta} {u}
                            </Text>
                          ) : (
                            <Text style={{ color: C.tertiary, fontSize: 10 }}>
                              {latest ? '1 log' : 'Tap to log'}
                            </Text>
                          )}
                        </View>
                        <MiniSparkline
                          values={series.map((s) => s.value)}
                          width={58}
                          height={26}
                          color={series.length > 0 ? C.citron : C.hairline}
                        />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        )}

        {/* ==================== TAB 2: LOG & DETAIL ==================== */}
        {tab === 'detail' && (
          <View style={{ gap: 16 }}>
            {/* Metric Chips with Icons */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {METRICS.map((m) => {
                const active = selectedMetric === m.id;
                const count = metricSeriesMap[m.id]?.length ?? 0;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      setSelectedMetric(m.id);
                      setValueDraft('');
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 9999,
                      backgroundColor: active ? C.citron : C.surface,
                      borderWidth: active ? 0 : 0.75,
                      borderColor: C.hairline,
                    }}>
                    <MeasurementIcon metricId={m.id} size={13} color={active ? C.onCitron : C.citron} />
                    <Text
                      style={{
                        color: active ? C.onCitron : C.text,
                        fontSize: 11.5,
                        fontWeight: active ? '800' : '600',
                      }}>
                      {m.label}
                      {count > 0 ? ` (${count})` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Quick-Log Card */}
            <View
              style={{
                backgroundColor: C.surface,
                borderRadius: 20,
                padding: 16,
                borderWidth: 1.5,
                borderColor: C.citron,
                gap: 12,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <MeasurementIcon metricId={activeMetric.id} size={17} color={C.citron} />
                  <Text style={{ color: C.ink, fontSize: 14.5, fontWeight: '800' }}>
                    Log {activeMetric.label} ({activeDisplayUnit})
                  </Text>
                </View>
                {activeLatest && (
                  <Text style={{ color: C.ink, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                    {activeLatest.value} {activeDisplayUnit}
                  </Text>
                )}
              </View>

              {(activeDeltaPrev !== null || activeDeltaStart !== null) && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {activeDeltaPrev !== null && (
                    <View style={{ backgroundColor: C.raised, borderRadius: 9999, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <Text style={{ color: activeDeltaPrev >= 0 ? C.citron : C.secondary, fontSize: 11, fontWeight: '700' }}>
                        {activeDeltaPrev > 0 ? `+${activeDeltaPrev}` : activeDeltaPrev} {activeDisplayUnit} vs prev
                      </Text>
                    </View>
                  )}
                  {activeDeltaStart !== null && (
                    <View style={{ backgroundColor: C.raised, borderRadius: 9999, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <Text style={{ color: activeDeltaStart >= 0 ? C.citron : C.secondary, fontSize: 11, fontWeight: '700' }}>
                        {activeDeltaStart > 0 ? `+${activeDeltaStart}` : activeDeltaStart} {activeDisplayUnit} vs start
                      </Text>
                    </View>
                  )}
                </View>
              )}

              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <View className="min-w-0 flex-1">
                  <Input
                    className="border border-[#303034]"
                    style={{ width: '100%', minWidth: 0 }}
                    keyboardType="decimal-pad"
                    placeholder={bwUnit === 'lb' ? activeMetric.placeholderLb : activeMetric.placeholderKg}
                    value={valueDraft}
                    onChangeText={setValueDraft}
                  />
                </View>
                <View style={{ width: 128 }}>
                  <Input
                    className="border border-[#303034] text-center"
                    style={{ width: '100%', minWidth: 0 }}
                    placeholder="YYYY-MM-DD"
                    value={dateDraft}
                    onChangeText={setDateDraft}
                  />
                </View>
                <Button onPress={handleSaveDetail} style={{ backgroundColor: C.citron }}>
                  <Button.Label style={{ color: C.onCitron, fontWeight: '800' }}>Save</Button.Label>
                </Button>
              </View>

              {/* Optional Goal Line Setter (P3-A) */}
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', borderTopWidth: 0.5, borderTopColor: C.hairline, paddingTop: 10 }}>
                <Target size={14} color={C.citron} />
                <View className="min-w-0 flex-1">
                  <Input
                    className="border border-[#303034]"
                    style={{ width: '100%', minWidth: 0 }}
                    keyboardType="decimal-pad"
                    placeholder={activeGoal ? `Goal: ${activeGoal} ${activeDisplayUnit}` : `Set goal (${activeDisplayUnit})`}
                    value={goalDraft}
                    onChangeText={setGoalDraft}
                  />
                </View>
                <Button size="sm" variant="secondary" onPress={handleSaveGoal}>
                  <Button.Label>Set Goal</Button.Label>
                </Button>
                {activeGoal !== null && (
                  <Pressable onPress={() => setMetricGoal(selectedMetric, null)}>
                    <Text style={{ color: C.tertiary, fontSize: 11, fontWeight: '700' }}>Clear</Text>
                  </Pressable>
                )}
              </View>
            </View>

            {/* Full Responsive Area Graph (with optional L/R comparison overlay & Goal Line) */}
            <View
              style={{
                backgroundColor: C.surface,
                borderRadius: 20,
                padding: 16,
                borderWidth: 0.75,
                borderColor: C.hairline,
                gap: 10,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <MeasurementIcon metricId={activeMetric.id} size={15} color={C.citron} />
                  <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '800', letterSpacing: 0.3 }}>
                    {activeMetric.label.toUpperCase()} TREND ({timeframe})
                  </Text>
                </View>
              </View>

              <MetricAreaChart
                points={activeRows.map((r) => ({
                  label: r.label,
                  value: r.value,
                  timestamp: Date.parse(r.recordedAt),
                }))}
                primaryLabel={activeMetric.label}
                comparisonPoints={symmetryData?.comparisonPoints}
                comparisonLabel={
                  symmetryData && symmetryData.comparisonPoints.length > 0
                    ? symmetryData.comparisonLabel
                    : undefined
                }
                goalValue={activeGoal}
                goalLabel={activeGoal ? `Goal ${activeGoal} ${activeDisplayUnit}` : undefined}
                unitLabel={activeDisplayUnit}
                emptyMessage={`Log 1+ ${activeMetric.label} entry to unlock your area graph`}
              />
            </View>

            {/* L/R Symmetry Compare Card for paired limbs */}
            {symmetryData && (
              <View
                style={{
                  backgroundColor: C.surface,
                  borderRadius: 20,
                  padding: 16,
                  borderWidth: 0.75,
                  borderColor: C.hairline,
                  gap: 10,
                }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                    <MeasurementIcon metricId={symmetryData.left} size={15} color={C.citron} />
                    <Text style={{ color: C.ink, fontSize: 13, fontWeight: '800' }}>
                      {symmetryData.label.toUpperCase()} L / R SYMMETRY
                    </Text>
                  </View>
                  {symmetryData.gap && (
                    <View style={{ backgroundColor: C.citronWash, borderRadius: 9999, paddingHorizontal: 9, paddingVertical: 3 }}>
                      <Text style={{ color: C.citron, fontSize: 10.5, fontWeight: '800' }}>
                        {symmetryData.gap.dominant === 'balanced'
                          ? 'BALANCED'
                          : `${symmetryData.gap.dominant.toUpperCase()} +${symmetryData.gap.diff} cm`}
                      </Text>
                    </View>
                  )}
                </View>

                {symmetryData.gap ? (
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1, backgroundColor: C.raised, borderRadius: 14, padding: 12 }}>
                      <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700' }}>LEFT</Text>
                      <Text style={{ color: C.ink, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                        {symmetryData.gap.leftLatest} cm
                      </Text>
                    </View>
                    <View style={{ flex: 1, backgroundColor: C.raised, borderRadius: 14, padding: 12 }}>
                      <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700' }}>RIGHT</Text>
                      <Text style={{ color: C.ink, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                        {symmetryData.gap.rightLatest} cm
                      </Text>
                    </View>
                  </View>
                ) : (
                  <Text style={{ color: C.secondary, fontSize: 12 }}>
                    Log both {symmetryData.label} L and {symmetryData.label} R to compare curves and side dominance.
                  </Text>
                )}
              </View>
            )}

            {/* Recent Logs with Inline Edit & Delete for BOTH Bodyweight & Measurements */}
            {activeRows.length > 0 && (
              <View
                style={{
                  backgroundColor: C.surface,
                  borderRadius: 20,
                  padding: 16,
                  borderWidth: 0.75,
                  borderColor: C.hairline,
                  gap: 6,
                }}>
                <Text style={{ color: C.tertiary, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.3, marginBottom: 4 }}>
                  RECENT LOGS ({activeRows.length})
                </Text>
                {[...activeRows].reverse().slice(0, 15).map((pt) => {
                  const isEditing = editingRow?.id === pt.id;
                  return (
                    <View
                      key={pt.id}
                      style={{
                        borderBottomWidth: 0.5,
                        borderBottomColor: C.hairline,
                        paddingVertical: 9,
                        gap: 8,
                      }}>
                      {isEditing ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <View style={{ flex: 1 }}>
                            <Input
                              className="border border-[#303034]"
                              keyboardType="decimal-pad"
                              value={editingRow.value}
                              onChangeText={(v) => setEditingRow({ ...editingRow, value: v })}
                            />
                          </View>
                          <View style={{ width: 108 }}>
                            <Input
                              className="border border-[#303034] text-center"
                              placeholder="YYYY-MM-DD"
                              value={editingRow.date}
                              onChangeText={(d) => setEditingRow({ ...editingRow, date: d })}
                            />
                          </View>
                          <Button size="sm" onPress={handleSaveEdit} style={{ backgroundColor: C.citron }}>
                            <Button.Label style={{ color: C.onCitron, fontWeight: '800' }}>Save</Button.Label>
                          </Button>
                          <Pressable onPress={() => setEditingRow(null)}>
                            <Text style={{ color: C.tertiary, fontSize: 11, fontWeight: '700' }}>×</Text>
                          </Pressable>
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <MeasurementIcon metricId={activeMetric.id} size={13} color={C.secondary} />
                            <Text style={{ color: C.secondary, fontSize: 12.5 }}>{pt.recordedAt.slice(0, 10)}</Text>
                          </View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <Text style={{ color: C.ink, fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                              {pt.value} {activeDisplayUnit}
                            </Text>
                            <Pressable
                              accessibilityLabel="Edit entry"
                              onPress={() =>
                                setEditingRow({
                                  id: pt.id,
                                  value: String(pt.value),
                                  date: pt.recordedAt.slice(0, 10),
                                })
                              }
                              style={{ padding: 6, borderRadius: 8, backgroundColor: C.raised }}>
                              <Pencil size={12.5} color={C.secondary} />
                            </Pressable>
                            <Pressable
                              accessibilityLabel="Delete entry"
                              onPress={() =>
                                selectedMetric === 'bodyweight'
                                  ? deleteBodyweight(pt.id)
                                  : deleteBodyMeasurement(pt.id)
                              }
                              style={{ padding: 6, borderRadius: 8, backgroundColor: C.raised }}>
                              <Trash2 size={13} color={C.secondary} />
                            </Pressable>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* ==================== TAB 3: BODY AREAS ==================== */}
        {tab === 'areas' && (
          <View style={{ gap: 16 }}>
            {/* 3 Icon-Badged Display Choices */}
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {DISPLAY_MODES.map((dm) => {
                const active = areaDisplayMode === dm.id;
                return (
                  <Pressable
                    key={dm.id}
                    onPress={() => setAreaDisplayMode(dm.id)}
                    style={{
                      flex: 1,
                      backgroundColor: active ? C.citron : C.surface,
                      borderRadius: 14,
                      paddingVertical: 10,
                      paddingHorizontal: 8,
                      borderWidth: active ? 0 : 0.75,
                      borderColor: C.hairline,
                      alignItems: 'center',
                      gap: 5,
                    }}>
                    <DisplayModeIcon mode={dm.id} size={16} color={active ? C.onCitron : C.citron} />
                    <Text
                      numberOfLines={1}
                      style={{
                        color: active ? C.onCitron : C.text,
                        fontSize: 11,
                        fontWeight: '800',
                      }}>
                      {dm.short}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Focused Body Area Graph Card (Hero Card) */}
            <View
              style={{
                backgroundColor: C.surface,
                borderRadius: 20,
                padding: 16,
                borderWidth: 1.5,
                borderColor: C.citron,
                gap: 12,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      backgroundColor: '#151518',
                      borderWidth: 1,
                      borderColor: 'rgba(227,255,31,0.45)',
                      overflow: 'hidden',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <BodyAreaIcon
                      areaId={selectedAreaMeta.id}
                      size={36}
                      color={C.citron}
                      gender={data.profile.sex === 'female' ? 'female' : 'male'}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700', letterSpacing: 1.2 }}>
                      {DISPLAY_MODES.find((d) => d.id === areaDisplayMode)?.label.toUpperCase()} · {timeframe}
                    </Text>
                    <Text style={{ color: C.ink, fontSize: 19, fontWeight: '800' }}>
                      {selectedAreaMeta.label}
                    </Text>
                  </View>
                </View>

                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: C.citron, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                    {areaDisplayMode === 'progression'
                      ? `${selectedAreaStats.progressionPct > 0 ? '+' : ''}${selectedAreaStats.progressionPct}%`
                      : areaDisplayMode === 'volume'
                        ? `${formatCompact(selectedAreaStats.totalVolume)} ${bwUnit}`
                        : `${selectedAreaStats.sessionsPerWeek}×/wk`}
                  </Text>
                  <Text style={{ color: C.secondary, fontSize: 10.5 }}>
                    {selectedAreaStats.sessionCount} sessions
                  </Text>
                </View>
              </View>

              <MetricAreaChart
                points={selectedAreaPoints}
                primaryLabel={selectedAreaMeta.label}
                signed={areaDisplayMode === 'progression'}
                unitLabel={
                  areaDisplayMode === 'progression'
                    ? '%'
                    : areaDisplayMode === 'volume'
                      ? bwUnit
                      : 'hits'
                }
                emptyMessage={`Complete a workout hitting ${selectedAreaMeta.label.toLowerCase()} to unlock its ${areaDisplayMode} graph`}
              />

              {/* Compact 3-stat summary strip inside hero card */}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1, backgroundColor: C.raised, borderRadius: 12, padding: 9, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <DisplayModeIcon mode="progression" size={11} color={C.secondary} />
                    <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700' }}>TOP LOAD</Text>
                  </View>
                  <Text style={{ color: C.ink, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                    {selectedAreaStats.latestTopLoad > 0 ? `${selectedAreaStats.latestTopLoad} ${bwUnit}` : '--'}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: C.raised, borderRadius: 12, padding: 9, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <DisplayModeIcon mode="volume" size={11} color={C.secondary} />
                    <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700' }}>VOLUME</Text>
                  </View>
                  <Text style={{ color: C.ink, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                    {selectedAreaStats.totalVolume > 0 ? `${formatCompact(selectedAreaStats.totalVolume)} ${bwUnit}` : '--'}
                  </Text>
                </View>
                <View style={{ flex: 1, backgroundColor: C.raised, borderRadius: 12, padding: 9, gap: 3 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <DisplayModeIcon mode="frequency" size={11} color={C.secondary} />
                    <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700' }}>FREQ</Text>
                  </View>
                  <Text style={{ color: C.ink, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                    {selectedAreaStats.sessionsPerWeek}×/wk
                  </Text>
                </View>
              </View>
            </View>

            {/* All 11 Body Areas Ranked List */}
            <View
              style={{
                backgroundColor: C.surface,
                borderRadius: 20,
                padding: 16,
                borderWidth: 0.75,
                borderColor: C.hairline,
                gap: 10,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: C.tertiary, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.3 }}>
                  ALL BODY AREAS ({BODY_AREAS.length})
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <DisplayModeIcon mode={areaDisplayMode} size={12} color={C.citron} />
                  <Text style={{ color: C.secondary, fontSize: 11 }}>
                    {DISPLAY_MODES.find((d) => d.id === areaDisplayMode)?.label}
                  </Text>
                </View>
              </View>

              {rankedAreas.map(({ meta, stats }) => {
                const isSelected = meta.id === selectedAreaId;
                const rawVal =
                  areaDisplayMode === 'progression'
                    ? Math.abs(stats.progressionPct)
                    : areaDisplayMode === 'volume'
                      ? stats.totalVolume
                      : stats.sessionCount;
                const fillPct = rawVal > 0 ? Math.max(6, Math.min(100, (rawVal / maxAreaMetric) * 100)) : 0;

                const readout =
                  areaDisplayMode === 'progression'
                    ? `${stats.progressionPct > 0 ? '+' : ''}${stats.progressionPct}%`
                    : areaDisplayMode === 'volume'
                      ? `${formatCompact(stats.totalVolume)} ${bwUnit}`
                      : `${stats.sessionsPerWeek}×/wk (${stats.sessionCount})`;

                return (
                  <Pressable
                    key={meta.id}
                    onPress={() => setSelectedAreaId(meta.id)}
                    style={{
                      backgroundColor: isSelected ? C.raised : 'transparent',
                      borderRadius: 14,
                      padding: 10,
                      borderWidth: isSelected ? 1 : 0.5,
                      borderColor: isSelected ? C.citron : C.hairline,
                      gap: 7,
                    }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
                        <View
                          style={{
                            width: 36,
                            height: 36,
                            borderRadius: 10,
                            backgroundColor: isSelected ? '#151518' : C.raised,
                            borderWidth: isSelected ? 1 : 0.5,
                            borderColor: isSelected ? C.citron : C.hairline,
                            overflow: 'hidden',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          <BodyAreaIcon
                            areaId={meta.id}
                            size={30}
                            color={C.citron}
                            gender={data.profile.sex === 'female' ? 'female' : 'male'}
                          />
                        </View>
                        <View>
                          <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '700' }}>{meta.label}</Text>
                          <Text style={{ color: C.tertiary, fontSize: 10.5 }}>
                            {stats.sessionCount} {stats.sessionCount === 1 ? 'session' : 'sessions'}
                            {stats.latestTopLoad > 0 ? ` · top ${stats.latestTopLoad} ${bwUnit}` : ''}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={{
                          color: isSelected ? C.citron : rawVal > 0 ? C.ink : C.tertiary,
                          fontSize: 13.5,
                          fontWeight: '800',
                          fontVariant: ['tabular-nums'],
                        }}>
                        {readout}
                      </Text>
                    </View>

                    <View style={{ height: 5, borderRadius: 9999, backgroundColor: C.canvas, overflow: 'hidden' }}>
                      <View
                        style={{
                          width: `${fillPct}%`,
                          height: '100%',
                          borderRadius: 9999,
                          backgroundColor: isSelected ? C.citron : stats.progressionPct < 0 && areaDisplayMode === 'progression' ? C.secondary : C.citron,
                          opacity: isSelected ? 1 : 0.72,
                        }}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
