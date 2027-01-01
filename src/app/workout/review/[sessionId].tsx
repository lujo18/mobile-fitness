import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Chip } from 'heroui-native';
import { AlertTriangle, Award, CheckCircle2, Share2, ShieldCheck, Trophy } from 'lucide-react-native';
import React, { useMemo, useRef, useState } from 'react';
import { SafeAreaView, ScrollView, Text, View } from 'react-native';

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
import { TENDON_MAP } from '@/data/catalog';
import { formatWeight } from '@/engines/calc';
import { buildSessionMuscleIntensityMap } from '@/engines/muscleMapBridge';
import { scoreToTendonRank } from '@/engines/ranking';
import { useSinew } from '@/store/sinewStore';
import type { MuscleRankTier, TendonId, TendonMaterialTier } from '@/types/domain';
import { sharePosterCapture } from '@/utils/sharePoster';

type Choice = 'accepted' | 'tendon_paused' | 'held';

export default function WorkoutReviewScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const router = useRouter();
  const { data, exerciseMap, resolveProposals } = useSinew();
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

  const unit = data.profile.preferredUnit;
  const prSets = session
    ? session.exercises.flatMap((se) =>
        se.sets
          .filter((s) => s.isPrE1rm || s.isPrVolume)
          .map((s) => ({
            id: s.id,
            name: exerciseMap.get(se.exerciseId)?.name ?? se.exerciseId,
            label: s.isPrE1rm ? 'e1RM PR' : 'Volume PR',
            detail: s.weightG && s.reps ? `${formatWeight(s.weightG, unit)} × ${s.reps}` : `${s.durationSec ?? 0}s`,
          }))
      )
    : [];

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
      data.bodyDisplayPrefs.rankPaletteMode === 'vivid'
        ? HEATMAP_SCALES.thermalSmooth
        : HEATMAP_SCALES.citron;
    return buildHeatmapHighlights(entries, { colorScale: scale });
  }, [session, exerciseMap, data.bodyDisplayPrefs.rankPaletteMode]);

  const sessionPromotions = useMemo(() => {
    if (!session) return [];
    return data.rankHistory.filter((rh) => rh.triggerSessionId === session.id).slice(0, 3);
  }, [data.rankHistory, session]);
  const [showPromoModal, setShowPromoModal] = useState(true);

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
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 16 }}>
        {/* Capturable Stylized Engine vs. Chassis Share Card */}
        <View
          ref={shareCardRef}
          collapsable={false}
          className="gap-3 rounded-3xl border border-[#E3FF1F]/50 bg-surface p-5">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2.5">
              <View className="h-10 w-10 items-center justify-center rounded-full bg-[#E3FF1F]/16">
                <CheckCircle2 size={22} color="#E3FF1F" />
              </View>
              <View>
                <Text className="text-[10px] font-bold uppercase tracking-widest text-[#E3FF1F]">
                  Sinew · Engine vs. Chassis
                </Text>
                <Text className="text-xl font-extrabold text-foreground">
                  {session?.name ?? 'Workout Saved'}
                </Text>
              </View>
            </View>
            {session && (
              <Text className="text-xs font-semibold text-muted">{session.workoutDate}</Text>
            )}
          </View>

          {session && (
            <View className="flex-row gap-2">
              <View className="flex-1 rounded-2xl bg-surface-secondary p-3">
                <Text className="text-[10px] font-bold uppercase text-muted">Working Sets</Text>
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
                    {rh.prevTier ? `${rh.prevTier} → ` : ''}{rh.newTier}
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
                      <TendonMaterialBadge tier={tr.tier} confidence={st.confidence} />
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
                <View key={pr.id} className="flex-row items-center justify-between">
                  <Text className="text-xs font-semibold text-foreground">{pr.name}</Text>
                  <Chip size="sm" variant="soft" color="warning">
                    <Chip.Label className="text-[10px]">{pr.label} · {pr.detail}</Chip.Label>
                  </Chip>
                </View>
              ))}
            </View>
          )}
        </View>

        {session && (
          <Button variant="secondary" onPress={handleShareCard} isDisabled={sharing}>
            <Share2 size={15} color="#E3FF1F" />
            <Button.Label>{sharing ? 'Generating Card…' : 'Share Progress Card'}</Button.Label>
          </Button>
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
                  <View key={`${d.exerciseId}_${i}`} className="flex-row items-center justify-between">
                    <Text className="flex-1 pr-2 text-xs font-medium text-foreground">{d.exerciseName}</Text>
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

      <RankUpCelebrationModal
        visible={showPromoModal && sessionPromotions.length > 0}
        promotion={sessionPromotions[0] ?? null}
        paletteMode={data.bodyDisplayPrefs.rankPaletteMode}
        onClose={() => setShowPromoModal(false)}
      />
    </SafeAreaView>
  );
}
