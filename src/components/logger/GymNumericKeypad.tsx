import { ArrowDownToLine, Calculator, Delete, Flame, History, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { nextSetType, SET_TYPE_MAP } from '@/constants/setTypes';
import { CITRON_CADRE } from '@/theme/tokens';
import type { SetType, ThemeMode } from '@/types/domain';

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
  setType?: SetType;
  prevHint?: string | null;
  liveE1rmLabel?: string | null;
}

interface GymNumericKeypadProps {
  themeMode: ThemeMode;
  target: KeypadTarget | null;
  onChangeValue: (nextVal: string) => void;
  onStep: (delta: number) => void;
  onQuickRir: (rir: number) => void;
  onQuickPain: (pain: number) => void;
  onSetTypeChange?: (nextType: SetType) => void;
  onCopyPrev?: () => void;
  onFillDown?: () => void;
  onOpenWarmup?: () => void;
  onOpenPlateCalc?: () => void;
  onNext: () => void;
  onClose: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const;

function getQuickSteps(field: KeypadTarget['field'], unitLabel: string): number[] {
  if (field === 'reps') return [-2, -1, 1, 2, 5];
  if (field === 'duration') return [-15, -5, 5, 15, 30];
  if (unitLabel === 'kg') return [-5, -2.5, -1, 1, 2.5, 5];
  return [-10, -5, -2.5, 2.5, 5, 10];
}

export function GymNumericKeypad({
  target,
  onChangeValue,
  onStep,
  onQuickRir,
  onQuickPain,
  onSetTypeChange,
  onCopyPrev,
  onFillDown,
  onOpenWarmup,
  onOpenPlateCalc,
  onNext,
  onClose,
}: GymNumericKeypadProps) {
  if (!target) return null;

  const setTypeMeta = SET_TYPE_MAP[target.setType ?? 'working'];
  const quickSteps = getQuickSteps(target.field, target.unitLabel);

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
        borderTopWidth: 0.75,
        borderTopColor: C.hairline,
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: 18,
        gap: 8,
      }}>
      {/* Header: Active field + SetType pill + live e1RM + quick tools */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {onSetTypeChange && (
              <Pressable
                onPress={() => onSetTypeChange(nextSetType(target.setType ?? 'working'))}
                style={{
                  backgroundColor: setTypeMeta.bg,
                  borderRadius: 6,
                  borderWidth: 0.75,
                  borderColor: setTypeMeta.color,
                  paddingHorizontal: 6,
                  paddingVertical: 1.5,
                }}>
                <Text style={{ color: setTypeMeta.color, fontSize: 10, fontWeight: '900' }}>
                  {setTypeMeta.short} · {setTypeMeta.label.toUpperCase()}
                </Text>
              </Pressable>
            )}
            <Text
              style={{ color: C.tertiary, fontSize: 10, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', flexShrink: 1 }}
              numberOfLines={1}>
              {target.field} · {target.label}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
            <Text style={{ color: C.ink, fontSize: 21, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
              {target.value || '0'}{' '}
              <Text style={{ color: C.secondary, fontSize: 12, fontWeight: '700' }}>{target.unitLabel}</Text>
            </Text>
            {target.liveE1rmLabel ? (
              <Text style={{ color: C.citron, fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                {target.liveE1rmLabel}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {onOpenWarmup && (
            <Pressable
              onPress={onOpenWarmup}
              accessibilityLabel="Generate warm-up ramp"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: C.raised,
                borderRadius: 9,
                paddingHorizontal: 8,
                paddingVertical: 6,
              }}>
              <Flame size={12} color={C.citron} />
              <Text style={{ color: C.ink, fontSize: 10.5, fontWeight: '800' }}>WU</Text>
            </Pressable>
          )}
          {onOpenPlateCalc && (
            <Pressable
              onPress={onOpenPlateCalc}
              accessibilityLabel="Open plate calculator"
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: C.raised,
                borderRadius: 9,
                paddingHorizontal: 8,
                paddingVertical: 6,
              }}>
              <Calculator size={12} color={C.citron} />
              <Text style={{ color: C.ink, fontSize: 10.5, fontWeight: '800' }}>Plates</Text>
            </Pressable>
          )}
          <Pressable
            onPress={onClose}
            accessibilityLabel="Close keypad"
            style={{ backgroundColor: C.raised, borderRadius: 9, padding: 6 }}>
            <X size={15} color={C.secondary} />
          </Pressable>
        </View>
      </View>

      {/* Multi-step Quick Increment Bar (-10/-5/-2.5/+2.5/+5/+10 etc.) */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
        {quickSteps.map((step) => {
          const isPos = step > 0;
          return (
            <Pressable
              key={`st_${step}`}
              onPress={() => onStep(step)}
              style={{
                backgroundColor: isPos ? 'rgba(227,255,31,0.14)' : C.raised,
                borderWidth: 0.75,
                borderColor: isPos ? 'rgba(227,255,31,0.4)' : C.hairline,
                borderRadius: 8,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}>
              <Text
                style={{
                  color: isPos ? C.citron : C.ink,
                  fontSize: 12,
                  fontWeight: '800',
                  fontVariant: ['tabular-nums'],
                }}>
                {isPos ? `+${step}` : String(step)}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => onChangeValue('')}
          style={{
            backgroundColor: C.surface,
            borderWidth: 0.75,
            borderColor: C.hairline,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 6,
          }}>
          <Text style={{ color: C.secondary, fontSize: 11, fontWeight: '800' }}>CLR</Text>
        </Pressable>
      </ScrollView>

      {/* Utility row: Prev / Fill Down / RIR / Pain */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {onCopyPrev && target.prevHint && (
            <Pressable
              onPress={onCopyPrev}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: C.raised,
                borderRadius: 7,
                paddingHorizontal: 7,
                paddingVertical: 5,
              }}>
              <History size={11} color={C.citron} />
              <Text style={{ color: C.ink, fontSize: 10.5, fontWeight: '800' }}>= Prev</Text>
            </Pressable>
          )}
          {onFillDown && (
            <Pressable
              onPress={onFillDown}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: C.raised,
                borderRadius: 7,
                paddingHorizontal: 7,
                paddingVertical: 5,
              }}>
              <ArrowDownToLine size={11} color={C.citron} />
              <Text style={{ color: C.ink, fontSize: 10.5, fontWeight: '800' }}>Fill ↓</Text>
            </Pressable>
          )}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
          <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700' }}>RIR</Text>
          {[0, 1, 2, 3].map((r) => {
            const active = target.rir === r;
            return (
              <Pressable
                key={`rir_${r}`}
                onPress={() => onQuickRir(r)}
                style={{
                  backgroundColor: active ? C.citron : C.raised,
                  borderRadius: 6,
                  paddingHorizontal: 7,
                  paddingVertical: 4,
                }}>
                <Text style={{ color: active ? C.onCitron : C.ink, fontSize: 10.5, fontWeight: '800' }}>{r}</Text>
              </Pressable>
            );
          })}
          <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '700', marginLeft: 3 }}>PAIN</Text>
          {[0, 3, 6].map((pv) => {
            const active = target.pain === pv;
            return (
              <Pressable
                key={`p_${pv}`}
                onPress={() => onQuickPain(pv)}
                style={{
                  backgroundColor: active ? (pv >= 6 ? '#FF6B4A' : pv >= 3 ? '#FACC15' : C.ink) : C.raised,
                  borderRadius: 6,
                  paddingHorizontal: 6,
                  paddingVertical: 4,
                }}>
                <Text style={{ color: active ? C.onCitron : C.ink, fontSize: 10.5, fontWeight: '800' }}>{pv}</Text>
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
                height: 42,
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
          height: 46,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.86 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        })}>
        <Text style={{ color: C.onCitron, fontSize: 14, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' }}>
          Next / Done
        </Text>
      </Pressable>
    </View>
  );
}
