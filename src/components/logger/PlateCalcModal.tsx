import { Button, Card } from 'heroui-native';
import { X } from 'lucide-react-native';
import React from 'react';
import { Modal, Pressable, SafeAreaView, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { calculatePlatesPerSide, toGrams } from '@/engines/calc';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import type { WeightUnit } from '@/types/domain';

const PLATE_COLORS: Record<number, string> = {
  45: '#E3FF1F',
  25: '#FFFFFF',
  20: '#E3FF1F',
  15: '#C8C8CE',
  10: '#A9A9AF',
  5: '#E3FF1F',
  2.5: '#6C6C73',
  1.25: '#505056',
};

export function PlateCalcModal({
  visible,
  weightG,
  unit,
  barWeightG,
  availablePlates,
  onClose,
}: {
  visible: boolean;
  weightG: number;
  unit: WeightUnit;
  barWeightG: number | null;
  availablePlates: number[];
  onClose: () => void;
}) {
  const { data } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);
  const effectiveBarG = barWeightG ?? toGrams(unit === 'lb' ? 45 : 20, unit);
  const breakdown = calculatePlatesPerSide(weightG, unit, effectiveBarG, availablePlates);

  const plateList: number[] = [];
  for (const item of breakdown.perSide) {
    for (let i = 0; i < item.count; i++) plateList.push(item.plate);
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 justify-end bg-black/60">
        <Card className="mx-3 mb-4 rounded-3xl p-5">
          <View className="mb-4 flex-row items-center justify-between">
            <View>
              <Text className="text-lg font-bold text-foreground">Plate Calculator</Text>
              <Text className="text-xs text-muted">
                Bar: {breakdown.barWeight} {unit} · Target: {breakdown.targetWeight} {unit}
              </Text>
            </View>
            <Pressable onPress={onClose} className="rounded-full bg-default p-2">
              <X size={18} color={tokens.icon} />
            </Pressable>
          </View>

          <View className="items-center justify-center rounded-2xl bg-surface-secondary py-6">
            <Svg width={280} height={88} viewBox="0 0 280 88">
              <Rect x={10} y={39} width={260} height={10} rx={4} fill="#6C6C73" />
              <Rect x={50} y={24} width={10} height={40} rx={3} fill="#94A3B8" />
              {plateList.slice(0, 7).map((p, idx) => {
                const h = Math.max(30, Math.min(72, 26 + p * 1.1));
                const y = (88 - h) / 2;
                const x = 66 + idx * 18;
                return (
                  <Rect
                    key={`${p}_${idx}`}
                    x={x}
                    y={y}
                    width={14}
                    height={h}
                    rx={3}
                    fill={PLATE_COLORS[p] ?? '#E3FF1F'}
                  />
                );
              })}
            </Svg>
            <Text className="mt-2 text-sm font-bold text-foreground">
              Achievable: {breakdown.achievableWeight} {unit}
            </Text>
            {breakdown.remainder > 0 && (
              <Text className="mt-1 text-xs font-medium text-warning">
                Short by {breakdown.remainder} {unit} (smallest plate unavailable)
              </Text>
            )}
          </View>

          <View className="mt-4 flex-row flex-wrap gap-2">
            {breakdown.perSide.length === 0 ? (
              <Text className="text-sm text-muted">Empty bar only (no plates needed).</Text>
            ) : (
              breakdown.perSide.map((p) => (
                <View
                  key={p.plate}
                  className="flex-row items-center gap-1.5 rounded-xl bg-default px-3 py-1.5">
                  <View
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      backgroundColor: PLATE_COLORS[p.plate] ?? '#E3FF1F',
                    }}
                  />
                  <Text className="text-sm font-bold text-foreground">
                    {p.count}× {p.plate} {unit} / side
                  </Text>
                </View>
              ))
            )}
          </View>

          <Button className="mt-5" onPress={onClose}>
            <Button.Label>Done</Button.Label>
          </Button>
        </Card>
      </SafeAreaView>
    </Modal>
  );
}
