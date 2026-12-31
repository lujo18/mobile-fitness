import { Calculator, Delete, Flame, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, Text, View } from 'react-native';

import { CITRON_CADRE } from '@/theme/tokens';
import type { ThemeMode } from '@/types/domain';

const C = CITRON_CADRE.colors;

export interface KeypadTarget {
  sessionExerciseId: string;
  setId: string;
  field: 'weight' | 'reps' | 'duration';
  label: string;
  unitLabel: string;
  stepSize: number;
  value: string;
  rir: number | null;
  pain: number | null;
}

interface GymNumericKeypadProps {
  themeMode: ThemeMode;
  target: KeypadTarget | null;
  onChangeValue: (nextVal: string) => void;
  onStep: (delta: number) => void;
  onQuickRir: (rir: number) => void;
  onQuickPain: (pain: number) => void;
  onOpenWarmup?: () => void;
  onOpenPlateCalc?: () => void;
  onNext: () => void;
  onClose: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;

export function GymNumericKeypad({
  target,
  onChangeValue,
  onStep,
  onQuickRir,
  onQuickPain,
  onOpenWarmup,
  onOpenPlateCalc,
  onNext,
  onClose,
}: GymNumericKeypadProps) {
  if (!target) return null;

  const handleKey = (key: (typeof KEYS)[number]) => {
    if (key === 'back') {
      onChangeValue(target.value.slice(0, -1));
      return;
    }
    if (key === '.') {
      if (target.field === 'reps' || target.field === 'duration') return;
      if (target.value.includes('.')) return;
      onChangeValue(target.value === '' ? '0.' : `${target.value}.`);
      return;
    }
    if (target.value === '0') onChangeValue(key);
    else onChangeValue(`${target.value}${key}`);
  };

  return (
    <View
      style={{
        backgroundColor: C.canvas,
        borderTopWidth: 0.5,
        borderTopColor: C.hairline,
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: 20,
        gap: 8,
      }}>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={{ color: C.tertiary, fontSize: 10.5, fontWeight: '700', letterSpacing: 1.1, textTransform: 'uppercase' }}
            numberOfLines={1}>
            {target.label} · {target.field} ({target.unitLabel})
          </Text>
          <Text style={{ color: C.ink, fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
            {target.value || '0'}{' '}
            <Text style={{ color: C.secondary, fontSize: 12, fontWeight: '600' }}>{target.unitLabel}</Text>
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {onOpenWarmup && (
            <Pressable
              onPress={onOpenWarmup}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: C.raised,
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 7,
              }}>
              <Flame size={13} color={C.citron} />
              <Text style={{ color: C.ink, fontSize: 11, fontWeight: '700' }}>WU</Text>
            </Pressable>
          )}
          {onOpenPlateCalc && (
            <Pressable
              onPress={onOpenPlateCalc}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: C.raised,
                borderRadius: 10,
                paddingHorizontal: 10,
                paddingVertical: 7,
              }}>
              <Calculator size={13} color={C.citron} />
              <Text style={{ color: C.ink, fontSize: 11, fontWeight: '700' }}>Plates</Text>
            </Pressable>
          )}
          <Pressable
            onPress={onClose}
            style={{ backgroundColor: C.raised, borderRadius: 10, padding: 7 }}>
            <X size={16} color={C.secondary} />
          </Pressable>
        </View>
      </View>

      {/* Steppers + RIR & Pain chips */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          <Pressable
            onPress={() => onStep(-target.stepSize)}
            style={{ backgroundColor: C.raised, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text style={{ color: C.ink, fontSize: 12, fontWeight: '700' }}>-{target.stepSize}</Text>
          </Pressable>
          <Pressable
            onPress={() => onStep(target.stepSize)}
            style={{ backgroundColor: C.raised, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text style={{ color: C.ink, fontSize: 12, fontWeight: '700' }}>+{target.stepSize}</Text>
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700' }}>RIR</Text>
          {[0, 1, 2, 3].map((r) => {
            const active = target.rir === r;
            return (
              <Pressable
                key={`rir_${r}`}
                onPress={() => onQuickRir(r)}
                style={{
                  backgroundColor: active ? C.citron : C.raised,
                  borderRadius: 7,
                  paddingHorizontal: 8,
                  paddingVertical: 5,
                }}>
                <Text style={{ color: active ? C.onCitron : C.ink, fontSize: 11, fontWeight: '800' }}>{r}</Text>
              </Pressable>
            );
          })}
          <Text style={{ color: C.tertiary, fontSize: 10, fontWeight: '700', marginLeft: 4 }}>PAIN</Text>
          {[0, 3, 6].map((pv) => {
            const active = target.pain === pv;
            return (
              <Pressable
                key={`p_${pv}`}
                onPress={() => onQuickPain(pv)}
                style={{
                  backgroundColor: active ? C.ink : C.raised,
                  borderRadius: 7,
                  paddingHorizontal: 7,
                  paddingVertical: 5,
                }}>
                <Text style={{ color: active ? C.onCitron : C.ink, fontSize: 11, fontWeight: '800' }}>{pv}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Numeric grid */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {KEYS.map((k) => {
          const isBack = k === 'back';
          const disabledDot = k === '.' && target.field !== 'weight';
          return (
            <Pressable
              key={k}
              disabled={disabledDot}
              onPress={() => handleKey(k)}
              style={({ pressed }) => ({
                width: '32%',
                height: 44,
                borderRadius: 12,
                backgroundColor: pressed ? C.raisedHover : C.surface,
                opacity: disabledDot ? 0.28 : 1,
                alignItems: 'center',
                justifyContent: 'center',
              })}>
              {isBack ? (
                <Delete size={18} color={C.ink} />
              ) : (
                <Text style={{ color: C.ink, fontSize: 19, fontWeight: '700', fontVariant: ['tabular-nums'] }}>
                  {k}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={onNext}
        style={({ pressed }) => ({
          backgroundColor: C.citron,
          borderRadius: 9999,
          height: 48,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.86 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        })}>
        <Text style={{ color: C.onCitron, fontSize: 14.5, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' }}>
          Next / Done
        </Text>
      </Pressable>
    </View>
  );
}
