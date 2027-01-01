import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { Button, Card, Chip, Input } from 'heroui-native';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Calculator,
  Check,
  Copy,
  Flame,
  Gauge,
  Keyboard,
  Link2,
  MoreHorizontal,
  Pause,
  Pin,
  Play,
  Plus,
  RotateCcw,
  Timer,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { AcwrDot } from '@/components/bodygraph/RankBadges';
import { CitronCapsuleButton, CitronCard, CitronEyebrow } from '@/components/citron/CitronPrimitives';
import { ExerciseMediaPlayer } from '@/components/common/ExerciseMediaPlayer';
import { UndoSnackbar } from '@/components/common/UndoSnackbar';
import { ExercisePickerModal } from '@/components/logger/ExercisePickerModal';
import { GymNumericKeypad, type KeypadTarget } from '@/components/logger/GymNumericKeypad';
import { PlateCalcModal } from '@/components/logger/PlateCalcModal';
import { getSetDisplayBadge, SET_TYPE_MAP, SET_TYPES } from '@/constants/setTypes';
import { TENDON_MAP } from '@/data/catalog';
import { computeE1rmGrams, formatWeight, fromGrams, toGrams } from '@/engines/calc';
import { evaluateTendonWarning } from '@/engines/tendon';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { triggerCueHaptic } from '@/services/timerService';
import { useSinew } from '@/store/sinewStore';
import type { Exercise, LoggedSet, SetType, Side } from '@/types/domain';

function KeepAwakeGuard() {
  useKeepAwake();
  return null;
}

const CIRCUIT_COLORS = ['#E3FF1F', '#A9A9AF', '#A9A9AF', '#E3FF1F'];

export default function ActiveWorkoutScreen() {
  const router = useRouter();
  const {
    data,
    exerciseMap,
    exerciseRanks,
    areaRanks,
    restTimer,
    restSecondsLeft,
    adjustRestTimer,
    stopRestTimer,
    togglePauseWorkout,
    addExerciseToActive,
    addMultipleExercisesToActive,
    reorderActiveExercise,
    toggleActiveSupersetLink,
    duplicateExerciseInActive,
    removeExerciseFromActive,
    fillDownActiveSet,
    updateActiveSessionMeta,
    swapExerciseInActive,
    addSetToActive,
    applyWarmupsToActive,
    updateActiveSet,
    removeActiveSet,
    restoreSetToActive,
    toggleSetComplete,
    setExercisePref,
    updateProfile,
    getLastPerformanceForExercise,
    discardActiveWorkout,
    finishActiveWorkout,
  } = useSinew();

  const tokens = useSyncUniwindTheme(data.profile.themeMode);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const cardOffsetsRef = useRef<Record<string, number>>({});

  const [pickerOpen, setPickerOpen] = useState(false);
  const [swapTarget, setSwapTarget] = useState<string | null>(null);
  const [pendingSwapEx, setPendingSwapEx] = useState<Exercise | null>(null);
  const [plateTarget, setPlateTarget] = useState<{ weightG: number; barWeightG: number | null } | null>(null);
  const [editingNoteExId, setEditingNoteExId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [expandedFeelSetId, setExpandedFeelSetId] = useState<string | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [keypadTarget, setKeypadTarget] = useState<KeypadTarget | null>(null);
  const [demoExercise, setDemoExercise] = useState<Exercise | null>(null);
  const [livePrToast, setLivePrToast] = useState<string | null>(null);
  const [setTypePicker, setSetTypePicker] = useState<{ seId: string; setId: string; current: SetType } | null>(null);
  const [menuSeId, setMenuSeId] = useState<string | null>(null);
  const [metaModalOpen, setMetaModalOpen] = useState(false);
  const [metaNameDraft, setMetaNameDraft] = useState('');
  const [metaNotesDraft, setMetaNotesDraft] = useState('');

  // Inline isometric hold countdown timer (for timed tendon holds)
  const [holdTimer, setHoldTimer] = useState<{
    seId: string;
    setId: string;
    targetSec: number;
    remainingSec: number;
    running: boolean;
  } | null>(null);

  useEffect(() => {
    if (!holdTimer || !holdTimer.running) return;
    const id = setInterval(() => {
      setHoldTimer((prev) => {
        if (!prev || !prev.running) return prev;
        const next = prev.remainingSec - 1;
        if (next <= 0) {
          triggerCueHaptic('complete', data.profile.timerFeedback);
          updateActiveSet(prev.seId, prev.setId, { durationSec: prev.targetSec });
          return { ...prev, remainingSec: 0, running: false };
        }
        return { ...prev, remainingSec: next };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [holdTimer?.running, data.profile.timerFeedback, updateActiveSet]);

  // 5-second Undo state for deleted sets
  const [undoInfo, setUndoInfo] = useState<{ seId: string; set: LoggedSet; label: string } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const session = data.activeSession;
  if (!session) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text className="text-lg font-bold text-foreground">No active workout</Text>
        <Button className="mt-4" onPress={() => router.back()}>
          <Button.Label>Go Back</Button.Label>
        </Button>
      </SafeAreaView>
    );
  }

  const handleFinish = () => {
    const id = finishActiveWorkout();
    if (id) {
      router.replace(`/workout/review/${id}`);
    } else {
      router.back();
    }
  };

  const handleDiscard = () => {
    discardActiveWorkout();
    router.back();
  };

  const handleDeleteSet = (seId: string, setId: string, label: string) => {
    const removed = removeActiveSet(seId, setId);
    if (!removed) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoInfo({ seId, set: removed, label });
    undoTimerRef.current = setTimeout(() => setUndoInfo(null), 5000);
  };

  const handleUndoDelete = () => {
    if (!undoInfo) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    restoreSetToActive(undoInfo.seId, undoInfo.set);
    setUndoInfo(null);
  };

  const handleSelectPickerExercise = (ex: Exercise) => {
    if (swapTarget) {
      setPendingSwapEx(ex);
    } else {
      addExerciseToActive(ex.id);
    }
  };

  const confirmSwap = (scope: 'today_only' | 'update_routine') => {
    if (swapTarget && pendingSwapEx) {
      swapExerciseInActive(swapTarget, pendingSwapEx.id, scope);
    }
    setSwapTarget(null);
    setPendingSwapEx(null);
  };

  const startOrToggleHold = (seId: string, setId: string, targetSec: number) => {
    const safeTarget = Math.max(5, Math.round(targetSec || 30));
    setHoldTimer((prev) => {
      if (prev && prev.setId === setId) {
        return {
          ...prev,
          running: !prev.running,
          remainingSec: prev.remainingSec <= 0 ? safeTarget : prev.remainingSec,
        };
      }
      return { seId, setId, targetSec: safeTarget, remainingSec: safeTarget, running: true };
    });
  };

  // Compute circuit group labels & border colors (A1/A2/A3...)
  const circuitMeta = (() => {
    const groupOrder: string[] = [];
    const groupCounts: Record<string, number> = {};
    const out: Record<string, { label: string; color: string }> = {};
    for (const se of session.exercises) {
      if (!se.supersetGroupId) continue;
      let gIdx = groupOrder.indexOf(se.supersetGroupId);
      if (gIdx === -1) {
        groupOrder.push(se.supersetGroupId);
        gIdx = groupOrder.length - 1;
      }
      groupCounts[se.supersetGroupId] = (groupCounts[se.supersetGroupId] ?? 0) + 1;
      const letter = String.fromCharCode(65 + (gIdx % 26));
      out[se.id] = {
        label: `${letter}${groupCounts[se.supersetGroupId]}`,
        color: CIRCUIT_COLORS[gIdx % CIRCUIT_COLORS.length],
      };
    }
    return out;
  })();

  const unitDefault = data.profile.preferredUnit;
  const useCustomKeypad = Boolean(data.profile.useCustomKeypad);
  const highContrastDigits = Boolean(data.profile.highContrastDigits);
  const amberBannerBg = tokens.isDark ? '#262629' : '#262629';
  const amberBannerFg = tokens.isDark ? '#E3FF1F' : '#E3FF1F';
  const redBannerBg = tokens.isDark ? '#262629' : '#262629';
  const redBannerFg = tokens.isDark ? '#A9A9AF' : '#A9A9AF';
  const doneSetBg = tokens.isDark ? 'rgba(227,255,31,0.16)' : '#262629';

  const applyKeypadValue = (nextStr: string) => {
    if (!keypadTarget) return;
    const n = Number(nextStr);
    const se = session.exercises.find((e) => e.id === keypadTarget.sessionExerciseId);
    const ex = se ? exerciseMap.get(se.exerciseId) : null;
    const st = se?.sets.find((s) => s.id === keypadTarget.setId);
    const unit = (ex && data.exercisePrefs[ex.id]?.unitOverride) ?? unitDefault;
    let nextLiveLabel: string | null = null;
    if (keypadTarget.field === 'weight') {
      const nextWeightG = nextStr === '' ? null : Number.isFinite(n) && n >= 0 ? toGrams(n, unit) : null;
      updateActiveSet(keypadTarget.sessionExerciseId, keypadTarget.setId, {
        weightG: nextWeightG,
        entryUnit: unit,
      });
      if (nextWeightG && st?.reps) {
        const est = computeE1rmGrams(nextWeightG, st.reps, st.rir, st.setType);
        if (est) nextLiveLabel = `≈ ${Math.round(fromGrams(est, unit, 0))} ${unit} e1RM`;
      }
    } else if (keypadTarget.field === 'reps') {
      const nextReps = nextStr === '' ? null : Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
      updateActiveSet(keypadTarget.sessionExerciseId, keypadTarget.setId, {
        reps: nextReps,
      });
      if (st?.weightG && nextReps) {
        const est = computeE1rmGrams(st.weightG, nextReps, st.rir, st.setType);
        if (est) nextLiveLabel = `≈ ${Math.round(fromGrams(est, unit, 0))} ${unit} e1RM`;
      }
    } else {
      updateActiveSet(keypadTarget.sessionExerciseId, keypadTarget.setId, {
        durationSec: nextStr === '' ? null : Number.isFinite(n) ? Math.max(0, Math.round(n)) : null,
      });
    }
    setKeypadTarget({ ...keypadTarget, value: nextStr, liveE1rmLabel: nextLiveLabel });
  };

  const handleKeypadStep = (delta: number) => {
    if (!keypadTarget) return;
    const cur = Number(keypadTarget.value) || 0;
    const next = Math.max(0, Math.round((cur + delta) * 100) / 100);
    applyKeypadValue(String(next));
  };

  const handleKeypadNext = () => {
    if (!keypadTarget) return;
    const se = session.exercises.find((e) => e.id === keypadTarget.sessionExerciseId);
    if (!se) {
      setKeypadTarget(null);
      return;
    }
    const ex = exerciseMap.get(se.exerciseId);
    const unit = (ex && data.exercisePrefs[ex.id]?.unitOverride) ?? unitDefault;
    const setIdx = se.sets.findIndex((s) => s.id === keypadTarget.setId);
    if (keypadTarget.field === 'weight') {
      const s = se.sets[setIdx];
      if (!s) return setKeypadTarget(null);
      setKeypadTarget({
        ...keypadTarget,
        field: 'reps',
        unitLabel: 'reps',
        stepSize: 1,
        value: s.reps ? String(s.reps) : '',
      });
      return;
    }
    const nextSet = se.sets[setIdx + 1];
    if (nextSet && ex) {
      const isTimed = ex.loadMode === 'timed';
      setKeypadTarget({
        sessionExerciseId: se.id,
        setId: nextSet.id,
        field: isTimed ? 'duration' : 'weight',
        label: ex.name,
        unitLabel: isTimed ? 'sec' : unit,
        stepSize: isTimed ? 5 : unit === 'lb' ? 5 : 2.5,
        value: isTimed
          ? nextSet.durationSec
            ? String(nextSet.durationSec)
            : ''
          : nextSet.weightG
            ? String(fromGrams(nextSet.weightG, unit, 1))
            : '',
        rir: nextSet.rir,
        pain: nextSet.painScore,
      });
      return;
    }
    setKeypadTarget(null);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      {data.profile.keepScreenAwake && !session.isPaused && <KeepAwakeGuard />}

      {/* Top Bar */}
      <View className="flex-row items-center justify-between border-b border-[#303034] px-3 py-3">
        <Pressable onPress={() => router.back()} className="rounded-lg bg-surface-secondary px-2.5 py-1.5">
          <Text className="text-xs font-bold text-muted">Min</Text>
        </Pressable>
        <Pressable
          className="flex-1 px-2"
          onPress={() => {
            setMetaNameDraft(session.name);
            setMetaNotesDraft(session.notes ?? '');
            setMetaModalOpen(true);
          }}>
          <Text className="text-center text-sm font-extrabold text-foreground" numberOfLines={1}>
            {session.name} ✎
          </Text>
          <Text className="text-center text-[11px] text-muted" numberOfLines={1}>
            {session.exercises.reduce((a, e) => a + e.sets.filter((s) => s.isCompleted && s.setType !== 'warmup').length, 0)} work sets
            {' · '}
            {formatWeight(
              session.exercises.reduce(
                (a, e) => a + e.sets.filter((s) => s.isCompleted && s.setType !== 'warmup').reduce((sv, s) => sv + s.setVolumeG, 0),
                0
              ),
              unitDefault
            )}
            {session.isPaused ? ' · Paused' : ''}
          </Text>
        </Pressable>
        <View className="flex-row items-center gap-1.5">
          <Pressable
            onPress={() => {
              const next = !useCustomKeypad;
              updateProfile({ useCustomKeypad: next });
              if (!next) setKeypadTarget(null);
            }}
            className="rounded-lg p-2"
            style={{ backgroundColor: useCustomKeypad ? tokens.accentSoft : tokens.surfaceAlt }}>
            <Keyboard size={15} color={useCustomKeypad ? tokens.accent : tokens.muted} />
          </Pressable>
          <Pressable
            onPress={togglePauseWorkout}
            className="rounded-lg p-2"
            style={{ backgroundColor: session.isPaused ? amberBannerBg : tokens.surfaceAlt }}>
            {session.isPaused ? (
              <Play size={15} color={tokens.isDark ? '#E3FF1F' : '#E3FF1F'} />
            ) : (
              <Pause size={15} color={tokens.muted} />
            )}
          </Pressable>
          <Button size="sm" onPress={handleFinish}>
            <Button.Label>Finish</Button.Label>
          </Button>
        </View>
      </View>

      {/* Live PR Celebration Toast (P2-B) */}
      {livePrToast && (
        <View
          style={{
            backgroundColor: '#E3FF1F',
            paddingHorizontal: 16,
            paddingVertical: 8,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
          <Text style={{ color: '#0C0C0D', fontSize: 12.5, fontWeight: '900', letterSpacing: 0.4 }}>
            ★ {livePrToast}
          </Text>
          <Pressable onPress={() => setLivePrToast(null)}>
            <Text style={{ color: '#0C0C0D', fontSize: 11, fontWeight: '800' }}>Dismiss</Text>
          </Pressable>
        </View>
      )}

      {/* Paused Status Strip */}
      {session.isPaused && (
        <View style={{ backgroundColor: amberBannerBg }} className="flex-row items-center justify-between px-4 py-2">
          <Text style={{ color: amberBannerFg }} className="text-xs font-semibold">
            Workout paused — elapsed time frozen
          </Text>
          <Pressable onPress={togglePauseWorkout} className="rounded-md bg-[#262629] px-2.5 py-1">
            <Text style={{ color: amberBannerFg }} className="text-xs font-bold">Resume</Text>
          </Pressable>
        </View>
      )}

      {/* Background-safe Rest Timer Bar */}
      {restTimer && restSecondsLeft > 0 && (
        <View style={{ backgroundColor: amberBannerBg }} className="flex-row items-center justify-between px-4 py-2.5">
          <View className="flex-row items-center gap-2">
            <Timer size={16} color={tokens.isDark ? '#E3FF1F' : '#E3FF1F'} />
            <Text style={{ color: tokens.isDark ? '#E3FF1F' : '#E3FF1F' }} className="text-sm font-extrabold">
              {Math.floor(restSecondsLeft / 60)}:{String(restSecondsLeft % 60).padStart(2, '0')}
            </Text>
            <Text style={{ color: amberBannerFg }} className="text-xs" numberOfLines={1}>
              Rest · {restTimer.exerciseName}
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <Pressable onPress={() => adjustRestTimer(-15)} className="rounded-md bg-[#262629] px-2 py-1">
              <Text style={{ color: amberBannerFg }} className="text-xs font-bold">-15</Text>
            </Pressable>
            <Pressable onPress={() => adjustRestTimer(15)} className="rounded-md bg-[#262629] px-2 py-1">
              <Text style={{ color: amberBannerFg }} className="text-xs font-bold">+15</Text>
            </Pressable>
            <Pressable onPress={stopRestTimer} className="rounded-md bg-[#262629] p-1">
              <X size={14} color={amberBannerFg} />
            </Pressable>
          </View>
        </View>
      )}

      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: 16, paddingBottom: 120, gap: 14 }}>
        {session.exercises.length === 0 && (
          <CitronCard outlined withRings style={{ gap: 16, marginTop: 8 }}>
            <CitronEyebrow citron>BLANK WORKOUT · READY</CitronEyebrow>
            <View style={{ gap: 2 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 34, fontWeight: '800', lineHeight: 34, letterSpacing: -1.1 }}>
                ADD YOUR
              </Text>
              <Text style={{ color: '#FFFFFF', fontSize: 34, fontWeight: '800', lineHeight: 34, letterSpacing: -1.1 }}>
                FIRST MOVE
              </Text>
            </View>
            <Text style={{ color: '#A9A9AF', fontSize: 14, lineHeight: 20 }}>
              Pick one or multiple exercises from our 860-move library, or jump into a saved routine.
            </Text>

            <CitronCapsuleButton
              label="ADD EXERCISE"
              onPress={() => {
                setSwapTarget(null);
                setPickerOpen(true);
              }}
            />

            <View style={{ gap: 8 }}>
              <CitronEyebrow>QUICK ADD</CitronEyebrow>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[
                  { id: 'sys_barbell_bench_press', label: '+ Bench Press' },
                  { id: 'sys_barbell_back_squat', label: '+ Back Squat' },
                  { id: 'sys_conventional_deadlift', label: '+ Deadlift' },
                  { id: 'sys_pull_up', label: '+ Pull-Up' },
                ].map((q) => (
                  <Pressable
                    key={q.id}
                    onPress={() => addExerciseToActive(q.id)}
                    style={{
                      backgroundColor: '#262629',
                      borderRadius: 9999,
                      paddingHorizontal: 13,
                      paddingVertical: 8,
                      borderWidth: 1,
                      borderColor: '#303034',
                    }}>
                    <Text style={{ color: '#E9E9EC', fontSize: 12.5, fontWeight: '700' }}>{q.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <Pressable
              onPress={() => router.push('/(tabs)/train?section=routines')}
              style={{
                borderTopWidth: 0.5,
                borderTopColor: '#303034',
                paddingTop: 12,
                alignItems: 'center',
              }}>
              <Text style={{ color: '#E3FF1F', fontSize: 12.5, fontWeight: '700' }}>
                Or browse saved routines →
              </Text>
            </Pressable>
          </CitronCard>
        )}

        {session.exercises.map((se, exIdx) => {
          const ex = exerciseMap.get(se.exerciseId);
          if (!ex) return null;

          const prefs = data.exercisePrefs[ex.id];
          const unit = prefs?.unitOverride ?? unitDefault;
          const isTimed = ex.loadMode === 'timed';
          const primaryTendonId = ex.tendonWeights[0]?.tendonId;
          const tState = primaryTendonId ? data.tendonStates[primaryTendonId] : null;
          const primaryAreaId = ex.muscleWeights[0]?.bodyAreaId;
          const areaScore = primaryAreaId ? areaRanks[primaryAreaId]?.rank.score1000 : null;
          const warn = tState ? evaluateTendonWarning(tState, areaScore) : { level: 'none' as const, reasons: [] };
          const firstWorkingWeight =
            se.sets.find((s) => s.setType !== 'warmup' && s.weightG && s.weightG > 0)?.weightG ??
            toGrams(unit === 'lb' ? 135 : 60, unit);
          const prevSets = getLastPerformanceForExercise(ex.id);
          const prevTopWeight = prevSets.reduce((mx, ps) => Math.max(mx, ps.weightG ?? 0), 0);
          const curTopWeight = se.sets.reduce((mx, cs) => Math.max(mx, cs.setType === 'warmup' ? 0 : cs.weightG ?? 0), 0);
          const hasBigLoadJump = prevTopWeight > 0 && curTopWeight >= prevTopWeight * 1.1;
          const circuit = circuitMeta[se.id];
          const pendingProposal = data.proposals.find(
            (p) => p.exerciseId === ex.id && p.status === 'pending'
          );

          return (
            <Card
              key={se.id}
              onLayout={(e) => {
                cardOffsetsRef.current[se.id] = e.nativeEvent.layout.y;
              }}
              style={circuit ? { borderLeftWidth: 4, borderLeftColor: circuit.color } : undefined}
              className="p-4">
              {/* Exercise Header */}
              <View className="flex-row items-start justify-between gap-2">
                <Pressable onPress={() => setDemoExercise(ex)} className="pt-0.5">
                  <ExerciseMediaPlayer media={ex.media} name={ex.name} mode="thumbnail" size={42} />
                </Pressable>
                <Pressable className="flex-1" onPress={() => router.push(`/exercise/${ex.id}`)}>
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    {circuit && (
                      <View
                        style={{ backgroundColor: `${circuit.color}26` }}
                        className="rounded-md px-1.5 py-0.5">
                        <Text style={{ color: circuit.color }} className="text-[10px] font-extrabold">
                          {circuit.label}
                        </Text>
                      </View>
                    )}
                    <Text className="text-base font-extrabold text-foreground">{ex.name}</Text>
                    {ex.volumeMultiplier === 2 && (
                      <Chip size="sm" variant="soft" color="accent">
                        <Chip.Label className="text-[10px]">2×/hand</Chip.Label>
                      </Chip>
                    )}
                  </View>
                  {data.profile.tendonMode !== 'minimal' && primaryTendonId && tState && (
                    <View className="mt-1 flex-row items-center gap-2">
                      <AcwrDot
                        level={warn.level}
                        label={`${TENDON_MAP[primaryTendonId].displayName} · ${tState.acwr.toFixed(1)}×`}
                      />
                    </View>
                  )}
                </Pressable>

                <View className="flex-row items-center gap-1">
                  <Pressable
                    disabled={exIdx === 0}
                    onPress={() => reorderActiveExercise(se.id, 'up')}
                    accessibilityLabel="Move exercise up"
                    className="rounded-lg bg-surface-secondary p-1.5">
                    <ArrowUp size={13} color={exIdx === 0 ? '#505056' : tokens.muted} />
                  </Pressable>
                  <Pressable
                    disabled={exIdx === session.exercises.length - 1}
                    onPress={() => reorderActiveExercise(se.id, 'down')}
                    accessibilityLabel="Move exercise down"
                    className="rounded-lg bg-surface-secondary p-1.5">
                    <ArrowDown size={13} color={exIdx === session.exercises.length - 1 ? '#505056' : tokens.muted} />
                  </Pressable>
                  {exIdx < session.exercises.length - 1 || se.supersetGroupId ? (
                    <Pressable
                      onPress={() => toggleActiveSupersetLink(se.id)}
                      accessibilityLabel="Link or unlink superset"
                      className="rounded-lg p-1.5"
                      style={{
                        backgroundColor: se.supersetGroupId ? 'rgba(227,255,31,0.16)' : tokens.surfaceAlt,
                      }}>
                      <Link2 size={13} color={se.supersetGroupId ? '#E3FF1F' : tokens.muted} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => setMenuSeId(se.id)}
                    accessibilityLabel="More exercise options"
                    className="rounded-lg bg-surface-secondary p-1.5">
                    <MoreHorizontal size={14} color={tokens.icon} />
                  </Pressable>
                </View>
              </View>

              {/* Inline Unconfirmed Proposal Chip */}
              {pendingProposal && (
                <Pressable
                  onPress={() => router.push(`/workout/review/${pendingProposal.sessionId}`)}
                  className="mt-2 self-start rounded-lg bg-[#E3FF1F]/14 px-2.5 py-1">
                  <Text style={{ color: tokens.isDark ? '#7DD3FC' : '#0369A1' }} className="text-[11px] font-bold">
                    Pending progression review → tap to confirm
                  </Text>
                </Pressable>
              )}

              {/* Pinned Exercise Note */}
              {Boolean(prefs?.pinnedNote) && (
                <View style={{ backgroundColor: tokens.isDark ? 'rgba(120,53,15,0.35)' : '#262629' }} className="mt-2 rounded-xl px-3 py-1.5">
                  <Text style={{ color: amberBannerFg }} className="text-xs">📌 {prefs?.pinnedNote}</Text>
                </View>
              )}

              {/* Stage 2 Inline Pre-Set Whisper (fires on amber/red OR manual +10%+ load jump!) */}
              {(warn.level === 'amber' || warn.level === 'red' || hasBigLoadJump) && data.profile.tendonMode !== 'minimal' && (
                <View
                  style={{ backgroundColor: warn.level === 'red' ? redBannerBg : amberBannerBg }}
                  className="mt-2 flex-row items-center justify-between gap-2 rounded-xl px-3 py-2">
                  <Text
                    style={{ color: warn.level === 'red' ? redBannerFg : amberBannerFg }}
                    className="flex-1 text-[11px] font-medium">
                    {warn.level === 'amber' || warn.level === 'red'
                      ? `${warn.reasons[0] ?? 'Tendon load ramping'} — consider 3s lower or 0–10 feel.`
                      : `+${Math.round(((curTopWeight - prevTopWeight) / prevTopWeight) * 100)}% load jump vs. last session — log 0–10 feel after set.`}
                  </Text>
                  {(warn.level === 'amber' || warn.level === 'red') && (
                    <Pressable
                      onPress={() => router.push('/(tabs)/train')}
                      className="rounded-md bg-black/15 px-2 py-1">
                      <Text style={{ color: warn.level === 'red' ? redBannerFg : amberBannerFg }} className="text-[10px] font-bold">
                        Armor
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}

              {/* Set Table Header */}
              <View className="mt-3 flex-row items-center gap-1 px-1 pb-1">
                <Text className="w-6 text-center text-[10px] font-bold uppercase text-muted">#</Text>
                <Text className="w-14 text-center text-[10px] font-bold uppercase text-muted">Prev</Text>
                <Text className="flex-1 text-center text-[10px] font-bold uppercase text-muted">
                  {isTimed ? 'Sec / Timer' : ex.volumeMultiplier === 2 ? `${unit}/h` : unit}
                </Text>
                {!isTimed && (
                  <Text className="flex-1 text-center text-[10px] font-bold uppercase text-muted">Reps</Text>
                )}
                <Text className="w-8 text-center text-[10px] font-bold uppercase text-muted">Side</Text>
                <Text className="w-9 text-center text-[10px] font-bold uppercase text-muted">✓</Text>
              </View>

              {/* Set Rows */}
              <View className="gap-1.5">
                {se.sets.map((s, sIdx) => {
                  const weightDisplay = s.weightG ? String(fromGrams(s.weightG, unit, 1)) : '';
                  const nextSide: Side = s.side === 'both' ? 'left' : s.side === 'left' ? 'right' : 'both';
                  const prevMatch = prevSets[sIdx] ?? prevSets[s.setIndex];
                  const prevLabel = prevMatch
                    ? isTimed
                      ? `${prevMatch.durationSec ?? 0}s`
                      : `${fromGrams(prevMatch.weightG ?? 0, unit, 0)}×${prevMatch.reps ?? 0}`
                    : '—';
                  const isFeelOpen = expandedFeelSetId === s.id;
                  const feelHasData = s.rir !== null || s.rpe !== null || s.painScore !== null;
                  const isThisHold = holdTimer?.setId === s.id;
                  const badge = getSetDisplayBadge(se.sets, sIdx);
                  const liveE1rm =
                    !isTimed && s.weightG && s.reps
                      ? computeE1rmGrams(s.weightG, s.reps, s.rir, s.setType)
                      : null;

                  return (
                    <View
                      key={s.id}
                      style={s.isCompleted ? { backgroundColor: doneSetBg } : undefined}
                      className={`overflow-hidden rounded-xl px-1 py-1.5 ${
                        s.isCompleted
                          ? ''
                          : s.setType === 'warmup'
                            ? 'bg-surface-secondary/50'
                            : 'bg-surface-secondary'
                      }`}>
                      <View className="flex-row items-center gap-1">
                        <Pressable
                          onPress={() => setSetTypePicker({ seId: se.id, setId: s.id, current: s.setType })}
                          onLongPress={() => setExpandedFeelSetId(isFeelOpen ? null : s.id)}
                          accessibilityLabel="Change set type"
                          style={{
                            backgroundColor: badge.bg,
                            borderWidth: feelHasData ? 1 : 0,
                            borderColor: '#E3FF1F',
                          }}
                          className="h-9 w-7 items-center justify-center rounded-lg">
                          <Text style={{ color: badge.color, fontSize: 11.5, fontWeight: '900' }}>
                            {badge.label}
                          </Text>
                        </Pressable>

                        <Pressable
                          disabled={!prevMatch}
                          onPress={() => {
                            if (!prevMatch) return;
                            if (isTimed) {
                              updateActiveSet(se.id, s.id, { durationSec: prevMatch.durationSec ?? 35 });
                            } else {
                              updateActiveSet(se.id, s.id, {
                                weightG: prevMatch.weightG,
                                reps: prevMatch.reps,
                                entryUnit: unit,
                              });
                            }
                          }}
                          className="w-14 items-center justify-center rounded-lg py-1">
                          <Text className="text-center text-[10px] text-muted" numberOfLines={1}>
                            {prevLabel}
                          </Text>
                          {liveE1rm && s.setType !== 'warmup' && (
                            <Text className="text-[8.5px] font-bold text-[#E3FF1F]/70" numberOfLines={1}>
                              ~{Math.round(fromGrams(liveE1rm, unit, 0))}
                            </Text>
                          )}
                        </Pressable>

                        {isTimed ? (
                          <View className="min-w-0 flex-1 flex-row items-center gap-1">
                            <View className="min-w-0 flex-1">
                              {useCustomKeypad ? (
                                <Pressable
                                  onPress={() =>
                                    setKeypadTarget({
                                      sessionExerciseId: se.id,
                                      setId: s.id,
                                      field: 'duration',
                                      label: ex.name,
                                      unitLabel: 'sec',
                                      stepSize: 5,
                                      value: s.durationSec ? String(s.durationSec) : '',
                                      rir: s.rir,
                                      pain: s.painScore,
                                      setType: s.setType,
                                      prevHint: prevMatch ? prevLabel : null,
                                    })
                                  }
                                  className={`h-9 items-center justify-center rounded-lg border px-1 ${
                                    keypadTarget?.setId === s.id && keypadTarget.field === 'duration'
                                      ? 'border-[#E3FF1F] bg-[#E3FF1F]/14'
                                      : 'border-[#303034] bg-background'
                                  }`}>
                                  <Text
                                    className={`${highContrastDigits ? 'text-base font-black' : 'text-sm font-bold'} text-foreground`}>
                                    {isThisHold ? String(holdTimer.remainingSec) : s.durationSec ? String(s.durationSec) : '35'}
                                  </Text>
                                </Pressable>
                              ) : (
                                <Input
                                  className={`h-9 border border-[#303034] text-center ${highContrastDigits ? 'text-base font-black' : 'text-sm font-bold'}`}
                                  style={{ width: '100%', minWidth: 0, paddingHorizontal: 4 }}
                                  keyboardType="number-pad"
                                  placeholder="35"
                                  value={isThisHold ? String(holdTimer.remainingSec) : s.durationSec ? String(s.durationSec) : ''}
                                  onChangeText={(txt) => {
                                    const n = Number(txt);
                                    updateActiveSet(se.id, s.id, { durationSec: Number.isFinite(n) ? n : null });
                                  }}
                                />
                              )}
                            </View>
                            <Pressable
                              onPress={() => startOrToggleHold(se.id, s.id, s.durationSec ?? 35)}
                              style={{
                                backgroundColor: isThisHold && holdTimer.running ? '#E3FF1F' : tokens.accentSoft,
                              }}
                              className="h-9 w-9 items-center justify-center rounded-lg">
                              {isThisHold && holdTimer.running ? (
                                <Pause size={13} color="#0C0C0D" />
                              ) : (
                                <Timer size={13} color={tokens.accent} />
                              )}
                            </Pressable>
                            {isThisHold && (
                              <Pressable
                                onPress={() =>
                                  setHoldTimer({
                                    seId: se.id,
                                    setId: s.id,
                                    targetSec: holdTimer.targetSec,
                                    remainingSec: holdTimer.targetSec,
                                    running: false,
                                  })
                                }
                                className="h-9 w-8 items-center justify-center rounded-lg bg-default">
                                <RotateCcw size={12} color={tokens.icon} />
                              </Pressable>
                            )}
                          </View>
                        ) : (
                          <>
                            <View className="min-w-0 flex-1">
                              {useCustomKeypad ? (
                                <Pressable
                                  onPress={() =>
                                    setKeypadTarget({
                                      sessionExerciseId: se.id,
                                      setId: s.id,
                                      field: 'weight',
                                      label: ex.name,
                                      unitLabel: unit,
                                      stepSize: unit === 'lb' ? 5 : 2.5,
                                      value: weightDisplay,
                                      rir: s.rir,
                                      pain: s.painScore,
                                      setType: s.setType,
                                      prevHint: prevMatch ? prevLabel : null,
                                      liveE1rmLabel: liveE1rm ? `≈ ${Math.round(fromGrams(liveE1rm, unit, 0))} ${unit} e1RM` : null,
                                    })
                                  }
                                  className={`h-9 items-center justify-center rounded-lg border px-1 ${
                                    keypadTarget?.setId === s.id && keypadTarget.field === 'weight'
                                      ? 'border-[#E3FF1F] bg-[#E3FF1F]/14'
                                      : 'border-[#303034] bg-background'
                                  }`}>
                                  <Text
                                    className={`${highContrastDigits ? 'text-base font-black' : 'text-sm font-bold'} ${
                                      weightDisplay ? 'text-foreground' : 'text-muted'
                                    }`}>
                                    {weightDisplay || '0'}
                                  </Text>
                                </Pressable>
                              ) : (
                                <Input
                                  className={`h-9 border border-[#303034] text-center ${highContrastDigits ? 'text-base font-black' : 'text-sm font-bold'}`}
                                  style={{ width: '100%', minWidth: 0, paddingHorizontal: 4 }}
                                  keyboardType="decimal-pad"
                                  placeholder="0"
                                  value={weightDisplay}
                                  onChangeText={(txt) => {
                                    const n = Number(txt);
                                    updateActiveSet(se.id, s.id, {
                                      weightG: Number.isFinite(n) && n >= 0 ? toGrams(n, unit) : null,
                                      entryUnit: unit,
                                    });
                                  }}
                                />
                              )}
                            </View>
                            <View className="min-w-0 flex-1">
                              {useCustomKeypad ? (
                                <Pressable
                                  onPress={() =>
                                    setKeypadTarget({
                                      sessionExerciseId: se.id,
                                      setId: s.id,
                                      field: 'reps',
                                      label: ex.name,
                                      unitLabel: 'reps',
                                      stepSize: 1,
                                      value: s.reps ? String(s.reps) : '',
                                      rir: s.rir,
                                      pain: s.painScore,
                                      setType: s.setType,
                                      prevHint: prevMatch ? prevLabel : null,
                                      liveE1rmLabel: liveE1rm ? `≈ ${Math.round(fromGrams(liveE1rm, unit, 0))} ${unit} e1RM` : null,
                                    })
                                  }
                                  className={`h-9 items-center justify-center rounded-lg border px-1 ${
                                    keypadTarget?.setId === s.id && keypadTarget.field === 'reps'
                                      ? 'border-[#E3FF1F] bg-[#E3FF1F]/14'
                                      : 'border-[#303034] bg-background'
                                  }`}>
                                  <Text
                                    className={`${highContrastDigits ? 'text-base font-black' : 'text-sm font-bold'} ${
                                      s.reps ? 'text-foreground' : 'text-muted'
                                    }`}>
                                    {s.reps ? String(s.reps) : '0'}
                                  </Text>
                                </Pressable>
                              ) : (
                                <Input
                                  className={`h-9 border border-[#303034] text-center ${highContrastDigits ? 'text-base font-black' : 'text-sm font-bold'}`}
                                  style={{ width: '100%', minWidth: 0, paddingHorizontal: 4 }}
                                  keyboardType="number-pad"
                                  placeholder="0"
                                  value={s.reps ? String(s.reps) : ''}
                                  onChangeText={(txt) => {
                                    const n = Number(txt);
                                    updateActiveSet(se.id, s.id, { reps: Number.isFinite(n) ? n : null });
                                  }}
                                />
                              )}
                            </View>
                          </>
                        )}

                        <Pressable
                          onPress={() => updateActiveSet(se.id, s.id, { side: nextSide })}
                          className="h-9 w-8 items-center justify-center rounded-lg bg-default">
                          <Text className="text-[10px] font-bold uppercase text-foreground">
                            {s.side === 'both' ? 'B' : s.side === 'left' ? 'L' : 'R'}
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => {
                            const wasDone = s.isCompleted;
                            if (!wasDone && s.setType !== 'warmup' && s.weightG && s.reps) {
                              const prevBestG = exerciseRanks.get(se.exerciseId)?.allTimePrG ?? 0;
                              const estG = computeE1rmGrams(s.weightG, s.reps, s.rir, s.setType);
                              if (prevBestG > 0 && estG && estG > prevBestG) {
                                const exName = exerciseMap.get(se.exerciseId)?.name ?? 'Move';
                                const prUnit = data.exercisePrefs[se.exerciseId]?.unitOverride ?? data.profile.preferredUnit;
                                const diff = Math.round((fromGrams(estG - prevBestG, prUnit, 1)) * 10) / 10;
                                setLivePrToast(`NEW e1RM PR: ${exName} (+${diff} ${prUnit})`);
                                triggerCueHaptic('pr', data.profile.timerFeedback);
                                setTimeout(() => setLivePrToast(null), 4500);
                              }
                            }
                            toggleSetComplete(se.id, s.id);
                            if (!wasDone && se.supersetGroupId) {
                              const nextInGroup = session.exercises
                                .slice(exIdx + 1)
                                .find((other) => other.supersetGroupId === se.supersetGroupId);
                              if (nextInGroup && cardOffsetsRef.current[nextInGroup.id] !== undefined) {
                                setTimeout(() => {
                                  scrollRef.current?.scrollTo({
                                    y: Math.max(0, cardOffsetsRef.current[nextInGroup.id] - 12),
                                    animated: true,
                                  });
                                }, 180);
                              }
                            }
                          }}
                          className={`h-9 w-9 items-center justify-center rounded-lg ${
                            s.isCompleted ? 'bg-[#E3FF1F]' : 'bg-default'
                          }`}>
                          <Check size={15} color={s.isCompleted ? '#0C0C0D' : tokens.muted} strokeWidth={3} />
                        </Pressable>
                      </View>

                      {/* Expandable inline RIR / RPE / Pain / Delete row */}
                      {isFeelOpen && (
                        <View className="mt-2 flex-row items-center justify-between gap-2 border-t border-[#303034] px-1 pt-2">
                          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                            <Gauge size={12} color="#E3FF1F" />
                            <Text className="text-[10px] font-bold text-muted">RIR</Text>
                            <Input
                              className="h-7 border border-[#303034] text-center text-xs"
                              style={{ width: 42, minWidth: 0, paddingHorizontal: 4 }}
                              keyboardType="number-pad"
                              placeholder="2"
                              value={s.rir !== null ? String(s.rir) : ''}
                              onChangeText={(txt) => {
                                const n = Number(txt);
                                updateActiveSet(se.id, s.id, {
                                  rir: txt === '' ? null : Number.isFinite(n) ? Math.min(5, Math.max(0, n)) : null,
                                });
                              }}
                            />
                            <Text className="text-[10px] font-bold text-muted">RPE</Text>
                            <Input
                              className="h-7 border border-[#303034] text-center text-xs"
                              style={{ width: 42, minWidth: 0, paddingHorizontal: 4 }}
                              keyboardType="decimal-pad"
                              placeholder="8"
                              value={s.rpe !== null ? String(s.rpe) : ''}
                              onChangeText={(txt) => {
                                const n = Number(txt);
                                updateActiveSet(se.id, s.id, {
                                  rpe: txt === '' ? null : Number.isFinite(n) ? Math.min(10, Math.max(5, n)) : null,
                                });
                              }}
                            />
                            <Text className="text-[10px] font-bold text-muted">Pain</Text>
                            <Input
                              className="h-7 border border-[#303034] text-center text-xs"
                              style={{ width: 42, minWidth: 0, paddingHorizontal: 4 }}
                              keyboardType="number-pad"
                              placeholder="0"
                              value={s.painScore !== null ? String(s.painScore) : ''}
                              onChangeText={(txt) => {
                                const n = Number(txt);
                                updateActiveSet(se.id, s.id, {
                                  painScore: txt === '' ? null : Number.isFinite(n) ? Math.min(10, Math.max(0, n)) : null,
                                });
                              }}
                            />
                          </View>
                          <Pressable
                            onPress={() =>
                              handleDeleteSet(se.id, s.id, `${ex.name} Set ${s.setIndex + 1}`)
                            }
                            className="rounded-lg bg-[#262629] p-1.5">
                            <Trash2 size={14} color="#A9A9AF" />
                          </Pressable>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>

              {/* Inline Exercise Quick Actions */}
              <View className="mt-3 flex-row gap-2">
                <Button size="sm" variant="secondary" className="flex-1" onPress={() => addSetToActive(se.id)}>
                  <Plus size={13} color={tokens.muted} />
                  <Button.Label>Add Set</Button.Label>
                </Button>
                {se.sets.length > 0 && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => {
                      const last = se.sets[se.sets.length - 1];
                      addSetToActive(se.id, last.setType, last.side);
                    }}>
                    <Copy size={12} color={tokens.muted} />
                    <Button.Label>Copy</Button.Label>
                  </Button>
                )}
                {!isTimed && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onPress={() => applyWarmupsToActive(se.id, firstWorkingWeight)}>
                    <Flame size={13} color="#E3FF1F" />
                    <Button.Label>Warm-Up</Button.Label>
                  </Button>
                )}
              </View>
            </Card>
          );
        })}

        {session.exercises.length > 0 && (
          <Button
            variant="secondary"
            onPress={() => {
              setSwapTarget(null);
              setPickerOpen(true);
            }}>
            <Plus size={16} color={tokens.accent} />
            <Button.Label>Add Exercise</Button.Label>
          </Button>
        )}

        <Button variant="danger-soft" onPress={() => setConfirmDiscardOpen(true)}>
          <Trash2 size={15} color="#A9A9AF" />
          <Button.Label>Discard Workout</Button.Label>
        </Button>
      </ScrollView>

      {/* 5-second Undo Snackbar for Set Deletes */}
      <UndoSnackbar
        visible={Boolean(undoInfo)}
        message={undoInfo ? `Removed ${undoInfo.label}` : ''}
        onUndo={handleUndoDelete}
        onDismiss={() => setUndoInfo(null)}
      />

      {/* Exercise Picker / Swap Picker */}
      <ExercisePickerModal
        visible={pickerOpen}
        title={swapTarget ? 'Swap Exercise' : 'Add Exercises'}
        multiSelect={!swapTarget}
        onClose={() => {
          setPickerOpen(false);
          setSwapTarget(null);
        }}
        onSelect={handleSelectPickerExercise}
        onSelectMultiple={(exs) => addMultipleExercisesToActive(exs.map((e) => e.id))}
      />

      {/* Discard Confirmation Guard */}
      <Modal visible={confirmDiscardOpen} transparent animationType="fade" onRequestClose={() => setConfirmDiscardOpen(false)}>
        <SafeAreaView className="flex-1 justify-end bg-black/60">
          <Card className="mx-3 mb-4 gap-3 rounded-3xl p-5">
            <Text className="text-lg font-bold text-foreground">Discard this workout?</Text>
            <Text className="text-xs text-muted">
              All logged sets in this session will be permanently discarded.
            </Text>
            <Button
              variant="danger"
              onPress={() => {
                setConfirmDiscardOpen(false);
                handleDiscard();
              }}>
              <Button.Label>Yes, Discard Workout</Button.Label>
            </Button>
            <Button variant="secondary" onPress={() => setConfirmDiscardOpen(false)}>
              <Button.Label>Keep Logging</Button.Label>
            </Button>
          </Card>
        </SafeAreaView>
      </Modal>

      {/* Scoped Swap Confirmation Dialog */}
      <Modal visible={Boolean(pendingSwapEx)} transparent animationType="fade" onRequestClose={() => setPendingSwapEx(null)}>
        <SafeAreaView className="flex-1 justify-end bg-black/60">
          <Card className="mx-3 mb-4 gap-3 rounded-3xl p-5">
            <Text className="text-lg font-bold text-foreground">
              Swap to {pendingSwapEx?.name}?
            </Text>
            <Text className="text-xs text-muted">
              Keep your Routine template unchanged, or update it going forward.
            </Text>
            <Button onPress={() => confirmSwap('today_only')}>
              <Button.Label>Today Only</Button.Label>
            </Button>
            <Button variant="secondary" onPress={() => confirmSwap('update_routine')}>
              <Button.Label>Update Routine Going Forward</Button.Label>
            </Button>
            <Button variant="ghost" onPress={() => setPendingSwapEx(null)}>
              <Button.Label>Cancel</Button.Label>
            </Button>
          </Card>
        </SafeAreaView>
      </Modal>

      {/* Pinned Exercise Note Editor */}
      <Modal visible={Boolean(editingNoteExId)} transparent animationType="fade" onRequestClose={() => setEditingNoteExId(null)}>
        <SafeAreaView className="flex-1 justify-end bg-black/60">
          <Card className="mx-3 mb-4 gap-3 rounded-3xl p-5">
            <Text className="text-lg font-bold text-foreground">Pinned Exercise Note</Text>
            <Text className="text-xs text-muted">
              Persists across ALL routines & empty workouts (e.g. seat height, grip cue).
            </Text>
            <Input
              placeholder="Seat #4, pin 3, thumb over..."
              value={noteDraft}
              onChangeText={setNoteDraft}
            />
            <View className="flex-row gap-2">
              <Button variant="secondary" className="flex-1" onPress={() => setEditingNoteExId(null)}>
                <Button.Label>Cancel</Button.Label>
              </Button>
              <Button
                className="flex-1"
                onPress={() => {
                  if (editingNoteExId) setExercisePref(editingNoteExId, { pinnedNote: noteDraft.trim() });
                  setEditingNoteExId(null);
                }}>
                <Button.Label>Save Note</Button.Label>
              </Button>
            </View>
          </Card>
        </SafeAreaView>
      </Modal>

      {/* Visual SVG Plate Calculator */}
      <PlateCalcModal
        visible={Boolean(plateTarget)}
        weightG={plateTarget?.weightG ?? 0}
        unit={unitDefault}
        barWeightG={plateTarget?.barWeightG ?? null}
        availablePlates={data.equipmentProfile.plates[unitDefault]}
        onClose={() => setPlateTarget(null)}
      />

      {/* Custom Docked Gym Numeric Keypad */}
      {keypadTarget && (
        <GymNumericKeypad
          themeMode={data.profile.themeMode}
          target={keypadTarget}
          onChangeValue={applyKeypadValue}
          onStep={handleKeypadStep}
          onQuickRir={(rir) => {
            updateActiveSet(keypadTarget.sessionExerciseId, keypadTarget.setId, { rir });
            setKeypadTarget({ ...keypadTarget, rir });
          }}
          onQuickPain={(pain) => {
            updateActiveSet(keypadTarget.sessionExerciseId, keypadTarget.setId, { painScore: pain });
            setKeypadTarget({ ...keypadTarget, pain });
          }}
          onSetTypeChange={(nextType) => {
            updateActiveSet(keypadTarget.sessionExerciseId, keypadTarget.setId, { setType: nextType });
            setKeypadTarget({ ...keypadTarget, setType: nextType });
          }}
          onCopyPrev={() => {
            const se = session.exercises.find((e) => e.id === keypadTarget.sessionExerciseId);
            if (!se) return;
            const sIdx = se.sets.findIndex((s) => s.id === keypadTarget.setId);
            const prevSets = getLastPerformanceForExercise(se.exerciseId);
            const prevMatch = prevSets[sIdx];
            if (!prevMatch) return;
            const ex = exerciseMap.get(se.exerciseId);
            const u = (ex && data.exercisePrefs[ex.id]?.unitOverride) ?? unitDefault;
            if (keypadTarget.field === 'duration') {
              applyKeypadValue(String(prevMatch.durationSec ?? 35));
            } else if (keypadTarget.field === 'reps') {
              applyKeypadValue(String(prevMatch.reps ?? 0));
            } else {
              applyKeypadValue(String(fromGrams(prevMatch.weightG ?? 0, u, 1)));
            }
          }}
          onFillDown={() => {
            fillDownActiveSet(keypadTarget.sessionExerciseId, keypadTarget.setId, keypadTarget.field);
          }}
          onOpenWarmup={() => {
            const se = session.exercises.find((e) => e.id === keypadTarget.sessionExerciseId);
            if (!se) return;
            const ex = exerciseMap.get(se.exerciseId);
            const u = (ex && data.exercisePrefs[ex.id]?.unitOverride) ?? unitDefault;
            const baseW =
              se.sets.find((st) => st.setType !== 'warmup' && st.weightG && st.weightG > 0)?.weightG ??
              toGrams(u === 'lb' ? 135 : 60, u);
            applyWarmupsToActive(se.id, baseW);
          }}
          onOpenPlateCalc={() => {
            const se = session.exercises.find((e) => e.id === keypadTarget.sessionExerciseId);
            const st = se?.sets.find((s) => s.id === keypadTarget.setId);
            const ex = se ? exerciseMap.get(se.exerciseId) : null;
            setPlateTarget({
              weightG: st?.weightG ?? 0,
              barWeightG: ex?.defaultBarWeightG ?? data.equipmentProfile.barWeightG,
            });
          }}
          onNext={handleKeypadNext}
          onClose={() => setKeypadTarget(null)}
        />
      )}

      {/* Set Type Picker Sheet (Warm-Up, Normal, Drop Set, Myo-Rep, Failure, AMRAP, Iso Hold) */}
      <Modal
        visible={Boolean(setTypePicker)}
        transparent
        animationType="fade"
        onRequestClose={() => setSetTypePicker(null)}>
        <SafeAreaView className="flex-1 justify-end bg-black/70">
          <Card className="mx-3 mb-4 gap-2.5 rounded-3xl border border-[#303034] p-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-extrabold text-foreground">Set Type</Text>
              <Pressable onPress={() => setSetTypePicker(null)} className="rounded-full bg-surface-secondary p-1.5">
                <X size={15} color={tokens.muted} />
              </Pressable>
            </View>
            {SET_TYPES.map((stMeta) => {
              const active = setTypePicker?.current === stMeta.id;
              return (
                <Pressable
                  key={stMeta.id}
                  onPress={() => {
                    if (setTypePicker) {
                      updateActiveSet(setTypePicker.seId, setTypePicker.setId, { setType: stMeta.id });
                    }
                    setSetTypePicker(null);
                  }}
                  style={{
                    backgroundColor: active ? stMeta.bg : '#1B1B1F',
                    borderRadius: 14,
                    borderWidth: active ? 1.25 : 0.75,
                    borderColor: active ? stMeta.color : '#2D2D33',
                    padding: 11,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 11,
                  }}>
                  <View
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 8,
                      backgroundColor: stMeta.bg,
                      borderWidth: 0.75,
                      borderColor: stMeta.color,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    <Text style={{ color: stMeta.color, fontSize: 13, fontWeight: '900' }}>{stMeta.short}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: active ? stMeta.color : '#F2F2F4', fontSize: 13.5, fontWeight: '800' }}>
                      {stMeta.label}
                    </Text>
                    <Text style={{ color: '#A9A9AF', fontSize: 11 }}>{stMeta.desc}</Text>
                  </View>
                  {active && <Check size={16} color={stMeta.color} strokeWidth={3} />}
                </Pressable>
              );
            })}
            {setTypePicker && (
              <View className="mt-1 flex-row gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  className="flex-1"
                  onPress={() => {
                    setExpandedFeelSetId(setTypePicker.setId);
                    setSetTypePicker(null);
                  }}>
                  <Gauge size={13} color="#E3FF1F" />
                  <Button.Label>RIR / RPE / Pain</Button.Label>
                </Button>
                <Button
                  size="sm"
                  variant="danger-soft"
                  onPress={() => {
                    handleDeleteSet(setTypePicker.seId, setTypePicker.setId, 'set');
                    setSetTypePicker(null);
                  }}>
                  <Trash2 size={13} color="#A9A9AF" />
                  <Button.Label>Delete</Button.Label>
                </Button>
              </View>
            )}
          </Card>
        </SafeAreaView>
      </Modal>

      {/* Exercise Actions Sheet (Grouping, Duplicate, Swap, Fill Down, Unit, Note, Remove) */}
      <Modal
        visible={Boolean(menuSeId)}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuSeId(null)}>
        <SafeAreaView className="flex-1 justify-end bg-black/70">
          {(() => {
            const targetSe = session.exercises.find((e) => e.id === menuSeId);
            const targetEx = targetSe ? exerciseMap.get(targetSe.exerciseId) : null;
            if (!targetSe || !targetEx) return null;
            const targetIdx = session.exercises.findIndex((e) => e.id === menuSeId);
            const curUnit = data.exercisePrefs[targetEx.id]?.unitOverride ?? unitDefault;
            const firstSet = targetSe.sets[0];
            const firstWork = targetSe.sets.find((st) => st.setType !== 'warmup' && st.weightG && st.weightG > 0);
            const nextUnit = curUnit === 'lb' ? 'kg' : 'lb';

            const menuItem = (label: string, sub: string, icon: React.ReactNode, onPress: () => void, danger = false) => (
              <Pressable
                key={label}
                onPress={() => {
                  setMenuSeId(null);
                  onPress();
                }}
                style={{
                  backgroundColor: '#1B1B1F',
                  borderRadius: 13,
                  borderWidth: 0.75,
                  borderColor: danger ? 'rgba(255,107,74,0.35)' : '#2C2C32',
                  paddingHorizontal: 13,
                  paddingVertical: 11,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 11,
                }}>
                {icon}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: danger ? '#FF7B57' : '#F2F2F4', fontSize: 13.5, fontWeight: '800' }}>{label}</Text>
                  <Text style={{ color: '#A9A9AF', fontSize: 11 }}>{sub}</Text>
                </View>
              </Pressable>
            );

            return (
              <Card className="mx-3 mb-4 max-h-[82%] gap-2 rounded-3xl border border-[#303034] p-5">
                <ScrollView contentContainerStyle={{ gap: 8 }}>
                  <View className="flex-row items-center justify-between pb-1">
                    <Text className="flex-1 text-base font-extrabold text-foreground" numberOfLines={1}>
                      {targetEx.name}
                    </Text>
                    <Pressable onPress={() => setMenuSeId(null)} className="rounded-full bg-surface-secondary p-1.5">
                      <X size={15} color={tokens.muted} />
                    </Pressable>
                  </View>

                  {menuItem(
                    targetSe.supersetGroupId ? 'Unlink / Toggle Superset' : 'Link w/ Next (Superset / Circuit)',
                    'Auto-scrolls between linked moves after each set',
                    <Link2 size={16} color="#E3FF1F" />,
                    () => toggleActiveSupersetLink(targetSe.id)
                  )}
                  {menuItem(
                    'Add Drop Set / Myo-Rep',
                    'Quickly append a high-fatigue intensity set',
                    <Plus size={16} color="#FF7B57" />,
                    () => addSetToActive(targetSe.id, 'dropset', 'both')
                  )}
                  {firstSet &&
                    menuItem(
                      'Fill Top Weight Down',
                      'Copy first working weight to uncompleted sets',
                      <Copy size={16} color="#E3FF1F" />,
                      () => fillDownActiveSet(targetSe.id, (firstWork ?? firstSet).id, 'weight')
                    )}
                  {menuItem(
                    'Duplicate Exercise',
                    'Clone all rows below this card',
                    <Copy size={16} color={tokens.muted} />,
                    () => duplicateExerciseInActive(targetSe.id)
                  )}
                  {menuItem(
                    'Swap Exercise',
                    'Today only or update routine template',
                    <ArrowLeftRight size={16} color={tokens.muted} />,
                    () => {
                      setSwapTarget(targetSe.id);
                      setPickerOpen(true);
                    }
                  )}
                  {menuItem(
                    `Switch Unit to ${nextUnit.toUpperCase()}`,
                    `Currently ${curUnit.toUpperCase()} for this exercise`,
                    <Gauge size={16} color="#5EEAD4" />,
                    () => setExercisePref(targetEx.id, { unitOverride: nextUnit })
                  )}
                  {menuItem(
                    'Pinned Cue Note',
                    data.exercisePrefs[targetEx.id]?.pinnedNote || 'Seat height, grip cue, etc.',
                    <Pin size={16} color="#E3FF1F" />,
                    () => {
                      setEditingNoteExId(targetEx.id);
                      setNoteDraft(data.exercisePrefs[targetEx.id]?.pinnedNote ?? '');
                    }
                  )}
                  {targetEx.loadMode !== 'timed' && targetEx.equipment === 'barbell' &&
                    menuItem(
                      'Plate Calculator',
                      'Visual plates per side for working load',
                      <Calculator size={16} color="#E3FF1F" />,
                      () =>
                        setPlateTarget({
                          weightG: firstWork?.weightG ?? toGrams(curUnit === 'lb' ? 135 : 60, curUnit),
                          barWeightG: targetEx.defaultBarWeightG,
                        })
                    )}
                  {targetIdx > 0 &&
                    menuItem(
                      'Move Up',
                      'Reorder earlier in workout',
                      <ArrowUp size={16} color={tokens.muted} />,
                      () => reorderActiveExercise(targetSe.id, 'up')
                    )}
                  {targetIdx < session.exercises.length - 1 &&
                    menuItem(
                      'Move Down',
                      'Reorder later in workout',
                      <ArrowDown size={16} color={tokens.muted} />,
                      () => reorderActiveExercise(targetSe.id, 'down')
                    )}
                  {menuItem(
                    'Remove Exercise',
                    'Deletes this move from today’s workout',
                    <Trash2 size={16} color="#FF7B57" />,
                    () => removeExerciseFromActive(targetSe.id),
                    true
                  )}
                </ScrollView>
              </Card>
            );
          })()}
        </SafeAreaView>
      </Modal>

      {/* Active Workout Title & Notes Editor */}
      <Modal
        visible={metaModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMetaModalOpen(false)}>
        <SafeAreaView className="flex-1 justify-end bg-black/70">
          <Card className="mx-3 mb-4 gap-3 rounded-3xl border border-[#303034] p-5">
            <Text className="text-lg font-extrabold text-foreground">Workout Details</Text>
            <View className="gap-1">
              <Text className="text-[11px] font-bold uppercase text-muted">Workout Name</Text>
              <Input
                value={metaNameDraft}
                onChangeText={setMetaNameDraft}
                placeholder="Push Day A"
                className="border border-[#303034]"
              />
            </View>
            <View className="gap-1">
              <Text className="text-[11px] font-bold uppercase text-muted">Session Notes</Text>
              <Input
                value={metaNotesDraft}
                onChangeText={setMetaNotesDraft}
                placeholder="Sleep, energy, tweaks, cues..."
                className="border border-[#303034]"
                multiline
              />
            </View>
            <View className="flex-row gap-2">
              <Button variant="secondary" className="flex-1" onPress={() => setMetaModalOpen(false)}>
                <Button.Label>Cancel</Button.Label>
              </Button>
              <Button
                className="flex-1"
                onPress={() => {
                  updateActiveSessionMeta({
                    name: metaNameDraft.trim() || session.name,
                    notes: metaNotesDraft.trim(),
                  });
                  setMetaModalOpen(false);
                }}>
                <Button.Label>Save</Button.Label>
              </Button>
            </View>
          </Card>
        </SafeAreaView>
      </Modal>

      {/* Mid-Workout Animated Form Demo Modal */}
      <Modal
        visible={Boolean(demoExercise)}
        transparent
        animationType="fade"
        onRequestClose={() => setDemoExercise(null)}>
        <SafeAreaView className="flex-1 justify-end bg-black/75">
          <Card className="mx-3 mb-4 max-h-[82%] gap-3 rounded-3xl p-4">
            <ScrollView contentContainerStyle={{ gap: 12 }}>
              <View className="flex-row items-center justify-between gap-2">
                <Text className="flex-1 text-lg font-extrabold text-foreground" numberOfLines={2}>
                  {demoExercise?.name}
                </Text>
                <Pressable
                  onPress={() => setDemoExercise(null)}
                  className="rounded-full bg-surface-secondary p-2">
                  <X size={16} color={tokens.muted} />
                </Pressable>
              </View>
              {demoExercise && (
                <ExerciseMediaPlayer media={demoExercise.media} name={demoExercise.name} mode="hero" />
              )}
              {demoExercise?.instructions ? (
                <Text className="text-xs leading-5 text-muted">{demoExercise.instructions}</Text>
              ) : null}
              {demoExercise?.tips && demoExercise.tips.length > 0 && (
                <View className="gap-1 border-t border-[#303034] pt-2">
                  <Text className="text-[10.5px] font-bold uppercase tracking-wider text-[#E3FF1F]">
                    Coaching Tips
                  </Text>
                  {demoExercise.tips.map((tip, i) => (
                    <Text key={i} className="text-xs leading-4 text-muted">
                      • {tip}
                    </Text>
                  ))}
                </View>
              )}
              <Button variant="secondary" onPress={() => setDemoExercise(null)}>
                <Button.Label>Back to Workout</Button.Label>
              </Button>
            </ScrollView>
          </Card>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
