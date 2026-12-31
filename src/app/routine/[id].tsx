import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Chip, Input } from 'heroui-native';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  Copy,
  Link2,
  Play,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { ExercisePickerModal } from '@/components/logger/ExercisePickerModal';
import { fromGrams, toGrams } from '@/engines/calc';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew, type RoutineExerciseItem } from '@/store/sinewStore';
import type { GoalTag, ProgressionParams, WeightUnit } from '@/types/domain';

const GOAL_TAGS: GoalTag[] = ['strength', 'hypertrophy', 'hybrid', 'longevity', 'tendon_armor', 'home'];

function describeRulePlainEnglish(params: ProgressionParams, unit: WeightUnit): string {
  switch (params.engine) {
    case 'none':
      return 'Manual progression — no automatic weight/rep proposals.';
    case 'linear':
      return `Add +${fromGrams(params.incrementG, unit, 1)} ${unit} when all ${params.minSetsRequired} sets hit target. Deload ${Math.round(params.deloadPct * 100)}% after ${params.failThreshold} misses.`;
    case 'double_classic':
      return `Climb ${params.repMin}–${params.repMax} reps on all sets, then add +${fromGrams(params.incrementG, unit, 1)} ${unit}. Deload ${Math.round(params.deloadPct * 100)}% after ${params.stallLimit} stalls.`;
    case 'double_dynamic':
      return `Per-set progression: bump any set hitting ${params.repMax} reps by +${fromGrams(params.incrementG, unit, 1)} ${unit} (${params.mode.replace('_', ' ')}).`;
    case 'triple':
      return `Climb ${params.repMin}–${params.repMax} reps, then add sets ${params.setsMin}→${params.setsMax}, then +${fromGrams(params.incrementG, unit, 1)} ${unit}.`;
    case 'reps_sum':
      return `Add +${fromGrams(params.incrementG, unit, 1)} ${unit} once total working reps reach ≥${params.totalRepsThreshold}.`;
    case 'stage_gzclp':
      return `GZCLP ${params.tier}: +${fromGrams(params.incrementG, unit, 1)} ${unit} per success; reset to ${Math.round(params.resetPct * 100)}% on final stage miss.`;
    case 'wave_531':
      return `5/3/1 cycle: TM ${fromGrams(params.trainingMaxG, unit, 1)} ${unit}, +${fromGrams(params.stepG, unit, 1)} ${unit} if Wk3 AMRAP ≥${params.minWeek3AmrapReps}.`;
    case 'rpe_autoreg':
      return `Target RPE ${params.targetRpe}: +${fromGrams(params.incrementG, unit, 1)} ${unit} if e1RM exceeds by ${Math.round(params.bumpThresholdPct * 100)}%, pullback ${Math.round(params.pullbackPct * 100)}% if overshot.`;
    case 'apre':
      return `APRE ${params.mode.toUpperCase()} autoregulation: scales next session by ±${fromGrams(params.stepG, unit, 1)} ${unit} based on AMRAP reps.`;
    case 'tendon_iso_eccentric':
      return `Hold ${params.holdMinSec}–${params.holdMaxSec}s (+${params.holdStepSec}s/step), then +${fromGrams(params.loadStepG, unit, 1)} ${unit}. Requires 24h pain ≤${params.painGreenMax}; deload ${Math.round(params.redDeloadPct * 100)}% if ≥${params.painRedMin}.`;
  }
}

export default function RoutineEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const {
    data,
    exerciseMap,
    rules,
    duplicateRoutine,
    updateRoutine,
    addExerciseToRoutine,
    addMultipleExercisesToRoutine,
    removeExerciseFromRoutine,
    reorderRoutineExercise,
    updateRoutineExercise,
    toggleRoutineSupersetLink,
    startWorkout,
  } = useSinew();

  const tokens = useSyncUniwindTheme(data.profile.themeMode);
  const unit = data.profile.preferredUnit;
  const routine = data.routines.find((r) => r.id === id) ?? null;

  const [pickerOpen, setPickerOpen] = useState(false);
  const [expandedRuleId, setExpandedRuleId] = useState<string | null>(null);

  const ruleMap = useMemo(() => new Map(rules.map((r) => [r.id, r])), [rules]);

  if (!routine) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text className="text-lg font-bold text-foreground">Routine not found</Text>
        <Button className="mt-4" onPress={() => router.back()}>
          <Button.Label>Back</Button.Label>
        </Button>
      </SafeAreaView>
    );
  }

  const readOnly = routine.isSystem;

  const handleCustomizeCopy = () => {
    const copy = duplicateRoutine(routine.id);
    if (copy) {
      router.replace(`/routine/${copy.id}`);
    }
  };

  const handleStart = () => {
    startWorkout(routine.id);
    router.push('/workout/active');
  };

  const getEffectiveParams = (re: RoutineExerciseItem): ProgressionParams => {
    return re.customRuleParams ?? ruleMap.get(re.ruleId)?.params ?? { engine: 'none' };
  };

  const patchRuleParam = (re: RoutineExerciseItem, patch: Record<string, unknown>) => {
    const cur = getEffectiveParams(re);
    updateRoutineExercise(routine.id, re.id, {
      customRuleParams: { ...cur, ...patch } as ProgressionParams,
    });
  };

  // Build circuit labels (A1, A2, B1, ...)
  const groupLabels = (() => {
    const order: string[] = [];
    const counts: Record<string, number> = {};
    const out: Record<string, string> = {};
    for (const re of routine.exercises) {
      if (!re.supersetGroupId) continue;
      if (!order.includes(re.supersetGroupId)) order.push(re.supersetGroupId);
      const letter = String.fromCharCode(65 + (order.indexOf(re.supersetGroupId) % 26));
      counts[re.supersetGroupId] = (counts[re.supersetGroupId] ?? 0) + 1;
      out[re.id] = `${letter}${counts[re.supersetGroupId]}`;
    }
    return out;
  })();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 14 }}>
        {/* Header */}
        <View className="flex-row items-center justify-between gap-2">
          <Pressable onPress={() => router.back()} className="rounded-full bg-surface-secondary p-2">
            <ChevronLeft size={20} color={tokens.icon} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-lg font-extrabold text-foreground" numberOfLines={1}>
              {routine.name}
            </Text>
            <Text className="text-xs text-muted">
              {routine.exercises.length} exercises · {readOnly ? 'System Template' : 'Custom Routine'}
            </Text>
          </View>
          <Button size="sm" onPress={handleStart}>
            <Play size={13} color="#0C0C0D" />
                    <Button.Label>Start</Button.Label>
          </Button>
        </View>

        {/* Live Volume & Tendon Preview Strip */}
        <View className="flex-row flex-wrap gap-1.5">
          <Chip size="sm" variant="secondary">
            <Chip.Label className="text-[10px]">
              {routine.exercises.reduce((a, e) => a + e.targetSets, 0)} hard sets
            </Chip.Label>
          </Chip>
          <Chip size="sm" variant="secondary">
            <Chip.Label className="text-[10px]">~{routine.estimatedMinutes} min</Chip.Label>
          </Chip>
          {(() => {
            const counts = new Map<string, number>();
            for (const re of routine.exercises) {
              const ex = exerciseMap.get(re.exerciseId);
              const tId = ex?.tendonWeights[0]?.tendonId;
              if (tId) counts.set(tId, (counts.get(tId) ?? 0) + re.targetSets);
            }
            return Array.from(counts.entries())
              .sort((a, b) => b[1] - a[1])
              .slice(0, 2)
              .map(([tid, sets]) => (
                <Chip key={tid} size="sm" variant="soft" color="accent">
                  <Chip.Label className="text-[10px] capitalize">
                    {tid.replace(/_/g, ' ')} ({sets}s)
                  </Chip.Label>
                </Chip>
              ));
          })()}
        </View>

        {/* System Guard Banner */}
        {readOnly && (
          <Card className="flex-row items-center justify-between gap-3 border border-[#E3FF1F]/50 p-4">
            <View className="flex-1">
              <Text className="text-sm font-bold text-foreground">System Routine (Read-Only)</Text>
              <Text className="text-xs text-muted">
                Clone a personal copy to reorder exercises, link circuits, or tweak progression rules.
              </Text>
            </View>
            <Button size="sm" variant="secondary" onPress={handleCustomizeCopy}>
              <Copy size={13} color={tokens.accent} />
              <Button.Label>Customize</Button.Label>
            </Button>
          </Card>
        )}

        {/* Routine Metadata */}
        {!readOnly && (
          <Card className="gap-3 p-4">
            <View>
              <Text className="mb-1 text-xs font-bold uppercase text-muted">Routine Name</Text>
              <Input
                value={routine.name}
                onChangeText={(txt) => updateRoutine(routine.id, { name: txt })}
                placeholder="Push A"
              />
            </View>
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Text className="mb-1 text-xs font-bold uppercase text-muted">Folder</Text>
                <Input
                  value={routine.folder ?? ''}
                  onChangeText={(txt) => updateRoutine(routine.id, { folder: txt || null })}
                  placeholder="Core Splits"
                />
              </View>
              <View className="w-24">
                <Text className="mb-1 text-xs font-bold uppercase text-muted">Est. Min</Text>
                <Input
                  keyboardType="number-pad"
                  value={String(routine.estimatedMinutes)}
                  onChangeText={(txt) => {
                    const n = Number(txt);
                    if (Number.isFinite(n) && n > 0) updateRoutine(routine.id, { estimatedMinutes: Math.round(n) });
                  }}
                />
              </View>
            </View>
            <View>
              <Text className="mb-1.5 text-xs font-bold uppercase text-muted">Goal Tag</Text>
              <View className="flex-row flex-wrap gap-1.5">
                {GOAL_TAGS.map((g) => (
                  <Chip
                    key={g}
                    size="sm"
                    variant={routine.goalTag === g ? 'primary' : 'secondary'}
                    onPress={() => updateRoutine(routine.id, { goalTag: g })}>
                    <Chip.Label className="capitalize">{g.replace('_', ' ')}</Chip.Label>
                  </Chip>
                ))}
              </View>
            </View>
          </Card>
        )}

        {/* Exercise Cards */}
        <View className="gap-3">
          {routine.exercises.map((re, idx) => {
            const ex = exerciseMap.get(re.exerciseId);
            const params = getEffectiveParams(re);
            const isExpanded = expandedRuleId === re.id;
            const circuitLabel = groupLabels[re.id];

            return (
              <Card
                key={re.id}
                className={`p-4 ${circuitLabel ? 'border-l-4 border-l-[#E3FF1F]' : ''}`}>
                <View className="flex-row items-start justify-between gap-2">
                  <View className="flex-1">
                    <View className="flex-row flex-wrap items-center gap-1.5">
                      {circuitLabel && (
                        <Chip size="sm" variant="soft" color="accent">
                          <Chip.Label className="text-[10px] font-bold">{circuitLabel}</Chip.Label>
                        </Chip>
                      )}
                      <Text className="text-base font-bold text-foreground">
                        {ex?.name ?? re.exerciseId}
                      </Text>
                    </View>
                    <Text className="mt-0.5 text-xs text-muted">
                      {re.targetSets} sets ·{' '}
                      {re.targetDurationSec
                        ? `${re.targetDurationSec}s hold`
                        : `${re.targetRepMin ?? 8}–${re.targetRepMax ?? 12} reps`}{' '}
                      · Rest {re.restSec}s
                      {re.tempo ? ` · ${re.tempo}` : ''}
                    </Text>
                  </View>

                  {!readOnly && (
                    <View className="flex-row items-center gap-1">
                      <Pressable
                        onPress={() => reorderRoutineExercise(routine.id, re.id, 'up')}
                        disabled={idx === 0}
                        className="rounded-lg bg-surface-secondary p-1.5">
                        <ArrowUp size={14} color={idx === 0 ? '#505056' : tokens.icon} />
                      </Pressable>
                      <Pressable
                        onPress={() => reorderRoutineExercise(routine.id, re.id, 'down')}
                        disabled={idx === routine.exercises.length - 1}
                        className="rounded-lg bg-surface-secondary p-1.5">
                        <ArrowDown size={14} color={idx === routine.exercises.length - 1 ? '#505056' : tokens.icon} />
                      </Pressable>
                      {idx < routine.exercises.length - 1 && (
                        <Pressable
                          onPress={() => toggleRoutineSupersetLink(routine.id, re.id)}
                          className="rounded-lg bg-surface-secondary p-1.5">
                          <Link2 size={14} color={re.supersetGroupId ? '#E3FF1F' : tokens.muted} />
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => removeExerciseFromRoutine(routine.id, re.id)}
                        className="rounded-lg bg-surface-secondary p-1.5">
                        <Trash2 size={14} color="#A9A9AF" />
                      </Pressable>
                    </View>
                  )}
                </View>

                {/* Plain-English Progression Rule Preview */}
                <Pressable
                  onPress={() => setExpandedRuleId(isExpanded ? null : re.id)}
                  className="mt-2.5 flex-row items-start justify-between gap-2 rounded-xl bg-surface-secondary px-3 py-2">
                  <View className="flex-1">
                    <Text className="text-[11px] font-bold text-[#E3FF1F]">
                      Rule: {ruleMap.get(re.ruleId)?.name ?? re.ruleId}
                      {re.customRuleParams ? ' (Custom)' : ''}
                    </Text>
                    <Text className="mt-0.5 text-[11px] leading-4 text-muted">
                      {describeRulePlainEnglish(params, unit)}
                    </Text>
                  </View>
                  <SlidersHorizontal size={14} color={tokens.muted} />
                </Pressable>

                {/* Expandable Set / Target / Rule Editor */}
                {isExpanded && !readOnly && (
                  <View className="mt-3 gap-3 border-t border-[#303034] pt-3">
                    <View className="flex-row gap-2">
                      <View className="min-w-0 flex-1">
                        <Text className="mb-1 text-[10px] font-bold uppercase text-muted">Sets</Text>
                        <Input
                          className="border border-[#303034] text-center"
                          style={{ width: '100%', minWidth: 0, paddingHorizontal: 4 }}
                          keyboardType="number-pad"
                          value={String(re.targetSets)}
                          onChangeText={(txt) => {
                            const n = Number(txt);
                            if (Number.isFinite(n) && n >= 1 && n <= 15) {
                              updateRoutineExercise(routine.id, re.id, { targetSets: Math.round(n) });
                            }
                          }}
                        />
                      </View>
                      <View className="min-w-0 flex-1">
                        <Text className="mb-1 text-[10px] font-bold uppercase text-muted">Rep Min</Text>
                        <Input
                          className="border border-[#303034] text-center"
                          style={{ width: '100%', minWidth: 0, paddingHorizontal: 4 }}
                          keyboardType="number-pad"
                          value={re.targetRepMin ? String(re.targetRepMin) : ''}
                          onChangeText={(txt) => {
                            const n = Number(txt);
                            updateRoutineExercise(routine.id, re.id, {
                              targetRepMin: Number.isFinite(n) && n > 0 ? Math.round(n) : null,
                            });
                          }}
                        />
                      </View>
                      <View className="min-w-0 flex-1">
                        <Text className="mb-1 text-[10px] font-bold uppercase text-muted">Rep Max</Text>
                        <Input
                          className="border border-[#303034] text-center"
                          style={{ width: '100%', minWidth: 0, paddingHorizontal: 4 }}
                          keyboardType="number-pad"
                          value={re.targetRepMax ? String(re.targetRepMax) : ''}
                          onChangeText={(txt) => {
                            const n = Number(txt);
                            updateRoutineExercise(routine.id, re.id, {
                              targetRepMax: Number.isFinite(n) && n > 0 ? Math.round(n) : null,
                            });
                          }}
                        />
                      </View>
                      <View className="min-w-0 flex-1">
                        <Text className="mb-1 text-[10px] font-bold uppercase text-muted">Rest (s)</Text>
                        <Input
                          className="border border-[#303034] text-center"
                          style={{ width: '100%', minWidth: 0, paddingHorizontal: 4 }}
                          keyboardType="number-pad"
                          value={String(re.restSec)}
                          onChangeText={(txt) => {
                            const n = Number(txt);
                            if (Number.isFinite(n) && n >= 10 && n <= 600) {
                              updateRoutineExercise(routine.id, re.id, { restSec: Math.round(n) });
                            }
                          }}
                        />
                      </View>
                    </View>

                    <View className="flex-row gap-2">
                      <View className="min-w-0 flex-1">
                        <Text className="mb-1 text-[10px] font-bold uppercase text-muted">Tempo</Text>
                        <Input
                          className="border border-[#303034]"
                          style={{ width: '100%', minWidth: 0 }}
                          placeholder="3-1-1-0"
                          value={re.tempo ?? ''}
                          onChangeText={(txt) => updateRoutineExercise(routine.id, re.id, { tempo: txt || null })}
                        />
                      </View>
                      <View className="min-w-0 flex-1">
                        <Text className="mb-1 text-[10px] font-bold uppercase text-muted">Hold Sec (Iso)</Text>
                        <Input
                          className="border border-[#303034]"
                          style={{ width: '100%', minWidth: 0 }}
                          keyboardType="number-pad"
                          placeholder="30"
                          value={re.targetDurationSec ? String(re.targetDurationSec) : ''}
                          onChangeText={(txt) => {
                            const n = Number(txt);
                            updateRoutineExercise(routine.id, re.id, {
                              targetDurationSec: Number.isFinite(n) && n > 0 ? Math.round(n) : null,
                            });
                          }}
                        />
                      </View>
                    </View>

                    <View>
                      <Text className="mb-1 text-[10px] font-bold uppercase text-muted">Routine Cue / Notes</Text>
                      <Input
                        placeholder="Controlled eccentric, pause at bottom..."
                        value={re.notes}
                        onChangeText={(txt) => updateRoutineExercise(routine.id, re.id, { notes: txt })}
                      />
                    </View>

                    {/* Progression Rule Selector (all 13 seeded rules) */}
                    <View>
                      <Text className="mb-1.5 text-[10px] font-bold uppercase text-muted">Progression Rule</Text>
                      <View className="flex-row flex-wrap gap-1.5">
                        {rules.map((r) => (
                          <Chip
                            key={r.id}
                            size="sm"
                            variant={re.ruleId === r.id ? 'primary' : 'secondary'}
                            onPress={() =>
                              updateRoutineExercise(routine.id, re.id, {
                                ruleId: r.id,
                                customRuleParams: undefined,
                              })
                            }>
                            <Chip.Label className="text-[10px]">
                              {r.name.replace('Progression ', '').replace('Standard ', '')}
                            </Chip.Label>
                          </Chip>
                        ))}
                      </View>
                    </View>

                    {/* Full non-blackboxed numeric parameter overrides across all 10 engines */}
                    <View className="flex-row flex-wrap gap-2">
                      {'incrementG' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Step ({unit})</Text>
                          <Input
                            className="h-8 border border-[#303034] text-center text-xs"
                            style={{ width: '100%', minWidth: 0 }}
                            keyboardType="decimal-pad"
                            value={String(fromGrams(params.incrementG, unit, 1))}
                            onChangeText={(txt) => {
                              const n = Number(txt);
                              if (Number.isFinite(n) && n > 0) patchRuleParam(re, { incrementG: toGrams(n, unit) });
                            }}
                          />
                        </View>
                      )}
                      {'stepG' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Wave/APRE Step ({unit})</Text>
                          <Input
                            className="h-8 border border-[#303034] text-center text-xs"
                            style={{ width: '100%', minWidth: 0 }}
                            keyboardType="decimal-pad"
                            value={String(fromGrams(params.stepG, unit, 1))}
                            onChangeText={(txt) => {
                              const n = Number(txt);
                              if (Number.isFinite(n) && n > 0) patchRuleParam(re, { stepG: toGrams(n, unit) });
                            }}
                          />
                        </View>
                      )}
                      {'trainingMaxG' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Training Max ({unit})</Text>
                          <Input
                            className="h-8 border border-[#303034] text-center text-xs"
                            style={{ width: '100%', minWidth: 0 }}
                            keyboardType="decimal-pad"
                            value={String(fromGrams(params.trainingMaxG, unit, 1))}
                            onChangeText={(txt) => {
                              const n = Number(txt);
                              if (Number.isFinite(n) && n > 0) patchRuleParam(re, { trainingMaxG: toGrams(n, unit) });
                            }}
                          />
                        </View>
                      )}
                      {'deloadPct' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Deload (%)</Text>
                          <Input
                            className="h-8 border border-[#303034] text-center text-xs"
                            style={{ width: '100%', minWidth: 0 }}
                            keyboardType="number-pad"
                            value={String(Math.round(params.deloadPct * 100))}
                            onChangeText={(txt) => {
                              const n = Number(txt);
                              if (Number.isFinite(n) && n >= 1 && n <= 40) patchRuleParam(re, { deloadPct: n / 100 });
                            }}
                          />
                        </View>
                      )}
                      {'failThreshold' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Misses Before Deload</Text>
                          <Input
                            className="h-8 border border-[#303034] text-center text-xs"
                            style={{ width: '100%', minWidth: 0 }}
                            keyboardType="number-pad"
                            value={String(params.failThreshold)}
                            onChangeText={(txt) => {
                              const n = Number(txt);
                              if (Number.isFinite(n) && n >= 1 && n <= 10) patchRuleParam(re, { failThreshold: Math.round(n) });
                            }}
                          />
                        </View>
                      )}
                      {'stallLimit' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Stall Limit</Text>
                          <Input
                            className="h-8 border border-[#303034] text-center text-xs"
                            style={{ width: '100%', minWidth: 0 }}
                            keyboardType="number-pad"
                            value={String(params.stallLimit)}
                            onChangeText={(txt) => {
                              const n = Number(txt);
                              if (Number.isFinite(n) && n >= 1 && n <= 10) patchRuleParam(re, { stallLimit: Math.round(n) });
                            }}
                          />
                        </View>
                      )}
                      {'setsMin' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Sets Min → Max</Text>
                          <View className="flex-row gap-1">
                            <Input
                              className="h-8 flex-1 border border-[#303034] text-center text-xs"
                              style={{ width: '100%', minWidth: 0 }}
                              keyboardType="number-pad"
                              value={String(params.setsMin)}
                              onChangeText={(txt) => {
                                const n = Number(txt);
                                if (Number.isFinite(n) && n >= 1 && n <= 10) patchRuleParam(re, { setsMin: Math.round(n) });
                              }}
                            />
                            <Input
                              className="h-8 flex-1 border border-[#303034] text-center text-xs"
                              style={{ width: '100%', minWidth: 0 }}
                              keyboardType="number-pad"
                              value={String(params.setsMax)}
                              onChangeText={(txt) => {
                                const n = Number(txt);
                                if (Number.isFinite(n) && n >= 1 && n <= 12) patchRuleParam(re, { setsMax: Math.round(n) });
                              }}
                            />
                          </View>
                        </View>
                      )}
                      {'totalRepsThreshold' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Total Reps Goal</Text>
                          <Input
                            className="h-8 border border-[#303034] text-center text-xs"
                            style={{ width: '100%', minWidth: 0 }}
                            keyboardType="number-pad"
                            value={String(params.totalRepsThreshold)}
                            onChangeText={(txt) => {
                              const n = Number(txt);
                              if (Number.isFinite(n) && n >= 5 && n <= 150) patchRuleParam(re, { totalRepsThreshold: Math.round(n) });
                            }}
                          />
                        </View>
                      )}
                      {'targetRpe' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Target RPE</Text>
                          <Input
                            className="h-8 border border-[#303034] text-center text-xs"
                            style={{ width: '100%', minWidth: 0 }}
                            keyboardType="decimal-pad"
                            value={String(params.targetRpe)}
                            onChangeText={(txt) => {
                              const n = Number(txt);
                              if (Number.isFinite(n) && n >= 5 && n <= 10) patchRuleParam(re, { targetRpe: n });
                            }}
                          />
                        </View>
                      )}
                      {'painGreenMax' in params && (
                        <View className="w-[47%]">
                          <Text className="mb-0.5 text-[10px] font-bold text-muted">Green Pain ≤ / Red ≥</Text>
                          <View className="flex-row gap-1">
                            <Input
                              className="h-8 flex-1 border border-[#303034] text-center text-xs"
                              style={{ width: '100%', minWidth: 0 }}
                              keyboardType="number-pad"
                              value={String(params.painGreenMax)}
                              onChangeText={(txt) => {
                                const n = Number(txt);
                                if (Number.isFinite(n) && n >= 0 && n <= 5) patchRuleParam(re, { painGreenMax: Math.round(n) });
                              }}
                            />
                            <Input
                              className="h-8 flex-1 border border-[#303034] text-center text-xs"
                              style={{ width: '100%', minWidth: 0 }}
                              keyboardType="number-pad"
                              value={String(params.painRedMin)}
                              onChangeText={(txt) => {
                                const n = Number(txt);
                                if (Number.isFinite(n) && n >= 3 && n <= 10) patchRuleParam(re, { painRedMin: Math.round(n) });
                              }}
                            />
                          </View>
                        </View>
                      )}
                    </View>
                  </View>
                )}
              </Card>
            );
          })}
        </View>

        {!readOnly && (
          <Button variant="secondary" onPress={() => setPickerOpen(true)}>
            <Plus size={16} color={tokens.accent} />
            <Button.Label>Add Exercises to Routine</Button.Label>
          </Button>
        )}
      </ScrollView>

      <ExercisePickerModal
        visible={pickerOpen}
        title="Add Exercises"
        multiSelect
        onClose={() => setPickerOpen(false)}
        onSelect={(ex) => addExerciseToRoutine(routine.id, ex.id)}
        onSelectMultiple={(exs) => addMultipleExercisesToRoutine(routine.id, exs.map((e) => e.id))}
      />
    </SafeAreaView>
  );
}
