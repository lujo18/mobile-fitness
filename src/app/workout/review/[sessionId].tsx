import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Chip, Input } from 'heroui-native';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Pencil,
  Plus,
  Share2,
  ShieldCheck,
  Trash2,
  Trophy,
  X,
} from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import {
  BODY_VIEW_STYLES,
  buildHeatmapHighlights,
  HEATMAP_SCALES,
  MuscleMapView,
  type MuscleSlug,
} from '@/components/bodygraph/musclemap';
import { RankEmblem } from '@/components/bodygraph/rankAssets';
import { TendonMaterialBadge } from '@/components/bodygraph/RankBadges';
import { RankUpCelebrationModal } from '@/components/bodygraph/RankUpCelebrationModal';
import {
  getSetDisplayBadge,
  nextSetType,
  SET_TYPE_MAP,
  summarizeSetTypes,
} from '@/constants/setTypes';
import { TENDON_MAP } from '@/data/catalog';
import { formatWeight, fromGrams, toGrams } from '@/engines/calc';
import { buildSessionMuscleIntensityMap } from '@/engines/muscleMapBridge';
import { scoreToTendonRank } from '@/engines/ranking';
import { type SessionExercise, useSinew } from '@/store/sinewStore';
import type {
  LoggedSet,
  MuscleRankTier,
  Side,
  TendonId,
  TendonMaterialTier,
} from '@/types/domain';
import { sharePosterCapture } from '@/utils/sharePoster';

type Choice = 'accepted' | 'tendon_paused' | 'held';

export default function WorkoutReviewScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const router = useRouter();
  const {
    data,
    exerciseMap,
    resolveProposals,
    updatePastSessionMeta,
    updatePastSessionSets,
  } = useSinew();
  const shareCardRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const [sharing, setSharing] = useState(false);

  const session = data.sessions.find((s) => s.id === sessionId) ?? null;
  const diffs = sessionId ? data.lastDiffBySession[sessionId] ?? [] : [];
  const proposals = useMemo(
    () => data.proposals.filter((p) => p.sessionId === sessionId && p.status === 'pending'),
    [data.proposals, sessionId]
  );

  // Default choices: green proposals auto-checked; amber/red default to tendon-safe pause!
  const [choices, setChoices] = useState<Record<string, Choice>>(() => {
    const map: Record<string, Choice> = {};
    for (const p of proposals) {
      map[p.id] = p.safeAlternative ? 'tendon_paused' : 'accepted';
    }
    return map;
  });

  // Editable completion metadata state
  const [titleDraft, setTitleDraft] = useState(session?.name ?? '');
  const [dateDraft, setDateDraft] = useState(session?.workoutDate ?? '');
  const [notesDraft, setNotesDraft] = useState(session?.notes ?? '');
  const initialDurationMin = useMemo(() => {
    if (!session?.startedAt || !session?.completedAt) return '';
    const mins = Math.max(
      1,
      Math.round((Date.parse(session.completedAt) - Date.parse(session.startedAt)) / 60_000)
    );
    return String(mins);
  }, [session?.startedAt, session?.completedAt]);
  const [durationDraft, setDurationDraft] = useState(initialDurationMin);
  const [metaSavedMsg, setMetaSavedMsg] = useState<string | null>(null);

  // Inline logged-sets editor modal
  const [editSetsOpen, setEditSetsOpen] = useState(false);
  const [draftExercises, setDraftExercises] = useState<SessionExercise[]>([]);

  const unit = data.profile.preferredUnit;
  const paletteMode = data.bodyDisplayPrefs.rankPaletteMode;

  const prSets = session
    ? session.exercises.flatMap((se) =>
        se.sets
          .filter((s) => s.isPrE1rm || s.isPrVolume)
          .map((s) => ({
            id: s.id,
            name: exerciseMap.get(se.exerciseId)?.name ?? se.exerciseId,
            label: s.isPrE1rm ? 'e1RM PR' : 'Volume PR',
            detail:
              s.weightG && s.reps
                ? `${formatWeight(s.weightG, unit)} × ${s.reps}`
                : `${s.durationSec ?? 0}s`,
          }))
      )
    : [];

  const setTypeChips = useMemo(() => {
    if (!session) return [];
    return summarizeSetTypes(session.exercises.flatMap((se) => se.sets));
  }, [session]);

  const trainedTendons = useMemo<TendonId[]>(() => {
    if (!session) return [];
    const seen = new Set<TendonId>();
    for (const se of session.exercises) {
      const ex = exerciseMap.get(se.exerciseId);
      const tId = ex?.tendonWeights[0]?.tendonId;
      if (tId) seen.add(tId);
    }
    return Array.from(seen).slice(0, 4);
  }, [session, exerciseMap]);

  const sessionMuscleHighlights = useMemo(() => {
    if (!session) return {};
    const intensityMap = buildSessionMuscleIntensityMap(session, exerciseMap);
    const entries = Object.entries(intensityMap).map(([muscle, intensity]) => ({
      muscle: muscle as MuscleSlug,
      intensity: intensity ?? 0,
    }));
    const scale =
      paletteMode === 'vivid' ? HEATMAP_SCALES.thermalSmooth : HEATMAP_SCALES.citron;
    return buildHeatmapHighlights(entries, { colorScale: scale });
  }, [session, exerciseMap, paletteMode]);

  const sessionPromotions = useMemo(() => {
    if (!session) return [];
    return data.rankHistory.filter((rh) => rh.triggerSessionId === session.id).slice(0, 3);
  }, [data.rankHistory, session]);
  const [showPromoModal, setShowPromoModal] = useState(true);

  const handleSaveMeta = () => {
    if (!session) return;
    const patch: Parameters<typeof updatePastSessionMeta>[1] = {
      name: titleDraft.trim() || session.name,
      notes: notesDraft.trim(),
    };
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateDraft.trim())) {
      patch.workoutDate = dateDraft.trim();
    }
    const durNum = Number(durationDraft);
    if (Number.isFinite(durNum) && durNum > 0 && session.startedAt) {
      const startMs = Date.parse(session.startedAt);
      if (Number.isFinite(startMs)) {
        patch.completedAt = new Date(startMs + Math.round(durNum) * 60_000).toISOString();
      }
    }
    updatePastSessionMeta(session.id, patch);
    setMetaSavedMsg('Saved workout details');
    setTimeout(() => setMetaSavedMsg(null), 2500);
  };

  const openSetEditor = () => {
    if (!session) return;
    setDraftExercises(JSON.parse(JSON.stringify(session.exercises)) as SessionExercise[]);
    setEditSetsOpen(true);
  };

  const patchDraftSet = (seId: string, setId: string, patch: Partial<LoggedSet>) => {
    setDraftExercises((prev) =>
      prev.map((se) =>
        se.id !== seId
          ? se
          : {
              ...se,
              sets: se.sets.map((st) => (st.id === setId ? { ...st, ...patch } : st)),
            }
      )
    );
  };

  const addDraftSet = (seId: string) => {
    setDraftExercises((prev) =>
      prev.map((se) => {
        if (se.id !== seId) return se;
        const last = se.sets[se.sets.length - 1];
        const ex = exerciseMap.get(se.exerciseId);
        const clone: LoggedSet = last
          ? {
              ...last,
              id: `set_edit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              setIndex: se.sets.length,
              isCompleted: true,
              isPrE1rm: false,
              isPrVolume: false,
            }
          : {
              id: `set_edit_${Date.now()}`,
              sessionExerciseId: se.id,
              parentSetId: null,
              setIndex: se.sets.length,
              setType: ex?.loadMode === 'timed' ? 'isometric_hold' : 'working',
              side: 'both',
              weightG: null,
              entryUnit: unit,
              volumeMultiplierSnapshot: ex?.volumeMultiplier ?? 1,
              reps: ex?.loadMode === 'timed' ? null : 8,
              durationSec: ex?.loadMode === 'timed' ? 35 : null,
              distanceCm: null,
              rir: null,
              rpe: null,
              tempo: se.tempo,
              painScore: null,
              e1rmG: null,
              setVolumeG: 0,
              isPrE1rm: false,
              isPrVolume: false,
              isCompleted: true,
              completedAt: new Date().toISOString(),
            };
        return { ...se, sets: [...se.sets, clone] };
      })
    );
  };

  const deleteDraftSet = (seId: string, setId: string) => {
    setDraftExercises((prev) =>
      prev.map((se) =>
        se.id !== seId
          ? se
          : {
              ...se,
              sets: se.sets.filter((st) => st.id !== setId).map((st, idx) => ({ ...st, setIndex: idx })),
            }
      )
    );
  };

  const saveDraftSets = () => {
    if (!session) return;
    updatePastSessionSets(session.id, draftExercises);
    setEditSetsOpen(false);
    setMetaSavedMsg('Sets updated · PRs, ranks & tendon load recalculated');
    setTimeout(() => setMetaSavedMsg(null), 3500);
  };

  const handleShareCard = async () => {
    if (!session) return;
    setSharing(true);
    const summaryText = `Sinew Workout: ${session.name} (${session.workoutDate}) — ${session.totalWorkingSets} sets, ${formatWeight(session.totalVolumeG, unit)} volume${
      prSets.length > 0 ? `, ${prSets.length} PR${prSets.length === 1 ? '' : 's'}!` : ''
    }`;
    await sharePosterCapture({
      viewRef: shareCardRef.current,
      fileName: `sinew-workout-${session.workoutDate}`,
      summaryText,
      dialogTitle: 'Share Sinew Workout',
    });
    setSharing(false);
  };

  const handleConfirm = () => {
    if (session && (titleDraft.trim() !== session.name || notesDraft.trim() !== (session.notes ?? ''))) {
      handleSaveMeta();
    }
    if (proposals.length > 0) {
      resolveProposals(
        proposals.map((p) => ({
          proposalId: p.id,
          status: choices[p.id] ?? (p.safeAlternative ? 'tendon_paused' : 'accepted'),
          finalPayload:
            choices[p.id] === 'tendon_paused' && p.safeAlternative ? p.safeAlternative : p.proposedPayload,
        }))
      );
    }
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 64, gap: 16 }}>
        {/* Capturable Stylized Engine vs. Chassis Share Card */}
        <View
          ref={shareCardRef}
          collapsable={false}
          className="gap-3 rounded-3xl border border-[#E3FF1F]/50 bg-surface p-5">
          <View className="flex-row items-center justify-between gap-2">
            <View style={{ flex: 1, minWidth: 0 }} className="flex-row items-center gap-2.5">
              <View className="h-10 w-10 items-center justify-center rounded-full bg-[#E3FF1F]/16">
                <CheckCircle2 size={22} color="#E3FF1F" />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text className="text-[10px] font-bold uppercase tracking-widest text-[#E3FF1F]">
                  Sinew · Engine vs. Chassis
                </Text>
                <Text className="text-xl font-extrabold text-foreground" numberOfLines={1}>
                  {session?.name ?? 'Workout Saved'}
                </Text>
              </View>
            </View>
            {session && (
              <Text style={{ flexShrink: 0 }} className="text-xs font-semibold text-muted">
                {session.workoutDate}
              </Text>
            )}
          </View>

          {session && (
            <View className="flex-row gap-2">
              <View className="flex-1 rounded-2xl bg-surface-secondary p-3">
                <Text className="text-[10px] font-bold uppercase text-muted">Working</Text>
                <Text className="mt-0.5 text-lg font-extrabold text-foreground">{session.totalWorkingSets}</Text>
              </View>
              <View className="flex-1 rounded-2xl bg-surface-secondary p-3">
                <Text className="text-[10px] font-bold uppercase text-muted">Volume</Text>
                <Text className="mt-0.5 text-lg font-extrabold text-[#E3FF1F]">
                  {formatWeight(session.totalVolumeG, unit)}
                </Text>
              </View>
              <View className="flex-1 rounded-2xl bg-surface-secondary p-3">
                <Text className="text-[10px] font-bold uppercase text-muted">PRs</Text>
                <Text className="mt-0.5 text-lg font-extrabold text-[#E3FF1F]">{prSets.length}</Text>
              </View>
            </View>
          )}

          {/* Set-Type Breakdown Pills */}
          {setTypeChips.length > 0 && (
            <View className="flex-row flex-wrap gap-1.5">
              {setTypeChips.map((chip) => (
                <View
                  key={chip}
                  style={{
                    backgroundColor: '#1B1B20',
                    borderRadius: 9999,
                    borderWidth: 0.75,
                    borderColor: '#303038',
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                  }}>
                  <Text style={{ color: '#A9A9AF', fontSize: 10, fontWeight: '700' }}>{chip}</Text>
                </View>
              ))}
              {durationDraft ? (
                <View
                  style={{
                    backgroundColor: 'rgba(227,255,31,0.12)',
                    borderRadius: 9999,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                  }}>
                  <Text style={{ color: '#E3FF1F', fontSize: 10, fontWeight: '800' }}>{durationDraft} min</Text>
                </View>
              ) : null}
            </View>
          )}

          {/* Mini Dual MuscleMap showing only muscles trained in this session */}
          {session && Object.keys(sessionMuscleHighlights).length > 0 && (
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-evenly',
                alignItems: 'center',
                backgroundColor: '#111114',
                borderRadius: 18,
                paddingVertical: 10,
                paddingHorizontal: 8,
                borderWidth: 0.75,
                borderColor: 'rgba(255,255,255,0.08)',
              }}>
              {(['front', 'back'] as const).map((viewSide) => (
                <View key={viewSide} style={{ alignItems: 'center', gap: 4 }}>
                  <MuscleMapView
                    gender={data.bodyDisplayPrefs.anatomyGender}
                    side={viewSide}
                    width={data.bodyDisplayPrefs.anatomyGender === 'female' ? 102 : 114}
                    height={data.bodyDisplayPrefs.anatomyGender === 'female' ? 228 : 200}
                    style={BODY_VIEW_STYLES.citronCadre}
                    highlights={sessionMuscleHighlights}
                    showSubGroups={data.bodyDisplayPrefs.showSubGroups}
                  />
                  <Text style={{ color: '#6C6C73', fontSize: 8.5, fontWeight: '800', letterSpacing: 1.5 }}>
                    {viewSide.toUpperCase()}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {/* Rank Promotions triggered by this workout */}
          {sessionPromotions.length > 0 && (
            <View
              style={{
                gap: 6,
                backgroundColor: 'rgba(227,255,31,0.08)',
                borderRadius: 16,
                borderWidth: 0.75,
                borderColor: 'rgba(227,255,31,0.35)',
                padding: 10,
              }}>
              <View className="flex-row items-center gap-1.5">
                <Award size={13} color="#E3FF1F" />
                <Text className="text-[10.5px] font-bold uppercase tracking-wider text-[#E3FF1F]">
                  Rank Promotions
                </Text>
              </View>
              {sessionPromotions.map((rh) => (
                <View key={rh.id} className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <RankEmblem
                      kind={rh.entityType === 'tendon' ? 'tendon' : 'muscle'}
                      tier={rh.newTier as MuscleRankTier | TendonMaterialTier}
                      size={24}
                    />
                    <Text className="text-xs font-bold text-foreground">{rh.entityName}</Text>
                  </View>
                  <Text className="text-[11px] font-extrabold uppercase text-[#E3FF1F]">
                    {rh.prevTier ? `${rh.prevTier} → ` : ''}
                    {rh.newTier}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {trainedTendons.length > 0 && (
            <View className="gap-1.5 border-t border-[#303034] pt-2.5">
              <Text className="text-[10px] font-bold uppercase tracking-wider text-muted">
                Tendon Anchors Loaded
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {trainedTendons.map((tid) => {
                  const st = data.tendonStates[tid];
                  const tr = scoreToTendonRank(st.score);
                  return (
                    <View key={tid} className="gap-1 rounded-xl bg-surface-secondary px-2.5 py-1.5">
                      <Text className="text-[10px] font-semibold text-foreground">
                        {TENDON_MAP[tid].displayName.split(' & ')[0]}
                      </Text>
                      <TendonMaterialBadge tier={tr.tier} confidence={st.confidence} paletteMode={paletteMode} />
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* PR Highlights */}
          {prSets.length > 0 && (
            <View className="gap-1.5 rounded-2xl border border-[#303034] bg-surface-secondary p-3">
              <View className="flex-row items-center gap-2">
                <Trophy size={14} color="#E3FF1F" />
                <Text className="text-xs font-bold text-[#E3FF1F]">
                  {prSets.length} New Personal Record{prSets.length === 1 ? '' : 's'}
                </Text>
              </View>
              {prSets.slice(0, 3).map((pr) => (
                <View key={pr.id} className="flex-row items-center justify-between gap-2">
                  <Text style={{ flex: 1, minWidth: 0 }} className="text-xs font-semibold text-foreground" numberOfLines={1}>
                    {pr.name}
                  </Text>
                  <Chip size="sm" variant="soft" color="warning">
                    <Chip.Label className="text-[10px]">
                      {pr.label} · {pr.detail}
                    </Chip.Label>
                  </Chip>
                </View>
              ))}
            </View>
          )}
        </View>

        {session && (
          <View className="flex-row gap-2">
            <Button variant="secondary" className="flex-1" onPress={handleShareCard} isDisabled={sharing}>
              <Share2 size={15} color="#E3FF1F" />
              <Button.Label>{sharing ? 'Generating…' : 'Share Card'}</Button.Label>
            </Button>
            <Button variant="secondary" className="flex-1" onPress={openSetEditor}>
              <Pencil size={14} color="#E3FF1F" />
              <Button.Label>Edit Sets</Button.Label>
            </Button>
          </View>
        )}

        {metaSavedMsg && (
          <Card className="border border-[#E3FF1F]/60 px-4 py-2.5">
            <Text className="text-xs font-bold text-[#E3FF1F]">{metaSavedMsg}</Text>
          </Card>
        )}

        {/* Editable Workout Completion Details */}
        {session && (
          <Card className="gap-3 p-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-bold text-foreground">Session Details</Text>
              <Text className="text-[10px] font-bold uppercase tracking-wider text-muted">
                Title · Date · Notes
              </Text>
            </View>
            <View className="gap-1">
              <Text className="text-[10.5px] font-bold uppercase text-muted">Title</Text>
              <Input
                value={titleDraft}
                onChangeText={setTitleDraft}
                placeholder="Push Day A"
                className="border border-[#303034]"
              />
            </View>
            <View className="flex-row gap-2">
              <View className="min-w-0 flex-1 gap-1">
                <Text className="text-[10.5px] font-bold uppercase text-muted">Date (YYYY-MM-DD)</Text>
                <Input
                  value={dateDraft}
                  onChangeText={setDateDraft}
                  placeholder="2026-12-31"
                  className="border border-[#303034]"
                />
              </View>
              <View className="w-28 gap-1">
                <Text className="text-[10.5px] font-bold uppercase text-muted">Duration (min)</Text>
                <Input
                  value={durationDraft}
                  onChangeText={setDurationDraft}
                  keyboardType="number-pad"
                  placeholder="55"
                  className="border border-[#303034]"
                />
              </View>
            </View>
            <View className="gap-1">
              <Text className="text-[10.5px] font-bold uppercase text-muted">Notes / How Joints Felt</Text>
              <Input
                value={notesDraft}
                onChangeText={setNotesDraft}
                placeholder="Great pump, left elbow felt smooth on 3s eccentrics..."
                className="border border-[#303034]"
                multiline
              />
            </View>
            <Button size="sm" variant="secondary" onPress={handleSaveMeta}>
              <Button.Label>Save Session Details</Button.Label>
            </Button>
          </Card>
        )}

        {/* Faint Routine Diff */}
        {diffs.some((d) => d.kind !== 'unchanged') && (
          <Card className="p-4">
            <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-muted">
              Changes vs. Routine Template
            </Text>
            <View className="gap-2">
              {diffs
                .filter((d) => d.kind !== 'unchanged')
                .map((d, i) => (
                  <View key={`${d.exerciseId}_${i}`} className="flex-row items-center justify-between gap-2">
                    <Text className="flex-1 text-xs font-medium text-foreground">{d.exerciseName}</Text>
                    <Chip size="sm" variant="secondary">
                      <Chip.Label className="text-[10px]">{d.notes[0] ?? d.kind}</Chip.Label>
                    </Chip>
                  </View>
                ))}
            </View>
          </Card>
        )}

        {/* Single Batch Progression Verification Card */}
        <Card className="p-4">
          <View className="mb-3 flex-row items-center gap-2">
            <ShieldCheck size={16} color="#E3FF1F" />
            <Text className="text-sm font-bold text-foreground">
              Progression Review ({proposals.length})
            </Text>
          </View>

          {proposals.length === 0 ? (
            <Text className="text-xs text-muted">
              No automatic changes proposed this session. Keep building toward your target reps.
            </Text>
          ) : (
            <View className="gap-3">
              {proposals.map((p) => {
                const exName = exerciseMap.get(p.exerciseId)?.name ?? p.exerciseId;
                const choice = choices[p.id] ?? (p.safeAlternative ? 'tendon_paused' : 'accepted');
                const curLabel = p.currentPayload.weightG
                  ? formatWeight(p.currentPayload.weightG, unit)
                  : `${p.currentPayload.durationSec ?? 0}s`;
                const propLabel = p.proposedPayload.weightG
                  ? formatWeight(p.proposedPayload.weightG, unit)
                  : `${p.proposedPayload.durationSec ?? 0}s`;
                const safeLabel = p.safeAlternative?.weightG
                  ? formatWeight(p.safeAlternative.weightG, unit)
                  : `${p.safeAlternative?.durationSec ?? p.currentPayload.durationSec ?? 0}s`;

                return (
                  <View key={p.id} className="rounded-2xl bg-surface-secondary p-3.5">
                    <View className="flex-row items-start justify-between gap-2">
                      <Text className="flex-1 text-sm font-bold text-foreground">{exName}</Text>
                      {p.tendonWarningLevel !== 'none' && (
                        <Chip
                          size="sm"
                          variant="soft"
                          color={p.tendonWarningLevel === 'red' ? 'danger' : 'warning'}>
                          <AlertTriangle size={10} color={p.tendonWarningLevel === 'red' ? '#A9A9AF' : '#E3FF1F'} />
                          <Chip.Label className="text-[10px] uppercase">{p.tendonWarningLevel}</Chip.Label>
                        </Chip>
                      )}
                    </View>
                    <Text className="mt-1 text-xs text-muted">{p.reasonHuman}</Text>

                    <View className="mt-2.5 flex-row flex-wrap gap-1.5">
                      <Chip
                        size="sm"
                        variant={choice === 'accepted' ? 'primary' : 'secondary'}
                        onPress={() => setChoices((prev) => ({ ...prev, [p.id]: 'accepted' }))}>
                        <Chip.Label>Next: {propLabel}</Chip.Label>
                      </Chip>
                      {p.safeAlternative && (
                        <Chip
                          size="sm"
                          variant={choice === 'tendon_paused' ? 'primary' : 'secondary'}
                          color="warning"
                          onPress={() => setChoices((prev) => ({ ...prev, [p.id]: 'tendon_paused' }))}>
                          <Chip.Label>Safe: {safeLabel} (3s)</Chip.Label>
                        </Chip>
                      )}
                      <Chip
                        size="sm"
                        variant={choice === 'held' ? 'primary' : 'secondary'}
                        onPress={() => setChoices((prev) => ({ ...prev, [p.id]: 'held' }))}>
                        <Chip.Label>Hold {curLabel}</Chip.Label>
                      </Chip>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </Card>

        <Button onPress={handleConfirm}>
          <Button.Label>
            {proposals.length > 0 ? 'Save Confirmed Targets & Done' : 'Back to Today'}
          </Button.Label>
        </Button>
      </ScrollView>

      {/* Inline Logged Sets Editor Modal (full recalculation on save!) */}
      <Modal
        visible={editSetsOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setEditSetsOpen(false)}>
        <SafeAreaView className="flex-1 justify-end bg-black/80">
          <Card className="mx-2 mb-3 max-h-[86%] gap-3 rounded-3xl border border-[#303034] p-4">
            <View className="flex-row items-center justify-between">
              <View>
                <Text className="text-base font-extrabold text-foreground">Edit Logged Sets</Text>
                <Text className="text-[10.5px] text-muted">
                  Saving recalculates e1RM PRs, MuscleMap, Tendons &amp; Ranks
                </Text>
              </View>
              <Pressable onPress={() => setEditSetsOpen(false)} className="rounded-full bg-surface-secondary p-1.5">
                <X size={16} color="#A9A9AF" />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={{ gap: 12 }}>
              {draftExercises.map((se) => {
                const ex = exerciseMap.get(se.exerciseId);
                const isTimed = ex?.loadMode === 'timed';
                return (
                  <View key={se.id} style={{ backgroundColor: '#1B1B1F', borderRadius: 14, padding: 10, gap: 6 }}>
                    <View className="flex-row items-center justify-between">
                      <Text className="flex-1 text-xs font-extrabold text-foreground" numberOfLines={1}>
                        {ex?.name ?? se.exerciseId}
                      </Text>
                      <Pressable
                        onPress={() => addDraftSet(se.id)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                          backgroundColor: '#26262E',
                          borderRadius: 8,
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                        }}>
                        <Plus size={11} color="#E3FF1F" />
                        <Text style={{ color: '#E3FF1F', fontSize: 10, fontWeight: '800' }}>Set</Text>
                      </Pressable>
                    </View>
                    {se.sets.map((st, sIdx) => {
                      const badge = getSetDisplayBadge(se.sets, sIdx);
                      const meta = SET_TYPE_MAP[st.setType];
                      const nextS: Side = st.side === 'both' ? 'left' : st.side === 'left' ? 'right' : 'both';
                      return (
                        <View key={st.id} className="flex-row items-center gap-1.5">
                          <Pressable
                            onPress={() => patchDraftSet(se.id, st.id, { setType: nextSetType(st.setType) })}
                            accessibilityLabel={`Cycle set type (${meta.label})`}
                            style={{
                              backgroundColor: badge.bg,
                              borderWidth: 0.75,
                              borderColor: badge.color,
                              borderRadius: 7,
                              width: 28,
                              height: 32,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            <Text style={{ color: badge.color, fontSize: 11, fontWeight: '900' }}>{badge.label}</Text>
                          </Pressable>
                          {isTimed ? (
                            <Input
                              className="h-8 flex-1 border border-[#303034] text-center text-xs"
                              keyboardType="number-pad"
                              value={st.durationSec ? String(st.durationSec) : ''}
                              placeholder="sec"
                              onChangeText={(txt) =>
                                patchDraftSet(se.id, st.id, {
                                  durationSec: txt === '' ? null : Math.max(0, Math.round(Number(txt) || 0)),
                                })
                              }
                            />
                          ) : (
                            <>
                              <Input
                                className="h-8 flex-1 border border-[#303034] text-center text-xs"
                                keyboardType="decimal-pad"
                                value={st.weightG ? String(fromGrams(st.weightG, unit, 1)) : ''}
                                placeholder={unit}
                                onChangeText={(txt) =>
                                  patchDraftSet(se.id, st.id, {
                                    weightG: txt === '' ? null : toGrams(Number(txt) || 0, unit),
                                    entryUnit: unit,
                                  })
                                }
                              />
                              <Input
                                className="h-8 w-14 border border-[#303034] text-center text-xs"
                                keyboardType="number-pad"
                                value={st.reps ? String(st.reps) : ''}
                                placeholder="reps"
                                onChangeText={(txt) =>
                                  patchDraftSet(se.id, st.id, {
                                    reps: txt === '' ? null : Math.max(0, Math.round(Number(txt) || 0)),
                                  })
                                }
                              />
                            </>
                          )}
                          <Pressable
                            onPress={() => patchDraftSet(se.id, st.id, { side: nextS })}
                            style={{
                              width: 26,
                              height: 32,
                              borderRadius: 7,
                              backgroundColor: '#26262E',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}>
                            <Text style={{ color: '#F2F2F4', fontSize: 10, fontWeight: '800' }}>
                              {st.side === 'both' ? 'B' : st.side === 'left' ? 'L' : 'R'}
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => deleteDraftSet(se.id, st.id)}
                            style={{ padding: 6 }}>
                            <Trash2 size={13} color="#A9A9AF" />
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                );
              })}
            </ScrollView>

            <View className="flex-row gap-2">
              <Button variant="secondary" className="flex-1" onPress={() => setEditSetsOpen(false)}>
                <Button.Label>Cancel</Button.Label>
              </Button>
              <Button className="flex-1" onPress={saveDraftSets}>
                <Button.Label>Save &amp; Recalculate</Button.Label>
              </Button>
            </View>
          </Card>
        </SafeAreaView>
      </Modal>

      <RankUpCelebrationModal
        visible={showPromoModal && sessionPromotions.length > 0}
        promotion={sessionPromotions[0] ?? null}
        paletteMode={paletteMode}
        onClose={() => setShowPromoModal(false)}
      />
    </SafeAreaView>
  );
}
