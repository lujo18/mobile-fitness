import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button, Card, Chip, Input } from 'heroui-native';
import { Archive, Calendar, Copy, Eye, Pencil, Play, Plus, RotateCcw, Shield, Trash2 } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { BODY_AREAS, TENDON_MAP, type SeedPlan } from '@/data/catalog';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';
import type { BodyAreaId, MissedDayPolicy, ScheduleMode, TendonId } from '@/types/domain';

const C = CITRON_CADRE.colors;
const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function TrainScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ section?: string }>();
  const {
    data,
    plans,
    exerciseMap,
    activePlan,
    activatePlan,
    createCustomPlan,
    deleteCustomPlan,
    startWorkout,
    createRoutine,
    duplicateRoutine,
    archiveRoutine,
    unarchiveRoutine,
  } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);
  const [section, setSection] = useState<'plans' | 'routines'>(
    params.section === 'routines' ? 'routines' : 'plans'
  );
  useEffect(() => {
    if (params.section === 'routines') setSection('routines');
    else if (params.section === 'plans') setSection('plans');
  }, [params.section]);
  const [folderFilter, setFolderFilter] = useState<'all' | 'core' | 'armor' | 'custom' | 'archived'>('all');
  const [previewPlan, setPreviewPlan] = useState<SeedPlan | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);

  // Custom Plan Builder draft
  const [planName, setPlanName] = useState('My Custom Split');
  const [planDesc, setPlanDesc] = useState('Personal multi-day split');
  const [planSlots, setPlanSlots] = useState<string[]>([]);
  const [planDeloadWk, setPlanDeloadWk] = useState('4');

  const coreRoutines = data.routines.filter((r) => !r.archivedAt && r.goalTag !== 'tendon_armor');
  const armorRoutines = data.routines.filter((r) => !r.archivedAt && r.goalTag === 'tendon_armor');
  const customRoutines = data.routines.filter((r) => !r.archivedAt && !r.isSystem);
  const archivedRoutines = data.routines.filter((r) => Boolean(r.archivedAt));
  const allActiveRoutines = data.routines.filter((r) => !r.archivedAt);

  const handleRunRoutine = (routineId: string) => {
    startWorkout(routineId);
    router.push('/workout/active');
  };

  const handleStartBlank = () => {
    if (data.activeSession) {
      router.push('/workout/active');
      return;
    }
    startWorkout(null, 'Blank Workout');
    router.push('/workout/active');
  };

  const handleNewRoutine = () => {
    const rt = createRoutine('New Routine', 'hypertrophy');
    router.push(`/routine/${rt.id}`);
  };

  const toggleSlotRoutine = (rid: string) => {
    setPlanSlots((prev) => (prev.includes(rid) ? prev.filter((x) => x !== rid) : [...prev, rid]));
  };

  const handleSaveCustomPlan = () => {
    if (!planName.trim() || planSlots.length === 0) return;
    const dw = Number(planDeloadWk);
    const created = createCustomPlan({
      name: planName.trim(),
      description: planDesc.trim() || 'Custom user-built plan',
      level: 'all',
      daysPerWeek: planSlots.length,
      cycleWeeks: Number.isFinite(dw) && dw >= 2 ? Math.round(dw) : 4,
      defaultScheduleMode: 'rolling',
      deloadWeek: Number.isFinite(dw) && dw >= 2 ? Math.round(dw) : null,
      slots: planSlots.map((rid, idx) => ({
        dayIndex: idx % 7,
        routineId: rid,
        label: data.routines.find((r) => r.id === rid)?.name ?? `Day ${idx + 1}`,
      })),
    });
    activatePlan(created.id);
    setBuilderOpen(false);
    setPlanSlots([]);
    setPlanName('My Custom Split');
  };

  const computePlanPreviewStats = (plan: SeedPlan) => {
    const muscleSets = new Map<BodyAreaId, number>();
    const tendonSets = new Map<TendonId, number>();
    for (const slot of plan.slots) {
      const rt = data.routines.find((r) => r.id === slot.routineId);
      if (!rt) continue;
      for (const re of rt.exercises) {
        const ex = exerciseMap.get(re.exerciseId);
        if (!ex) continue;
        for (const mw of ex.muscleWeights) {
          muscleSets.set(mw.bodyAreaId, (muscleSets.get(mw.bodyAreaId) ?? 0) + re.targetSets * mw.weight);
        }
        for (const tw of ex.tendonWeights) {
          tendonSets.set(tw.tendonId, (tendonSets.get(tw.tendonId) ?? 0) + re.targetSets * tw.weight);
        }
      }
    }
    return {
      muscles: Array.from(muscleSets.entries())
        .map(([id, sets]) => ({ id, label: BODY_AREAS.find((b) => b.id === id)?.label ?? id, sets: Math.round(sets) }))
        .filter((x) => x.sets > 0)
        .sort((a, b) => b.sets - a.sets),
      tendons: Array.from(tendonSets.entries())
        .map(([id, sets]) => ({ id, label: TENDON_MAP[id]?.displayName ?? id, sets: Math.round(sets) }))
        .filter((x) => x.sets > 0)
        .sort((a, b) => b.sets - a.sets),
    };
  };

  const toggleMode = (mode: ScheduleMode) => {
    if (!activePlan) return;
    activatePlan(activePlan.id, mode, data.activePlan?.pinnedWeekdays, data.activePlan?.missedDayPolicy);
  };

  const toggleWeekday = (dayIdx: number) => {
    if (!activePlan || !data.activePlan) return;
    const cur = data.activePlan.pinnedWeekdays;
    const next = cur.includes(dayIdx) ? cur.filter((d) => d !== dayIdx) : [...cur, dayIdx].sort();
    activatePlan(activePlan.id, 'calendar', next.length > 0 ? next : [1], data.activePlan.missedDayPolicy);
  };

  const setPolicy = (policy: MissedDayPolicy) => {
    if (!activePlan || !data.activePlan) return;
    activatePlan(activePlan.id, data.activePlan.scheduleMode, data.activePlan.pinnedWeekdays, policy);
  };

  const previewStats = previewPlan ? computePlanPreviewStats(previewPlan) : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 14 }}>
        <View>
          <Text className="text-xs font-bold uppercase tracking-widest text-muted">Plans, Routines &amp; Free Log</Text>
          <Text className="text-3xl font-extrabold tracking-tight text-foreground">TRAIN</Text>
        </View>

        {/* Prominent 1-Tap Blank Workout Option */}
        <Pressable
          onPress={handleStartBlank}
          style={({ pressed }) => ({
            backgroundColor: C.surface,
            borderRadius: 20,
            borderWidth: 1.5,
            borderColor: C.citronOutline,
            padding: 15,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            opacity: pressed ? 0.88 : 1,
          })}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ color: C.citron, fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' }}>
              {data.activeSession ? 'Live Session' : 'No Template Needed'}
            </Text>
            <Text style={{ color: C.ink, fontSize: 16, fontWeight: '800', letterSpacing: -0.3 }}>
              {data.activeSession ? `RESUME ${data.activeSession.name.toUpperCase()}` : 'START BLANK WORKOUT'}
            </Text>
            <Text style={{ color: C.secondary, fontSize: 12 }}>
              {data.activeSession
                ? `${data.activeSession.exercises.length} exercise${data.activeSession.exercises.length === 1 ? '' : 's'} in progress`
                : 'Log freely from our 860-move library'}
            </Text>
          </View>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: C.citron,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {data.activeSession ? (
              <Play size={18} color={C.onCitron} fill={C.onCitron} />
            ) : (
              <Plus size={20} color={C.onCitron} strokeWidth={2.8} />
            )}
          </View>
        </Pressable>

        <View className="flex-row flex-wrap gap-2">
          <Chip
            variant={section === 'plans' ? 'primary' : 'secondary'}
            onPress={() => setSection('plans')}>
            <Chip.Label>Plans ({plans.length})</Chip.Label>
          </Chip>
          <Chip
            variant={section === 'routines' ? 'primary' : 'secondary'}
            onPress={() => setSection('routines')}>
            <Chip.Label>Routines ({coreRoutines.length + armorRoutines.length})</Chip.Label>
          </Chip>
          <Chip
            variant="secondary"
            onPress={() => router.push('/tools/exercises')}>
            <Chip.Label>Exercises</Chip.Label>
          </Chip>
        </View>

        {section === 'plans' ? (
          <View className="gap-3">
            <Button size="sm" variant="secondary" onPress={() => setBuilderOpen(true)}>
              <Plus size={14} color={tokens.accent} />
              <Button.Label>Build Custom Plan</Button.Label>
            </Button>

            {/* Scheduling Mode Card (Hybrid Rolling vs Calendar-Bound) */}
            {activePlan && data.activePlan && (
              <Card className="border border-[#E3FF1F]/40 p-4">
                <View className="mb-2 flex-row items-center gap-2">
                  <Calendar size={16} color={tokens.accent} />
                  <Text className="text-sm font-bold text-foreground">Schedule Mode</Text>
                </View>
                <View className="flex-row gap-2">
                  <Button
                    size="sm"
                    variant={data.activePlan.scheduleMode === 'rolling' ? 'primary' : 'secondary'}
                    className="flex-1"
                    onPress={() => toggleMode('rolling')}>
                    <Button.Label>Rolling Queue</Button.Label>
                  </Button>
                  <Button
                    size="sm"
                    variant={data.activePlan.scheduleMode === 'calendar' ? 'primary' : 'secondary'}
                    className="flex-1"
                    onPress={() => toggleMode('calendar')}>
                    <Button.Label>Pin Weekdays</Button.Label>
                  </Button>
                </View>

                {data.activePlan.scheduleMode === 'calendar' && (
                  <View className="mt-3 gap-2.5">
                    <View className="flex-row justify-between">
                      {WEEKDAY_LABELS.map((lbl, idx) => {
                        const active = data.activePlan!.pinnedWeekdays.includes(idx);
                        return (
                          <Pressable
                            key={idx}
                            onPress={() => toggleWeekday(idx)}
                            className={`h-9 w-9 items-center justify-center rounded-full ${
                              active ? 'bg-[#E3FF1F]' : 'bg-surface-secondary'
                            }`}>
                            <Text className={`text-xs font-bold ${active ? 'text-[#0C0C0D]' : 'text-muted'}`}>
                              {lbl}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <View className="flex-row flex-wrap gap-1.5">
                      {(['shift_next', 'roll_window', 'skip'] as MissedDayPolicy[]).map((p) => (
                        <Chip
                          key={p}
                          size="sm"
                          variant={data.activePlan!.missedDayPolicy === p ? 'primary' : 'secondary'}
                          onPress={() => setPolicy(p)}>
                          <Chip.Label>
                            {p === 'shift_next' ? 'Shift Next' : p === 'roll_window' ? 'Roll Window' : 'Skip Missed'}
                          </Chip.Label>
                        </Chip>
                      ))}
                    </View>
                  </View>
                )}
              </Card>
            )}

            {plans.map((p) => {
              const isActive = data.activePlan?.planId === p.id;
              const isCustom = p.id.startsWith('plan_usr_');
              return (
                <Card key={p.id} className={`p-4 ${isActive ? 'border border-[#E3FF1F]/80' : ''}`}>
                  <View className="flex-row items-start justify-between gap-2">
                    <View className="flex-1">
                      <Text className="text-base font-bold text-foreground">{p.name}</Text>
                      <Text className="mt-1 text-xs leading-4 text-muted">{p.description}</Text>
                    </View>
                    <View className="flex-row items-center gap-1.5">
                      {isActive && (
                        <Chip size="sm" variant="soft" color="success">
                          <Chip.Label>Active</Chip.Label>
                        </Chip>
                      )}
                      {isCustom && (
                        <Pressable onPress={() => deleteCustomPlan(p.id)} className="rounded-lg bg-surface-secondary p-1.5">
                          <Trash2 size={14} color="#A9A9AF" />
                        </Pressable>
                      )}
                    </View>
                  </View>
                  <View className="mt-3 flex-row flex-wrap gap-1.5">
                    <Chip size="sm" variant="secondary">
                      <Chip.Label>{p.daysPerWeek} days/wk</Chip.Label>
                    </Chip>
                    <Chip size="sm" variant="secondary">
                      <Chip.Label className="capitalize">{isCustom ? 'Custom' : p.level}</Chip.Label>
                    </Chip>
                    {p.deloadWeek && (
                      <Chip size="sm" variant="soft" color="warning">
                        <Chip.Label>Wk {p.deloadWeek} Deload</Chip.Label>
                      </Chip>
                    )}
                  </View>
                  <View className="mt-3 flex-row gap-2">
                    <Button size="sm" variant="secondary" onPress={() => setPreviewPlan(p)}>
                      <Eye size={13} color={tokens.muted} />
                      <Button.Label>Preview</Button.Label>
                    </Button>
                    {!isActive && (
                      <Button size="sm" className="flex-1" onPress={() => activatePlan(p.id)}>
                        <Button.Label>Activate Plan</Button.Label>
                      </Button>
                    )}
                  </View>
                </Card>
              );
            })}
          </View>
        ) : (
          <View className="gap-3">
            <Button size="sm" variant="secondary" onPress={handleNewRoutine}>
              <Plus size={14} color={tokens.accent} />
              <Button.Label>New Routine</Button.Label>
            </Button>

            {/* Folder Filter Chips */}
            <View className="flex-row flex-wrap gap-1.5">
              {[
                { id: 'all' as const, label: `All (${allActiveRoutines.length})` },
                { id: 'core' as const, label: `Core Splits (${coreRoutines.length})` },
                { id: 'armor' as const, label: `Tendon Armor (${armorRoutines.length})` },
                { id: 'custom' as const, label: `Custom (${customRoutines.length})` },
                { id: 'archived' as const, label: `Archived (${archivedRoutines.length})` },
              ].map((chip) => (
                <Chip
                  key={chip.id}
                  size="sm"
                  variant={folderFilter === chip.id ? 'primary' : 'secondary'}
                  onPress={() => setFolderFilter(chip.id)}>
                  <Chip.Label className="text-[11px]">{chip.label}</Chip.Label>
                </Chip>
              ))}
            </View>

            {(folderFilter === 'all' || folderFilter === 'core') && coreRoutines.length > 0 && (
              <>
                <Text className="text-xs font-bold uppercase tracking-wider text-muted">Core Splits</Text>
                {coreRoutines.map((rt) => (
                  <Card key={rt.id} className="p-4">
                    <View className="flex-row items-center justify-between">
                      <Pressable className="flex-1 pr-2" onPress={() => router.push(`/routine/${rt.id}`)}>
                        <Text className="text-base font-bold text-foreground">{rt.name}</Text>
                        <Text className="text-xs text-muted">
                          {rt.exercises.length} exercises · ~{rt.estimatedMinutes} min
                          {rt.isSystem ? ' · Template' : ' · Custom'}
                        </Text>
                      </Pressable>
                      <View className="flex-row items-center gap-1.5">
                        <Pressable onPress={() => router.push(`/routine/${rt.id}`)} className="rounded-lg bg-surface-secondary p-2">
                          <Pencil size={15} color={tokens.muted} />
                        </Pressable>
                        <Pressable onPress={() => duplicateRoutine(rt.id)} className="rounded-lg bg-surface-secondary p-2">
                          <Copy size={15} color={tokens.muted} />
                        </Pressable>
                        {!rt.isSystem && (
                          <Pressable onPress={() => archiveRoutine(rt.id)} className="rounded-lg bg-surface-secondary p-2">
                            <Archive size={15} color={tokens.muted} />
                          </Pressable>
                        )}
                        <Button size="sm" onPress={() => handleRunRoutine(rt.id)}>
                          <Play size={13} color="#0C0C0D" />
                    <Button.Label>Start</Button.Label>
                        </Button>
                      </View>
                    </View>
                  </Card>
                ))}
              </>
            )}

            {folderFilter === 'custom' && (
              customRoutines.length === 0 ? (
                <Card className="p-5">
                  <Text className="text-center text-xs text-muted">No custom routines yet — tap New Routine above.</Text>
                </Card>
              ) : (
                customRoutines.map((rt) => (
                  <Card key={rt.id} className="p-4">
                    <View className="flex-row items-center justify-between">
                      <Pressable className="flex-1 pr-2" onPress={() => router.push(`/routine/${rt.id}`)}>
                        <Text className="text-base font-bold text-foreground">{rt.name}</Text>
                        <Text className="text-xs text-muted">
                          {rt.exercises.length} exercises · ~{rt.estimatedMinutes} min
                        </Text>
                      </Pressable>
                      <View className="flex-row items-center gap-1.5">
                        <Pressable onPress={() => router.push(`/routine/${rt.id}`)} className="rounded-lg bg-surface-secondary p-2">
                          <Pencil size={15} color={tokens.muted} />
                        </Pressable>
                        <Pressable onPress={() => archiveRoutine(rt.id)} className="rounded-lg bg-surface-secondary p-2">
                          <Archive size={15} color={tokens.muted} />
                        </Pressable>
                        <Button size="sm" onPress={() => handleRunRoutine(rt.id)}>
                          <Play size={13} color="#0C0C0D" />
                    <Button.Label>Start</Button.Label>
                        </Button>
                      </View>
                    </View>
                  </Card>
                ))
              )
            )}

            {(folderFilter === 'all' || folderFilter === 'armor') && armorRoutines.length > 0 && (
              <>
                <View className="mt-2 flex-row items-center gap-1.5">
                  <Shield size={14} color={tokens.accent} />
                  <Text style={{ color: tokens.accent }} className="text-xs font-bold uppercase tracking-wider">
                    Tendon Armor Micro-Routines
                  </Text>
                </View>
                {armorRoutines.map((rt) => (
                  <Card key={rt.id} className="border border-[#303034] p-4">
                    <View className="flex-row items-center justify-between">
                      <Pressable className="flex-1 pr-2" onPress={() => router.push(`/routine/${rt.id}`)}>
                        <Text className="text-base font-bold text-foreground">{rt.name}</Text>
                        <Text className="text-xs text-muted">
                          {rt.exercises.length} exercises · ~{rt.estimatedMinutes} min
                        </Text>
                      </Pressable>
                      <View className="flex-row items-center gap-1.5">
                        <Pressable onPress={() => router.push(`/routine/${rt.id}`)} className="rounded-lg bg-surface-secondary p-2">
                          <Pencil size={15} color={tokens.muted} />
                        </Pressable>
                        <Button size="sm" variant="secondary" onPress={() => handleRunRoutine(rt.id)}>
                          <Play size={13} color={tokens.accent} />
                          <Button.Label>Run</Button.Label>
                        </Button>
                      </View>
                    </View>
                  </Card>
                ))}
              </>
            )}

            {folderFilter === 'archived' && (
              archivedRoutines.length === 0 ? (
                <Card className="p-5">
                  <Text className="text-center text-xs text-muted">No archived routines.</Text>
                </Card>
              ) : (
                archivedRoutines.map((rt) => (
                  <Card key={rt.id} className="p-4 opacity-90">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-1 pr-2">
                        <Text className="text-base font-bold text-foreground">{rt.name}</Text>
                        <Text className="text-xs text-muted">
                          {rt.exercises.length} exercises · Archived
                        </Text>
                      </View>
                      <Button size="sm" variant="secondary" onPress={() => unarchiveRoutine(rt.id)}>
                        <RotateCcw size={13} color={tokens.accent} />
                        <Button.Label>Unarchive</Button.Label>
                      </Button>
                    </View>
                  </Card>
                ))
              )
            )}
          </View>
        )}
      </ScrollView>

      {/* Plan Weekly Volume & Tendon Overlap Preview Modal */}
      <Modal visible={Boolean(previewPlan)} transparent animationType="fade" onRequestClose={() => setPreviewPlan(null)}>
        <SafeAreaView className="flex-1 justify-end bg-black/60">
          <Card className="mx-3 mb-4 max-h-[80%] gap-3 rounded-3xl p-5">
            <ScrollView contentContainerStyle={{ gap: 12 }}>
              <View>
                <Text className="text-lg font-extrabold text-foreground">{previewPlan?.name}</Text>
                <Text className="text-xs text-muted">{previewPlan?.description}</Text>
              </View>
              {previewStats && (
                <>
                  <View>
                    <Text className="mb-1.5 text-[11px] font-bold uppercase text-muted">
                      Weekly Hard Sets / Muscle
                    </Text>
                    <View className="flex-row flex-wrap gap-1.5">
                      {previewStats.muscles.map((m) => (
                        <Chip key={m.id} size="sm" variant="secondary">
                          <Chip.Label className="text-[10px]">
                            {m.label}: {m.sets}
                          </Chip.Label>
                        </Chip>
                      ))}
                    </View>
                  </View>
                  <View>
                    <Text className="mb-1.5 text-[11px] font-bold uppercase text-[#E3FF1F]">
                      Tendon Anchor Load Exposure
                    </Text>
                    <View className="gap-1.5">
                      {previewStats.tendons.slice(0, 5).map((t) => (
                        <View key={t.id} className="flex-row items-center justify-between rounded-xl bg-surface-secondary px-3 py-2">
                          <Text className="text-xs font-medium text-foreground">{t.label}</Text>
                          <Text className={`text-xs font-bold ${t.sets >= 14 ? 'text-[#E3FF1F]' : 'text-[#E3FF1F]'}`}>
                            {t.sets} eff. sets{t.sets >= 14 ? ' (High)' : ''}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </>
              )}
              <View className="flex-row gap-2 pt-2">
                <Button variant="secondary" className="flex-1" onPress={() => setPreviewPlan(null)}>
                  <Button.Label>Close</Button.Label>
                </Button>
                {previewPlan && data.activePlan?.planId !== previewPlan.id && (
                  <Button
                    className="flex-1"
                    onPress={() => {
                      activatePlan(previewPlan.id);
                      setPreviewPlan(null);
                    }}>
                    <Button.Label>Activate</Button.Label>
                  </Button>
                )}
              </View>
            </ScrollView>
          </Card>
        </SafeAreaView>
      </Modal>

      {/* Custom Multi-Week Plan Builder Modal */}
      <Modal visible={builderOpen} transparent animationType="fade" onRequestClose={() => setBuilderOpen(false)}>
        <SafeAreaView className="flex-1 justify-end bg-black/60">
          <Card className="mx-3 mb-4 max-h-[82%] gap-3 rounded-3xl p-5">
            <ScrollView contentContainerStyle={{ gap: 12 }}>
              <Text className="text-lg font-extrabold text-foreground">Build Custom Plan</Text>
              <View>
                <Text className="mb-1 text-xs font-bold uppercase text-muted">Plan Name</Text>
                <Input className="border border-[#303034]" value={planName} onChangeText={setPlanName} />
              </View>
              <View className="flex-row gap-2">
                <View className="min-w-0 flex-1">
                  <Text className="mb-1 text-xs font-bold uppercase text-muted">Description</Text>
                  <Input
                    className="border border-[#303034]"
                    style={{ width: '100%', minWidth: 0 }}
                    value={planDesc}
                    onChangeText={setPlanDesc}
                  />
                </View>
                <View className="w-20">
                  <Text className="mb-1 text-xs font-bold uppercase text-muted">Deload Wk</Text>
                  <Input
                    className="border border-[#303034] text-center"
                    style={{ width: '100%', minWidth: 0 }}
                    keyboardType="number-pad"
                    value={planDeloadWk}
                    onChangeText={setPlanDeloadWk}
                  />
                </View>
              </View>
              <View>
                <Text className="mb-1.5 text-xs font-bold uppercase text-muted">
                  Select Routines ({planSlots.length} days/cycle)
                </Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {allActiveRoutines.map((rt) => {
                    const selected = planSlots.includes(rt.id);
                    return (
                      <Chip
                        key={rt.id}
                        size="sm"
                        variant={selected ? 'primary' : 'secondary'}
                        onPress={() => toggleSlotRoutine(rt.id)}>
                        <Chip.Label className="text-[10px]">{rt.name}</Chip.Label>
                      </Chip>
                    );
                  })}
                </View>
              </View>
              <View className="flex-row gap-2 pt-2">
                <Button variant="secondary" className="flex-1" onPress={() => setBuilderOpen(false)}>
                  <Button.Label>Cancel</Button.Label>
                </Button>
                <Button className="flex-1" isDisabled={planSlots.length === 0 || !planName.trim()} onPress={handleSaveCustomPlan}>
                  <Button.Label>Create & Activate</Button.Label>
                </Button>
              </View>
            </ScrollView>
          </Card>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
