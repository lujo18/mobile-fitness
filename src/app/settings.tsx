import * as DocumentPicker from 'expo-document-picker';
import { useRouter } from 'expo-router';
import { Button, Card, Chip, Input } from 'heroui-native';
import {
  Calculator,
  Camera,
  ChevronLeft,
  Database,
  Download,
  Dumbbell,
  Palette,
  Ruler,
  ShieldCheck,
  Sparkles,
  Timer,
  Trash2,
  Upload,
  User,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, SafeAreaView, ScrollView, Switch, Text, View } from 'react-native';

import { fromGrams, toGrams } from '@/engines/calc';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { exportTextFile } from '@/services/exportService';
import { useSinew } from '@/store/sinewStore';
import type {
  EquipmentAccess,
  GoalTag,
  RankCurveSex,
  Sex,
  TendonMode,
  ThemeMode,
  TimerFeedback,
  WeightUnit,
} from '@/types/domain';

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'oled', label: 'OLED' },
];

const GOAL_OPTIONS: Array<{ value: GoalTag; label: string }> = [
  { value: 'strength', label: 'Strength' },
  { value: 'hypertrophy', label: 'Hypertrophy' },
  { value: 'hybrid', label: 'Longevity' },
  { value: 'tendon_armor', label: 'Tendon Armor' },
  { value: 'home', label: 'Home' },
];

const EQUIP_OPTIONS: Array<{ value: EquipmentAccess; label: string }> = [
  { value: 'commercial', label: 'Commercial' },
  { value: 'home_barbell', label: 'Home Bar' },
  { value: 'dumbbells', label: 'Dumbbells' },
  { value: 'bodyweight', label: 'Bodyweight' },
];

function computeCurrentStreakWeeks(dates: string[]): number {
  if (dates.length === 0) return 0;
  const weekKey = (iso: string) => {
    const d = new Date(`${iso}T12:00:00`);
    const jan1 = new Date(d.getFullYear(), 0, 1);
    const week = Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7);
    return `${d.getFullYear()}-W${week}`;
  };
  const set = new Set(dates.map(weekKey));
  let streak = 0;
  const cur = new Date();
  for (let i = 0; i < 104; i++) {
    const d = new Date(cur.getTime() - i * 7 * 86400000);
    const k = weekKey(d.toISOString().slice(0, 10));
    if (set.has(k)) streak++;
    else if (i > 0) break;
  }
  return streak;
}

export default function SettingsScreen() {
  const router = useRouter();
  const {
    data,
    storageBackend,
    currentBodyweightG,
    updateProfile,
    updateEquipmentProfile,
    logBodyweight,
    clearImportedSessions,
    restoreBackupJson,
    resetAllData,
  } = useSinew();
  const p = data.profile;
  const eq = data.equipmentProfile;
  const tokens = useSyncUniwindTheme(p.themeMode);

  const [nameDraft, setNameDraft] = useState(p.displayName ?? '');
  const [ageDraft, setAgeDraft] = useState(String(p.ageYears));
  const [bwDraft, setBwDraft] = useState(String(fromGrams(currentBodyweightG, p.preferredUnit, 1)));
  const [confirmReset, setConfirmReset] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const lifetimeStats = useMemo(() => {
    const totalWorkouts = data.sessions.length;
    const totalVolumeG = data.sessions.reduce((acc, s) => acc + s.totalVolumeG, 0);
    const totalVolume = Math.round(fromGrams(totalVolumeG, p.preferredUnit, 0));
    const totalPrs = data.sessions.reduce(
      (acc, s) =>
        acc +
        s.exercises.reduce((ea, ex) => ea + ex.sets.filter((st) => st.isPrE1rm || st.isPrVolume).length, 0),
      0
    );
    const verifiedTendons = Object.values(data.tendonStates).filter(
      (t) => t.confidence === 'verified' || t.confidence === 'calibrated'
    ).length;
    const streakWeeks = computeCurrentStreakWeeks(data.sessions.map((s) => s.workoutDate));
    const importedCount = data.sessions.filter((s) => s.isImported).length;
    return { totalWorkouts, totalVolume, totalPrs, verifiedTendons, streakWeeks, importedCount };
  }, [data.sessions, data.tendonStates, p.preferredUnit]);

  const togglePlate = (unit: WeightUnit, size: number) => {
    const cur = eq.plates[unit];
    const next = cur.includes(size)
      ? cur.filter((x) => x !== size)
      : [...cur, size].sort((a, b) => b - a);
    if (next.length === 0) return;
    updateEquipmentProfile({ plates: { ...eq.plates, [unit]: next } });
  };

  const handleExportJson = async () => {
    await exportTextFile('sinew-backup.json', JSON.stringify(data, null, 2), 'application/json');
    setBackupStatus({ ok: true, msg: 'JSON backup exported.' });
  };

  const handleRestoreJson = async () => {
    setBackupStatus(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/plain'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const text =
        Platform.OS === 'web' && asset.file
          ? await asset.file.text()
          : await (await fetch(asset.uri)).text();
      const out = restoreBackupJson(text);
      setBackupStatus(
        out.ok
          ? { ok: true, msg: `Restored backup (${out.sessionsCount ?? 0} sessions).` }
          : { ok: false, msg: out.error ?? 'Restore failed.' }
      );
    } catch {
      setBackupStatus({ ok: false, msg: 'Could not read backup file.' });
    }
  };

  const currentBarVal = fromGrams(eq.barWeightG, p.preferredUnit, 1);
  const currentCableVal = fromGrams(eq.cableIncrementG, p.preferredUnit, 2);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 64, gap: 16 }}>
        <View className="flex-row items-center justify-between gap-2">
          <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
            <Pressable onPress={() => router.back()} className="shrink-0 rounded-full bg-surface-secondary p-2">
              <ChevronLeft size={20} color={tokens.icon} />
            </Pressable>
            <Text className="min-w-0 flex-1 text-xl font-extrabold text-foreground" numberOfLines={1}>
              PROFILE &amp; SETTINGS
            </Text>
          </View>
          <View className="shrink-0">
            <Chip size="sm" variant="soft" color={storageBackend === 'sqlite' ? 'success' : 'default'}>
              <Database size={11} color={storageBackend === 'sqlite' ? '#E3FF1F' : tokens.muted} />
              <Chip.Label className="text-[10px]">
                {storageBackend === 'sqlite' ? 'SQLite' : 'Local Web'}
              </Chip.Label>
            </Chip>
          </View>
        </View>

        {/* PROFILE IDENTITY CARD */}
        <Card className="gap-3.5 p-4">
          <View className="flex-row items-center gap-3">
            <View className="h-12 w-12 items-center justify-center rounded-full bg-[#E3FF1F]/16">
              <User size={22} color={tokens.accent} />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="text-lg font-extrabold text-foreground" numberOfLines={1}>
                {p.displayName?.trim() || 'Sinew Athlete'}
              </Text>
              <Text className="text-xs text-muted capitalize">
                {(p.primaryGoal ?? 'hybrid').replace('_', ' ')} · {p.daysPerWeekGoal ?? 4}d/wk ·{' '}
                {(p.equipmentAccess ?? 'commercial').replace('_', ' ')}
              </Text>
            </View>
          </View>

          {/* Lifetime Stats Grid */}
          <View className="flex-row flex-wrap gap-2">
            {[
              { label: 'Workouts', value: String(lifetimeStats.totalWorkouts) },
              {
                label: `Volume (${p.preferredUnit})`,
                value:
                  lifetimeStats.totalVolume >= 1000
                    ? `${(lifetimeStats.totalVolume / 1000).toFixed(1)}k`
                    : String(lifetimeStats.totalVolume),
              },
              { label: 'Streak', value: `${lifetimeStats.streakWeeks}w` },
              { label: 'PRs', value: String(lifetimeStats.totalPrs) },
              { label: 'Cal. Tendons', value: `${lifetimeStats.verifiedTendons}/8` },
            ].map((stat) => (
              <View
                key={stat.label}
                className="min-w-[30%] flex-1 rounded-xl bg-surface-secondary px-2.5 py-2">
                <Text className="text-[10px] font-bold uppercase text-muted">{stat.label}</Text>
                <Text className="mt-0.5 text-sm font-extrabold text-foreground">{stat.value}</Text>
              </View>
            ))}
          </View>

          {/* Display Name */}
          <View className="flex-row items-center gap-2">
            <View className="min-w-0 flex-1">
              <Input
                className="border border-[#303034]"
                style={{ width: '100%', minWidth: 0 }}
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder="Display name"
              />
            </View>
            <Button
              size="sm"
              variant="secondary"
              onPress={() => updateProfile({ displayName: nameDraft.trim() })}>
              <Button.Label>Save</Button.Label>
            </Button>
          </View>

          {/* Inline Bodyweight Quick Log */}
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row items-center gap-2">
              <Text className="text-xs font-semibold text-muted">
                Current BW ({fromGrams(currentBodyweightG, p.preferredUnit, 1)} {p.preferredUnit})
              </Text>
              <Pressable onPress={() => router.push('/tools/measurements')}>
                <Text className="text-xs font-bold text-[#E3FF1F]">Trends →</Text>
              </Pressable>
            </View>
            <View className="flex-row items-center gap-2">
              <View className="w-20">
                <Input
                  className="border border-[#303034] text-center"
                  style={{ width: '100%', minWidth: 0 }}
                  keyboardType="decimal-pad"
                  value={bwDraft}
                  onChangeText={setBwDraft}
                />
              </View>
              <Button
                size="sm"
                variant="secondary"
                onPress={() => {
                  const n = Number(bwDraft);
                  if (Number.isFinite(n) && n > 30) logBodyweight(n, p.preferredUnit);
                }}>
                <Button.Label>Log</Button.Label>
              </Button>
            </View>
          </View>

          {/* Goal, Days/Wk, Equipment */}
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Primary Goal</Text>
            <View className="flex-row flex-wrap gap-1.5">
              {GOAL_OPTIONS.map((g) => (
                <Chip
                  key={g.value}
                  size="sm"
                  variant={(p.primaryGoal ?? 'hybrid') === g.value ? 'primary' : 'secondary'}
                  onPress={() => updateProfile({ primaryGoal: g.value })}>
                  <Chip.Label>{g.label}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>

          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-xs font-semibold text-muted">Weekly Goal</Text>
            <View className="flex-row gap-1.5">
              {[2, 3, 4, 5, 6].map((d) => (
                <Chip
                  key={d}
                  size="sm"
                  variant={(p.daysPerWeekGoal ?? 4) === d ? 'primary' : 'secondary'}
                  onPress={() => updateProfile({ daysPerWeekGoal: d })}>
                  <Chip.Label>{d}d</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>

          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Equipment Access</Text>
            <View className="flex-row flex-wrap gap-1.5">
              {EQUIP_OPTIONS.map((o) => (
                <Chip
                  key={o.value}
                  size="sm"
                  variant={(p.equipmentAccess ?? 'commercial') === o.value ? 'primary' : 'secondary'}
                  onPress={() => updateProfile({ equipmentAccess: o.value })}>
                  <Chip.Label>{o.label}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
        </Card>

        {/* APPEARANCE & ACCESSIBILITY */}
        <Card className="gap-3 p-4">
          <View className="flex-row items-center gap-2">
            <Palette size={16} color={tokens.accent} />
            <Text className="text-sm font-bold text-foreground">Appearance & Accessibility</Text>
          </View>
          <View className="flex-row flex-wrap gap-2">
            {THEME_OPTIONS.map((opt) => (
              <Chip
                key={opt.value}
                size="sm"
                variant={p.themeMode === opt.value ? 'primary' : 'secondary'}
                onPress={() => updateProfile({ themeMode: opt.value })}>
                <Chip.Label>{opt.label}</Chip.Label>
              </Chip>
            ))}
          </View>
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-sm text-foreground">In-app numeric keypad</Text>
              <Text className="text-[11px] text-muted">Custom gym keypad with steppers, RIR & Pain chips</Text>
            </View>
            <Switch
              value={Boolean(p.useCustomKeypad)}
              onValueChange={(v) => updateProfile({ useCustomKeypad: v })}
            />
          </View>
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-sm text-foreground">High-contrast logger digits</Text>
              <Text className="text-[11px] text-muted">Larger, bolder set numbers in dim gyms</Text>
            </View>
            <Switch
              value={Boolean(p.highContrastDigits)}
              onValueChange={(v) => updateProfile({ highContrastDigits: v })}
            />
          </View>
        </Card>

        {/* RANK STANDARDS & TENDON MODE */}
        <Card className="gap-3 p-4">
          <Text className="text-sm font-bold text-foreground">Rank Standards & Tendon Mode</Text>
          <View className="flex-row items-center justify-between">
            <Text className="text-sm text-muted">Age (years)</Text>
            <View className="flex-row items-center gap-2">
              <View className="w-16">
                <Input
                  className="border border-[#303034] text-center"
                  style={{ width: '100%', minWidth: 0 }}
                  keyboardType="number-pad"
                  value={ageDraft}
                  onChangeText={setAgeDraft}
                />
              </View>
              <Button
                size="sm"
                variant="secondary"
                onPress={() => {
                  const n = Number(ageDraft);
                  if (Number.isFinite(n) && n >= 13 && n <= 110) updateProfile({ ageYears: Math.round(n) });
                }}>
                <Button.Label>Set</Button.Label>
              </Button>
            </View>
          </View>

          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Sex</Text>
            <View className="flex-row gap-2">
              {(['male', 'female', 'other'] as Sex[]).map((s) => (
                <Chip
                  key={s}
                  size="sm"
                  variant={p.sex === s ? 'primary' : 'secondary'}
                  onPress={() =>
                    updateProfile({
                      sex: s,
                      rankCurveSex: s === 'other' ? 'midpoint' : s,
                    })
                  }>
                  <Chip.Label className="capitalize">{s}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>

          {p.sex === 'other' && (
            <View>
              <Text className="mb-1.5 text-xs font-semibold text-muted">Reference Rank Curve</Text>
              <View className="flex-row gap-2">
                {(['midpoint', 'male', 'female'] as RankCurveSex[]).map((r) => (
                  <Chip
                    key={r}
                    size="sm"
                    variant={p.rankCurveSex === r ? 'primary' : 'secondary'}
                    onPress={() => updateProfile({ rankCurveSex: r })}>
                    <Chip.Label className="capitalize">{r}</Chip.Label>
                  </Chip>
                ))}
              </View>
            </View>
          )}

          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Default Unit</Text>
            <View className="flex-row gap-2">
              {(['lb', 'kg'] as WeightUnit[]).map((u) => (
                <Chip
                  key={u}
                  size="sm"
                  variant={p.preferredUnit === u ? 'primary' : 'secondary'}
                  onPress={() => {
                    updateProfile({ preferredUnit: u });
                    setBwDraft(String(fromGrams(currentBodyweightG, u, 1)));
                  }}>
                  <Chip.Label className="uppercase">{u}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>

          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Tendon Intelligence Mode</Text>
            <View className="flex-row gap-2">
              {(['ambient', 'focused', 'minimal'] as TendonMode[]).map((m) => (
                <Chip
                  key={m}
                  size="sm"
                  variant={p.tendonMode === m ? 'primary' : 'secondary'}
                  onPress={() => updateProfile({ tendonMode: m })}>
                  <Chip.Label className="capitalize">{m}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
        </Card>

        {/* IN-GYM & DEFAULT REST TIMERS */}
        <Card className="gap-3 p-4">
          <View className="flex-row items-center gap-2">
            <Timer size={16} color={tokens.accent} />
            <Text className="text-sm font-bold text-foreground">In-Gym & Default Rest Timers</Text>
          </View>
          <View className="flex-row items-center justify-between">
            <Text className="text-sm text-foreground">Keep screen awake in workout</Text>
            <Switch value={p.keepScreenAwake} onValueChange={(v) => updateProfile({ keepScreenAwake: v })} />
          </View>
          <View className="flex-row items-center justify-between">
            <Text className="text-sm text-foreground">Auto-start rest timer</Text>
            <Switch value={p.autoStartRest} onValueChange={(v) => updateProfile({ autoStartRest: v })} />
          </View>
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Default Compound Rest</Text>
            <View className="flex-row flex-wrap gap-1.5">
              {[120, 150, 180, 240].map((sec) => (
                <Chip
                  key={`c_${sec}`}
                  size="sm"
                  variant={p.defaultRestCompoundSec === sec ? 'primary' : 'secondary'}
                  onPress={() => updateProfile({ defaultRestCompoundSec: sec })}>
                  <Chip.Label>{sec}s</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Default Isolation Rest</Text>
            <View className="flex-row flex-wrap gap-1.5">
              {[60, 90, 120].map((sec) => (
                <Chip
                  key={`i_${sec}`}
                  size="sm"
                  variant={p.defaultRestIsolationSec === sec ? 'primary' : 'secondary'}
                  onPress={() => updateProfile({ defaultRestIsolationSec: sec })}>
                  <Chip.Label>{sec}s</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Timer Feedback</Text>
            <View className="flex-row flex-wrap gap-2">
              {(['both', 'vibrate', 'sound', 'silent'] as TimerFeedback[]).map((tf) => (
                <Chip
                  key={tf}
                  size="sm"
                  variant={p.timerFeedback === tf ? 'primary' : 'secondary'}
                  onPress={() => updateProfile({ timerFeedback: tf })}>
                  <Chip.Label className="capitalize">{tf}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Sound Preset (Audio-Ducking Safe)</Text>
            <View className="flex-row flex-wrap gap-2">
              {([
                { id: 'classic', label: 'Classic Ding' },
                { id: 'pulse', label: 'Low Pulse' },
                { id: 'vibrate', label: 'Vibrate Only' },
                { id: 'silent', label: 'Silent' },
              ] as const).map((sp) => (
                <Chip
                  key={sp.id}
                  size="sm"
                  variant={(p.timerSoundPreset ?? 'classic') === sp.id ? 'primary' : 'secondary'}
                  onPress={() => updateProfile({ timerSoundPreset: sp.id })}>
                  <Chip.Label>{sp.label}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Week Starts On</Text>
            <View className="flex-row gap-2">
              {[
                { id: 0, label: 'Sunday' },
                { id: 1, label: 'Monday' },
              ].map((d) => (
                <Chip
                  key={d.id}
                  size="sm"
                  variant={p.weekStartDay === d.id ? 'primary' : 'secondary'}
                  onPress={() => updateProfile({ weekStartDay: d.id })}>
                  <Chip.Label>{d.label}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
        </Card>

        {/* EQUIPMENT & PLATE INVENTORY */}
        <Card className="gap-3 p-4">
          <View className="flex-row items-center gap-2">
            <Dumbbell size={16} color={tokens.accent} />
            <Text className="text-sm font-bold text-foreground">Gym Equipment & Plate Inventory</Text>
          </View>
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">
              Default Barbell Weight ({p.preferredUnit})
            </Text>
            <View className="flex-row flex-wrap gap-1.5">
              {(p.preferredUnit === 'lb' ? [45, 35, 25] : [20, 15, 10]).map((w) => (
                <Chip
                  key={`bar_${w}`}
                  size="sm"
                  variant={Math.abs(currentBarVal - w) < 0.6 ? 'primary' : 'secondary'}
                  onPress={() => updateEquipmentProfile({ barWeightG: toGrams(w, p.preferredUnit) })}>
                  <Chip.Label>
                    {w} {p.preferredUnit}
                  </Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">
              Cable / Small Step ({p.preferredUnit})
            </Text>
            <View className="flex-row flex-wrap gap-1.5">
              {(p.preferredUnit === 'lb' ? [2.5, 5, 10] : [1.25, 2.5, 5]).map((w) => (
                <Chip
                  key={`cab_${w}`}
                  size="sm"
                  variant={Math.abs(currentCableVal - w) < 0.3 ? 'primary' : 'secondary'}
                  onPress={() => updateEquipmentProfile({ cableIncrementG: toGrams(w, p.preferredUnit) })}>
                  <Chip.Label>
                    {w} {p.preferredUnit}
                  </Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Owned Plates (lb)</Text>
            <View className="flex-row flex-wrap gap-1.5">
              {[55, 45, 35, 25, 10, 5, 2.5, 1.25].map((sz) => (
                <Chip
                  key={`lb_${sz}`}
                  size="sm"
                  variant={eq.plates.lb.includes(sz) ? 'primary' : 'secondary'}
                  onPress={() => togglePlate('lb', sz)}>
                  <Chip.Label>{sz}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
          <View>
            <Text className="mb-1.5 text-xs font-semibold text-muted">Owned Plates (kg)</Text>
            <View className="flex-row flex-wrap gap-1.5">
              {[25, 20, 15, 10, 5, 2.5, 1.25].map((sz) => (
                <Chip
                  key={`kg_${sz}`}
                  size="sm"
                  variant={eq.plates.kg.includes(sz) ? 'primary' : 'secondary'}
                  onPress={() => togglePlate('kg', sz)}>
                  <Chip.Label>{sz}</Chip.Label>
                </Chip>
              ))}
            </View>
          </View>
        </Card>

        {/* TOOLS & SHORTCUTS */}
        <Card className="gap-2.5 p-4">
          <Text className="text-sm font-bold text-foreground">Tools & Setup</Text>
          <Button variant="secondary" onPress={() => router.push('/tools/exercises')}>
            <Dumbbell size={15} color="#E3FF1F" />
            <Button.Label>Exercise Library ({data.customExercises.length + 860})</Button.Label>
          </Button>
          <Button variant="secondary" onPress={() => router.push('/tools/photos')}>
            <Camera size={15} color="#E3FF1F" />
            <Button.Label>Progress Photos ({data.progressPhotos.length})</Button.Label>
          </Button>
          <Button variant="secondary" onPress={() => router.push('/tools/measurements')}>
            <Ruler size={15} color="#E3FF1F" />
            <Button.Label>
              Measurements &amp; Weight Tracking ({fromGrams(currentBodyweightG, p.preferredUnit, 1)} {p.preferredUnit} · {data.bodyMeasurements.length + data.bodyweightLogs.length})
            </Button.Label>
          </Button>
          <Button variant="secondary" onPress={() => router.push('/tools/calculators')}>
            <Calculator size={15} color="#E3FF1F" />
            <Button.Label>1RM, Warm-Up & Unit Calculators</Button.Label>
          </Button>
          <Button variant="secondary" onPress={() => router.push('/tools/import')}>
            <Upload size={15} color="#A9A9AF" />
            <Button.Label>Import Strong / Hevy CSV</Button.Label>
          </Button>
          <Button variant="secondary" onPress={() => router.push('/onboarding')}>
            <Sparkles size={15} color={tokens.accent} />
            <Button.Label>Re-run Onboarding Calibration</Button.Label>
          </Button>
        </Card>

        {/* PRIVACY & DATA */}
        <Card className="gap-2.5 p-4">
          <View className="flex-row items-center gap-2">
            <ShieldCheck size={16} color={tokens.accent} />
            <Text className="text-sm font-bold text-foreground">Privacy, Backup & Storage</Text>
          </View>
          <Text className="text-xs leading-4 text-muted">
            All workouts, progress photos, measurements, and tendon history remain strictly on this device ({storageBackend === 'sqlite' ? 'native SQLite database' : 'local browser storage'}). No account or cloud sync required.
          </Text>
          <Button variant="secondary" onPress={handleExportJson}>
            <Download size={15} color="#E3FF1F" />
            <Button.Label>Export Full JSON Backup</Button.Label>
          </Button>
          <Button variant="secondary" onPress={handleRestoreJson}>
            <Upload size={15} color={tokens.accent} />
            <Button.Label>Restore JSON Backup</Button.Label>
          </Button>
          {backupStatus && (
            <Text
              style={{ color: backupStatus.ok ? tokens.accent : '#A9A9AF' }}
              className="text-xs font-semibold">
              {backupStatus.msg}
            </Text>
          )}
        </Card>

        {/* DANGER ZONE */}
        <Card className="gap-2.5 border border-[#303034] p-4">
          <Text className="text-sm font-bold text-[#E9E9EC]">Danger Zone</Text>
          {lifetimeStats.importedCount > 0 && (
            <Button
              variant="secondary"
              onPress={() => {
                clearImportedSessions();
                setBackupStatus({ ok: true, msg: 'Cleared imported sessions.' });
              }}>
              <Trash2 size={14} color="#E3FF1F" />
              <Button.Label>Clear Imported Sessions ({lifetimeStats.importedCount})</Button.Label>
            </Button>
          )}
          {!confirmReset ? (
            <Button variant="danger-soft" onPress={() => setConfirmReset(true)}>
              <Trash2 size={15} color="#A9A9AF" />
              <Button.Label>Reset All Local Data</Button.Label>
            </Button>
          ) : (
            <View className="flex-row gap-2">
              <Button variant="secondary" className="flex-1" onPress={() => setConfirmReset(false)}>
                <Button.Label>Cancel</Button.Label>
              </Button>
              <Button
                variant="danger"
                className="flex-1"
                onPress={() => {
                  resetAllData();
                  setConfirmReset(false);
                  router.replace('/onboarding');
                }}>
                <Button.Label>Confirm Reset</Button.Label>
              </Button>
            </View>
          )}
        </Card>

        <Text className="px-2 text-center text-[11px] leading-4 text-muted">
          Sinew provides training-load guidance only — not medical diagnosis or clinical advice. Consult a qualified clinician for acute injury or persistent pain.
          {'\n'}Exercise data &amp; illustrations by RepDB (repdb.co).
          {'\n'}Anatomy SVG map by MuscleMap — © 2026 Melih Colpan (MIT).
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
