import { useRouter } from 'expo-router';
import { Button, Card, Chip, Input } from 'heroui-native';
import {
  Award,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  ListChecks,
  Pencil,
  RotateCcw,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { WeeklyRingsStrip } from '@/components/bodygraph/WeeklyRingsStrip';
import { WeeklyVolumeBarChart } from '@/components/charts/SinewCharts';
import { formatWeight, fromGrams, toGrams } from '@/engines/calc';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { buildWorkoutsCsv, exportTextFile } from '@/services/exportService';
import { useSinew, type SessionExercise, type WorkoutSession } from '@/store/sinewStore';
import { computeWeeklyRecap } from '@/store/slices/weeklyStats';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export default function HistoryScreen() {
  const router = useRouter();
  const {
    data,
    exerciseMap,
    getWeeklyVolumeSeries,
    deletePastSession,
    updatePastSessionMeta,
    updatePastSessionSets,
    repeatPastSession,
    saveSessionAsRoutine,
    clearImportedSessions,
  } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);

  const unit = data.profile.preferredUnit;
  const weekStartsMon = data.profile.weekStartDay === 1;
  const weekly = getWeeklyVolumeSeries();
  const importedCount = data.sessions.filter((s) => s.isImported).length;

  const [editingSession, setEditingSession] = useState<WorkoutSession | null>(null);
  const [editName, setEditName] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Past Session Set Editor Modal
  const [editingSetsSession, setEditingSetsSession] = useState<WorkoutSession | null>(null);
  const [draftExercises, setDraftExercises] = useState<SessionExercise[]>([]);

  // Monthly calendar state
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const sessionCountByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of data.sessions) {
      map.set(s.workoutDate, (map.get(s.workoutDate) ?? 0) + 1);
    }
    return map;
  }, [data.sessions]);

  const calendarCells = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const rawDay = first.getDay(); // 0=Sun..6=Sat
    const leadingBlanks = weekStartsMon ? (rawDay + 6) % 7 : rawDay;
    const cells: Array<{ key: string; day: number | null; count: number }> = [];
    for (let i = 0; i < leadingBlanks; i++) cells.push({ key: `b_${i}`, day: null, count: 0 });
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ key: dateStr, day: d, count: sessionCountByDate.get(dateStr) ?? 0 });
    }
    return cells;
  }, [calYear, calMonth, weekStartsMon, sessionCountByDate]);

  const shiftMonth = (delta: number) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalYear(d.getFullYear());
    setCalMonth(d.getMonth());
  };

  const handleExportCsv = async () => {
    const rows = data.sessions.flatMap((ses) =>
      ses.exercises.flatMap((se) =>
        se.sets
          .filter((s) => s.isCompleted)
          .map((s) => ({
            sessionId: ses.id,
            workoutDate: ses.workoutDate,
            sessionName: ses.name,
            exerciseName: exerciseMap.get(se.exerciseId)?.name ?? se.exerciseId,
            setIndex: s.setIndex,
            setType: s.setType,
            side: s.side,
            weightG: s.weightG,
            reps: s.reps,
            durationSec: s.durationSec,
            rpe: s.rpe,
            painScore: s.painScore,
            volumeG: s.setVolumeG,
          }))
      )
    );
    const csv = buildWorkoutsCsv(rows, unit);
    await exportTextFile(`sinew-workouts-${unit}.csv`, csv, 'text/csv');
  };

  const openEdit = (ses: WorkoutSession) => {
    setEditingSession(ses);
    setEditName(ses.name);
    setEditDate(ses.workoutDate);
    setEditNotes(ses.notes);
  };

  const saveEdit = () => {
    if (!editingSession) return;
    updatePastSessionMeta(editingSession.id, {
      name: editName.trim() || editingSession.name,
      workoutDate: editDate.trim() || editingSession.workoutDate,
      notes: editNotes.trim(),
    });
    setEditingSession(null);
    showToast('Workout details updated');
  };

  const openEditSets = (ses: WorkoutSession) => {
    setEditingSetsSession(ses);
    setDraftExercises(ses.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s })) })));
  };

  const patchDraftSet = (seId: string, setId: string, patch: { weightG?: number | null; reps?: number | null; durationSec?: number | null }) => {
    setDraftExercises((prev) =>
      prev.map((se) =>
        se.id === seId
          ? { ...se, sets: se.sets.map((st) => (st.id === setId ? { ...st, ...patch } : st)) }
          : se
      )
    );
  };

  const saveEditedSets = () => {
    if (!editingSetsSession) return;
    updatePastSessionSets(editingSetsSession.id, draftExercises);
    setEditingSetsSession(null);
    showToast('Past sets updated & PRs recalculated');
  };

  const visibleSessions = selectedDate
    ? data.sessions.filter((s) => s.workoutDate === selectedDate)
    : data.sessions;

  const weekdayHeaders = weekStartsMon
    ? ['M', 'T', 'W', 'T', 'F', 'S', 'S']
    : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const weeklyRecap = useMemo(
    () =>
      computeWeeklyRecap({
        sessions: data.sessions,
        tendonStates: data.tendonStates,
        nowMs: Date.now(),
        weekStartDay: data.profile.weekStartDay,
      }),
    [data.sessions, data.tendonStates, data.profile.weekStartDay]
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 16 }}>
        <View className="flex-row flex-wrap items-end justify-between gap-2.5">
          <View style={{ minWidth: 140 }}>
            <Text className="text-xs font-bold uppercase tracking-widest text-muted">Logs & Exports</Text>
            <Text className="text-3xl font-extrabold tracking-tight text-foreground">PROGRESS</Text>
          </View>
          <View className="flex-row flex-wrap items-center gap-1.5">
            <Button size="sm" variant="secondary" onPress={() => router.push('/tools/awards')}>
              <Award size={14} color="#E3FF1F" />
              <Button.Label>Awards</Button.Label>
            </Button>
            <Button size="sm" variant="secondary" onPress={() => router.push('/tools/import')}>
              <Upload size={14} color="#A9A9AF" />
              <Button.Label>Import</Button.Label>
            </Button>
            <Button size="sm" variant="secondary" onPress={handleExportCsv}>
              <Download size={14} color="#E3FF1F" />
              <Button.Label>CSV</Button.Label>
            </Button>
          </View>
        </View>

        {/* Weekly Rings & Sunday Brief Recap Card */}
        <Card className="gap-3 p-4">
          <View className="flex-row items-center justify-between gap-2">
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text className="text-[10px] font-bold uppercase tracking-widest text-[#E3FF1F]">
                Weekly Recap · {weeklyRecap.weekLabel}
              </Text>
              <Text className="text-sm font-extrabold text-foreground">
                {weeklyRecap.daysTrained} day{weeklyRecap.daysTrained === 1 ? '' : 's'} trained · {weeklyRecap.totalPrs} PR{weeklyRecap.totalPrs === 1 ? '' : 's'}
              </Text>
            </View>
            <Text style={{ flexShrink: 0 }} className="text-xs font-extrabold text-[#5EEAD4]">
              {formatWeight(weeklyRecap.totalVolumeG, unit)}
            </Text>
          </View>
          <WeeklyRingsStrip days={weeklyRecap.dailyRings} paletteMode={data.bodyDisplayPrefs.rankPaletteMode} />
        </Card>

        {toast && (
          <Card className="border border-[#E3FF1F]/60 px-4 py-2.5">
            <Text style={{ color: tokens.accent }} className="text-xs font-semibold">{toast}</Text>
          </Card>
        )}

        {importedCount > 0 && (
          <Card className="flex-row items-center justify-between gap-3 border border-[#303034] p-3.5">
            <Text className="flex-1 text-xs text-muted">
              {importedCount} imported session{importedCount === 1 ? '' : 's'} shown below.
            </Text>
            <Button size="sm" variant="danger-soft" onPress={clearImportedSessions}>
              <Button.Label>Clear Imported</Button.Label>
            </Button>
          </Card>
        )}

        {/* Monthly Workout Calendar Heatmap */}
        <Card className="gap-2.5 p-4">
          <View className="flex-row items-center justify-between">
            <Pressable onPress={() => shiftMonth(-1)} className="rounded-lg bg-surface-secondary p-1.5">
              <ChevronLeft size={16} color={tokens.icon} />
            </Pressable>
            <Text className="text-sm font-bold text-foreground">
              {MONTH_NAMES[calMonth]} {calYear}
            </Text>
            <Pressable onPress={() => shiftMonth(1)} className="rounded-lg bg-surface-secondary p-1.5">
              <ChevronRight size={16} color={tokens.icon} />
            </Pressable>
          </View>

          <View className="flex-row">
            {weekdayHeaders.map((w, i) => (
              <Text key={`${w}_${i}`} className="w-[14.28%] text-center text-[10px] font-bold text-muted">
                {w}
              </Text>
            ))}
          </View>

          <View className="flex-row flex-wrap">
            {calendarCells.map((cell) => {
              if (cell.day === null) return <View key={cell.key} className="h-8 w-[14.28%]" />;
              const isSelected = selectedDate === cell.key;
              const bg =
                cell.count >= 2
                  ? '#E3FF1F'
                  : cell.count === 1
                    ? 'rgba(227,255,31,0.22)'
                    : 'transparent';
              return (
                <Pressable
                  key={cell.key}
                  onPress={() => setSelectedDate(isSelected ? null : cell.key)}
                  className="h-8 w-[14.28%] items-center justify-center p-0.5">
                  <View
                    style={{
                      backgroundColor: bg,
                      borderColor: isSelected ? tokens.accent : 'transparent',
                      borderWidth: isSelected ? 1.5 : 0,
                    }}
                    className="h-7 w-7 items-center justify-center rounded-full">
                    <Text
                      style={{
                        color:
                          cell.count >= 2
                            ? '#0C0C0D'
                            : cell.count === 1
                              ? '#E3FF1F'
                              : '#6C6C73',
                      }}
                      className="text-[11px] font-bold">
                      {cell.day}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {selectedDate && (
            <Pressable onPress={() => setSelectedDate(null)} className="self-center pt-1">
              <Text style={{ color: tokens.accent }} className="text-[11px] font-semibold">
                Showing {selectedDate} · Clear filter
              </Text>
            </Pressable>
          )}
        </Card>

        {/* Weekly Volume Bar Chart */}
        <Card className="p-4">
          <Text className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">
            6-Week Tonnage ({unit.toUpperCase()})
          </Text>
          <WeeklyVolumeBarChart data={weekly} unitLabel={unit} />
        </Card>

        {/* Past Workouts List */}
        {visibleSessions.length === 0 ? (
          <Card className="items-center p-6">
            <Text className="text-sm font-semibold text-foreground">
              {selectedDate ? `No workouts on ${selectedDate}` : 'No workouts logged yet'}
            </Text>
            <Text className="mt-1 text-center text-xs text-muted">
              {selectedDate
                ? 'Tap another highlighted day or clear the date filter.'
                : 'Log from Today/Train or import Strong/Hevy CSV history to unlock PRs and charts.'}
            </Text>
          </Card>
        ) : (
          <View className="gap-3">
            {visibleSessions.map((ses) => {
              const prCount = ses.exercises
                .flatMap((e) => e.sets)
                .filter((s) => s.isPrE1rm || s.isPrVolume).length;
              return (
                <Card key={ses.id} className="gap-2.5 p-4">
                  <View className="flex-row items-start justify-between">
                    <View className="flex-1 pr-2">
                      <View className="flex-row flex-wrap items-center gap-1.5">
                        <Text className="text-base font-bold text-foreground">{ses.name}</Text>
                        {ses.isImported && (
                          <Chip size="sm" variant="soft" color="accent">
                            <Chip.Label className="text-[10px]">Imported</Chip.Label>
                          </Chip>
                        )}
                      </View>
                      <Text className="text-xs text-muted">
                        {ses.workoutDate} · {ses.totalWorkingSets} sets ·{' '}
                        {Math.round(fromGrams(ses.totalVolumeG, unit, 0)).toLocaleString()} {unit}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-1">
                      {prCount > 0 && (
                        <Chip size="sm" variant="soft" color="warning">
                          <Trophy size={10} color="#E3FF1F" />
                          <Chip.Label>{prCount} PR</Chip.Label>
                        </Chip>
                      )}
                      <Pressable onPress={() => openEditSets(ses)} className="rounded-lg bg-surface-secondary p-1.5">
                        <ListChecks size={14} color={tokens.accent} />
                      </Pressable>
                      <Pressable onPress={() => openEdit(ses)} className="rounded-lg bg-surface-secondary p-1.5">
                        <Pencil size={14} color={tokens.muted} />
                      </Pressable>
                      <Pressable onPress={() => deletePastSession(ses.id)} className="rounded-lg bg-surface-secondary p-1.5">
                        <Trash2 size={14} color="#A9A9AF" />
                      </Pressable>
                    </View>
                  </View>

                  {Boolean(ses.notes) && (
                    <Text className="text-xs italic text-muted">{ses.notes}</Text>
                  )}

                  <View className="gap-1">
                    {ses.exercises.slice(0, 4).map((se) => (
                      <Pressable
                        key={se.id}
                        onPress={() => router.push(`/exercise/${se.exerciseId}`)}>
                        <Text className="text-xs text-muted">
                          • {exerciseMap.get(se.exerciseId)?.name ?? se.exerciseId} (
                          {se.sets.filter((s) => s.isCompleted).length} sets)
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <View className="flex-row gap-2 border-t border-[#303034]/60 pt-2.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                      onPress={() => {
                        repeatPastSession(ses.id);
                        router.push('/workout/active');
                      }}>
                      <RotateCcw size={13} color={tokens.accent} />
                      <Button.Label>Repeat</Button.Label>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="flex-1"
                      onPress={() => {
                        const created = saveSessionAsRoutine(ses.id);
                        if (created) showToast(`Saved "${created.name}" to Routines`);
                      }}>
                      <BookmarkPlus size={13} color="#E3FF1F" />
                      <Button.Label>Save Routine</Button.Label>
                    </Button>
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Edit Past Session Metadata Modal */}
      <Modal visible={Boolean(editingSession)} transparent animationType="fade" onRequestClose={() => setEditingSession(null)}>
        <SafeAreaView className="flex-1 justify-end bg-black/60">
          <Card className="mx-3 mb-4 gap-3 rounded-3xl p-5">
            <Text className="text-lg font-bold text-foreground">Edit Workout Details</Text>
            <View>
              <Text className="mb-1 text-xs font-bold uppercase text-muted">Name</Text>
              <Input className="border border-[#303034]" value={editName} onChangeText={setEditName} />
            </View>
            <View>
              <Text className="mb-1 text-xs font-bold uppercase text-muted">Date (YYYY-MM-DD)</Text>
              <Input className="border border-[#303034]" value={editDate} onChangeText={setEditDate} placeholder="2026-12-30" />
            </View>
            <View>
              <Text className="mb-1 text-xs font-bold uppercase text-muted">Notes</Text>
              <Input className="border border-[#303034]" value={editNotes} onChangeText={setEditNotes} placeholder="Felt crisp, good bar speed..." />
            </View>
            <View className="flex-row gap-2">
              <Button variant="secondary" className="flex-1" onPress={() => setEditingSession(null)}>
                <Button.Label>Cancel</Button.Label>
              </Button>
              <Button className="flex-1" onPress={saveEdit}>
                <Button.Label>Save Changes</Button.Label>
              </Button>
            </View>
          </Card>
        </SafeAreaView>
      </Modal>

      {/* Edit Past Session Sets Modal (triggers full recalc of PRs & ACWR!) */}
      <Modal visible={Boolean(editingSetsSession)} transparent animationType="fade" onRequestClose={() => setEditingSetsSession(null)}>
        <SafeAreaView className="flex-1 justify-end bg-black/60">
          <Card className="mx-3 mb-4 max-h-[82%] gap-3 rounded-3xl p-5">
            <Text className="text-lg font-bold text-foreground">
              Edit Sets · {editingSetsSession?.name}
            </Text>
            <Text className="text-xs text-muted">
              Saving runs full PR, volume, and tendon ACWR recalculation.
            </Text>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              {draftExercises.map((se) => {
                const ex = exerciseMap.get(se.exerciseId);
                const isTimed = ex?.loadMode === 'timed';
                return (
                  <View key={se.id} className="gap-1.5 rounded-xl bg-surface-secondary p-3">
                    <Text className="text-xs font-bold text-foreground">{ex?.name ?? se.exerciseId}</Text>
                    {se.sets.map((st) => (
                      <View key={st.id} className="flex-row items-center gap-2">
                        <Text className="w-6 text-[11px] font-bold text-muted">{st.setIndex + 1}</Text>
                        {isTimed ? (
                          <Input
                            className="h-8 flex-1 border border-[#303034] text-center text-xs"
                            style={{ width: '100%', minWidth: 0 }}
                            keyboardType="number-pad"
                            value={st.durationSec ? String(st.durationSec) : ''}
                            onChangeText={(txt) => {
                              const n = Number(txt);
                              patchDraftSet(se.id, st.id, { durationSec: Number.isFinite(n) ? n : null });
                            }}
                          />
                        ) : (
                          <>
                            <Input
                              className="h-8 flex-1 border border-[#303034] text-center text-xs"
                              style={{ width: '100%', minWidth: 0 }}
                              keyboardType="decimal-pad"
                              value={st.weightG ? String(fromGrams(st.weightG, unit, 1)) : ''}
                              onChangeText={(txt) => {
                                const n = Number(txt);
                                patchDraftSet(se.id, st.id, {
                                  weightG: Number.isFinite(n) && n >= 0 ? toGrams(n, unit) : null,
                                });
                              }}
                            />
                            <Input
                              className="h-8 flex-1 border border-[#303034] text-center text-xs"
                              style={{ width: '100%', minWidth: 0 }}
                              keyboardType="number-pad"
                              value={st.reps ? String(st.reps) : ''}
                              onChangeText={(txt) => {
                                const n = Number(txt);
                                patchDraftSet(se.id, st.id, { reps: Number.isFinite(n) ? n : null });
                              }}
                            />
                          </>
                        )}
                      </View>
                    ))}
                  </View>
                );
              })}
            </ScrollView>
            <View className="flex-row gap-2">
              <Button variant="secondary" className="flex-1" onPress={() => setEditingSetsSession(null)}>
                <Button.Label>Cancel</Button.Label>
              </Button>
              <Button className="flex-1" onPress={saveEditedSets}>
                <Button.Label>Save & Recalc</Button.Label>
              </Button>
            </View>
          </Card>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
