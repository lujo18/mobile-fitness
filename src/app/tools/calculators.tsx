import { useRouter } from 'expo-router';
import { Button, Card, Input } from 'heroui-native';
import { ArrowLeftRight, Calculator, ChevronLeft, Disc, Flame } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { PlateCalcModal } from '@/components/logger/PlateCalcModal';
import {
  computeE1rmGrams,
  formatWeight,
  generateWarmupSets,
  toGrams,
} from '@/engines/calc';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';

const PCT_ROWS = [
  { pct: 1.0, reps: '1' },
  { pct: 0.95, reps: '2' },
  { pct: 0.9, reps: '3–4' },
  { pct: 0.85, reps: '5–6' },
  { pct: 0.8, reps: '7–8' },
  { pct: 0.75, reps: '9–10' },
  { pct: 0.7, reps: '11–12' },
  { pct: 0.65, reps: '13–15' },
  { pct: 0.6, reps: '16–20' },
];

export default function CalculatorsScreen() {
  const router = useRouter();
  const { data } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);
  const unit = data.profile.preferredUnit;

  const [weightDraft, setWeightDraft] = useState(unit === 'lb' ? '185' : '85');
  const [repsDraft, setRepsDraft] = useState('5');
  const [convLb, setConvLb] = useState('135');
  const [convKg, setConvKg] = useState('61.2');
  const [plateOpen, setPlateOpen] = useState(false);

  const workingG = useMemo(() => {
    const w = Number(weightDraft);
    return Number.isFinite(w) && w > 0 ? toGrams(w, unit) : 0;
  }, [weightDraft, unit]);

  const e1rmG = useMemo(() => {
    const r = Number(repsDraft);
    if (workingG <= 0 || !Number.isFinite(r) || r < 1) return 0;
    return computeE1rmGrams(workingG, Math.round(r), 0, 'working') ?? 0;
  }, [workingG, repsDraft]);

  const barWeightG = unit === 'lb' ? toGrams(45, 'lb') : toGrams(20, 'kg');

  const warmupSets = useMemo(() => {
    if (workingG <= barWeightG) return [];
    const stepG = toGrams(unit === 'lb' ? 5 : 2.5, unit);
    return generateWarmupSets(workingG, unit, barWeightG, stepG);
  }, [workingG, barWeightG, unit]);

  const handleLbChange = (txt: string) => {
    setConvLb(txt);
    const n = Number(txt);
    if (txt === '' || !Number.isFinite(n)) setConvKg('');
    else setConvKg((n / 2.20462).toFixed(1));
  };

  const handleKgChange = (txt: string) => {
    setConvKg(txt);
    const n = Number(txt);
    if (txt === '' || !Number.isFinite(n)) setConvLb('');
    else setConvLb((n * 2.20462).toFixed(1));
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60, gap: 16 }}>
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="rounded-full bg-surface-secondary p-2">
            <ChevronLeft size={20} color={tokens.icon} />
          </Pressable>
          <View className="flex-1">
            <Text className="text-2xl font-extrabold text-foreground">Calculators</Text>
            <Text className="text-xs text-muted">1RM % table, warm-up ramp, plate loader & unit converter</Text>
          </View>
        </View>

        <Card className="gap-3 p-4">
          <View className="flex-row items-center gap-2">
            <Calculator size={16} color={tokens.accent} />
            <Text className="text-sm font-bold text-foreground">Estimate 1RM (Epley formula)</Text>
          </View>
          <View className="flex-row gap-3">
            <View className="min-w-0 flex-1">
              <Text className="mb-1 text-xs font-bold uppercase text-muted">Weight ({unit})</Text>
              <Input
                className="border border-[#303034]"
                style={{ width: '100%', minWidth: 0 }}
                keyboardType="decimal-pad"
                value={weightDraft}
                onChangeText={setWeightDraft}
              />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="mb-1 text-xs font-bold uppercase text-muted">Reps</Text>
              <Input
                className="border border-[#303034]"
                style={{ width: '100%', minWidth: 0 }}
                keyboardType="number-pad"
                value={repsDraft}
                onChangeText={setRepsDraft}
              />
            </View>
          </View>

          <View className="mt-1 items-center rounded-2xl bg-surface-secondary py-4">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted">Estimated 1RM</Text>
            <Text className="mt-1 text-3xl font-extrabold text-[#E3FF1F]">
              {e1rmG > 0 ? formatWeight(e1rmG, unit) : '—'}
            </Text>
          </View>

          <Button variant="secondary" onPress={() => setPlateOpen(true)} isDisabled={e1rmG <= 0}>
            <Disc size={15} color="#E3FF1F" />
            <Button.Label>Load Target on Barbell</Button.Label>
          </Button>
        </Card>

        {/* Unit Converter */}
        <Card className="gap-3 p-4">
          <View className="flex-row items-center gap-2">
            <ArrowLeftRight size={15} color="#E3FF1F" />
            <Text className="text-sm font-bold text-foreground">Quick Unit Converter (lb ↔ kg)</Text>
          </View>
          <View className="flex-row items-center gap-3">
            <View className="min-w-0 flex-1">
              <Text className="mb-1 text-[10px] font-bold uppercase text-muted">Pounds (lb)</Text>
              <Input
                className="border border-[#303034]"
                style={{ width: '100%', minWidth: 0 }}
                keyboardType="decimal-pad"
                value={convLb}
                onChangeText={handleLbChange}
              />
            </View>
            <Text className="pt-4 text-sm font-bold text-muted">=</Text>
            <View className="min-w-0 flex-1">
              <Text className="mb-1 text-[10px] font-bold uppercase text-muted">Kilograms (kg)</Text>
              <Input
                className="border border-[#303034]"
                style={{ width: '100%', minWidth: 0 }}
                keyboardType="decimal-pad"
                value={convKg}
                onChangeText={handleKgChange}
              />
            </View>
          </View>
        </Card>

        {/* Warm-Up Ramp Preview */}
        {warmupSets.length > 0 && (
          <Card className="gap-2 p-4">
            <View className="flex-row items-center gap-2">
              <Flame size={15} color="#E3FF1F" />
              <Text className="text-sm font-bold text-foreground">
                Warm-Up Ramp for {formatWeight(workingG, unit)}
              </Text>
            </View>
            {warmupSets.map((ws, idx) => (
              <View key={idx} className="flex-row items-center justify-between border-b border-[#303034]/60 py-1.5 last:border-b-0">
                <Text className="text-xs font-semibold text-muted">Warm-Up {idx + 1}</Text>
                <Text className="text-sm font-extrabold text-[#E3FF1F]">
                  {formatWeight(ws.weightG, unit)} × {ws.reps}
                </Text>
              </View>
            ))}
          </Card>
        )}

        {e1rmG > 0 && (
          <Card className="gap-2 p-4">
            <View className="flex-row border-b border-[#303034] pb-2">
              <Text className="w-16 text-[10px] font-bold uppercase text-muted">% 1RM</Text>
              <Text className="flex-1 text-[10px] font-bold uppercase text-muted">Est. Reps</Text>
              <Text className="text-right text-[10px] font-bold uppercase text-muted">Load ({unit})</Text>
            </View>
            {PCT_ROWS.map((row) => (
              <View key={row.pct} className="flex-row items-center py-1.5">
                <Text className="w-16 text-sm font-bold text-foreground">{Math.round(row.pct * 100)}%</Text>
                <Text className="flex-1 text-xs text-muted">{row.reps} reps</Text>
                <Text className="text-right text-sm font-extrabold text-[#E3FF1F]">
                  {formatWeight(Math.round(e1rmG * row.pct), unit)}
                </Text>
              </View>
            ))}
          </Card>
        )}
      </ScrollView>

      <PlateCalcModal
        visible={plateOpen}
        weightG={e1rmG}
        unit={unit}
        barWeightG={barWeightG}
        availablePlates={data.equipmentProfile.plates[unit]}
        onClose={() => setPlateOpen(false)}
      />
    </SafeAreaView>
  );
}
