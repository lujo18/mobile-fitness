import { useRouter } from 'expo-router';
import { Check, ChevronLeft } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, Text, TextInput, View } from 'react-native';

import { MuscleRankBadge, TendonMaterialBadge } from '@/components/bodygraph/RankBadges';
import {
  BrandGlyph,
  BumperPlateHero,
  CitronCapsuleButton,
  CitronCard,
  CitronEyebrow,
} from '@/components/citron/CitronPrimitives';
import { STANDARDS_INDEX, TENDON_ANCHORS } from '@/data/catalog';
import { fromGrams, toGrams } from '@/engines/calc';
import { scoreToTendonRank } from '@/engines/ranking';
import { evaluateStrengthRank, resolveCurveParams } from '@/engines/standards';
import { getStarterTendonPrior } from '@/engines/tendon';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import { CITRON_CADRE } from '@/theme/tokens';
import type {
  EquipmentAccess,
  GoalTag,
  RankCurveSex,
  Sex,
  TendonId,
  TendonMode,
  TrainingAge,
  WeightUnit,
} from '@/types/domain';

const C = CITRON_CADRE.colors;
const R = CITRON_CADRE.radii;
const S = CITRON_CADRE.spacing;
const T = CITRON_CADRE.type;

const STARTER_LIFTS = [
  { id: 'sys_barbell_bench_press', label: 'Barbell Bench Press', hintLb: '185', hintKg: '85' },
  { id: 'sys_barbell_back_squat', label: 'Barbell Back Squat', hintLb: '225', hintKg: '100' },
  { id: 'sys_conventional_deadlift', label: 'Conventional Deadlift', hintLb: '275', hintKg: '125' },
  { id: 'sys_barbell_overhead_press', label: 'Overhead Press', hintLb: '115', hintKg: '52.5' },
  { id: 'sys_pull_up', label: 'Pull-Up (Added Wt)', hintLb: '25', hintKg: '10' },
];

const POSTER_GOALS: Array<{ id: GoalTag; line1: string; line2: string; desc: string }> = [
  { id: 'strength', line1: 'HEAVY', line2: 'STRENGTH', desc: 'Push compound 1RMs & climb ranks' },
  { id: 'hybrid', line1: 'IRON &', line2: 'LONGEVITY', desc: 'Liftoff ranks + joint durability' },
  { id: 'tendon_armor', line1: 'TENDON', line2: 'ARMOR', desc: 'Rebuild elbows, knees & shoulders' },
];

const EXTRA_GOALS: Array<{ id: GoalTag; label: string }> = [
  { id: 'hypertrophy', label: 'Muscle Growth' },
  { id: 'home', label: 'Minimal / Home Gear' },
];

const TRAINING_AGES: Array<{ id: TrainingAge; label: string; desc: string }> = [
  { id: 'sedentary', label: 'Starting Fresh', desc: '< 6 months lifting' },
  { id: 'casual', label: 'Casual', desc: '6–18 months on & off' },
  { id: 'consistent', label: 'Consistent', desc: '1.5–4 yrs structured' },
  { id: 'veteran', label: 'Veteran', desc: '4+ yrs heavy load' },
];

const EQUIPMENT_OPTIONS: Array<{ id: EquipmentAccess; label: string; desc: string }> = [
  { id: 'commercial', label: 'Commercial Gym', desc: 'Barbells, cables, DBs & machines' },
  { id: 'home_barbell', label: 'Home Barbell', desc: 'Rack, barbell, plates & bench' },
  { id: 'dumbbells', label: 'Dumbbells Only', desc: 'Adjustable or fixed DB set' },
  { id: 'bodyweight', label: 'Bodyweight / Minimal', desc: 'Pull-up bar, bands & floor' },
];

const TENDON_MODES: Array<{ id: TendonMode; label: string; desc: string }> = [
  { id: 'ambient', label: 'Ambient', desc: 'Subtle ACWR dots & soft safe swaps' },
  { id: 'focused', label: 'Focused', desc: 'Prioritize 24h checks & iso ladders' },
  { id: 'minimal', label: 'Minimal', desc: 'Quiet logger; durability tracked silently' },
];

const TOTAL_STEPS = 5;

function SelectPill({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        backgroundColor: active ? C.citron : C.raised,
        borderRadius: R.pill,
        paddingHorizontal: 14,
        paddingVertical: 9,
      }}>
      <Text
        style={{
          color: active ? C.onCitron : C.text,
          fontSize: 12.5,
          fontWeight: active ? '800' : '600',
        }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { data, plans, currentBodyweightG, completeOnboarding } = useSinew();
  const p = data.profile;
  const tokens = useSyncUniwindTheme(p.themeMode);

  const [step, setStep] = useState(1);
  const [displayName, setDisplayName] = useState(p.displayName ?? '');
  const [primaryGoal, setPrimaryGoal] = useState<GoalTag>(p.primaryGoal ?? 'hybrid');
  const [trainingAge, setTrainingAge] = useState<TrainingAge>(p.trainingAge);
  const [unit, setUnit] = useState<WeightUnit>(p.preferredUnit);
  const [ageDraft, setAgeDraft] = useState(String(p.ageYears));
  const [bwDraft, setBwDraft] = useState(String(Math.round(fromGrams(currentBodyweightG, p.preferredUnit, 1))));
  const [sex, setSex] = useState<Sex>(p.sex);
  const [rankCurveSex, setRankCurveSex] = useState<RankCurveSex>(p.rankCurveSex);
  const [daysPerWeek, setDaysPerWeek] = useState(p.daysPerWeekGoal ?? 4);
  const [equipmentAccess, setEquipmentAccess] = useState<EquipmentAccess>(p.equipmentAccess ?? 'commercial');
  const [crankyTendons, setCrankyTendons] = useState<TendonId[]>(data.crankyTendons ?? []);
  const [tendonMode, setTendonMode] = useState<TendonMode>(p.tendonMode);
  const [weekStartDay, setWeekStartDay] = useState(p.weekStartDay);
  const [liftInputs, setLiftInputs] = useState<Record<string, string>>({});
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [disclaimerChecked, setDisclaimerChecked] = useState(true);

  const parsedAge = useMemo(() => {
    const n = Number(ageDraft);
    return Number.isFinite(n) && n >= 13 && n <= 110 ? Math.round(n) : 28;
  }, [ageDraft]);

  const parsedBwKg = useMemo(() => {
    const n = Number(bwDraft);
    const safeVal = Number.isFinite(n) && n > 30 ? n : unit === 'lb' ? 175 : 80;
    return toGrams(safeVal, unit) / 1000;
  }, [bwDraft, unit]);

  const effectiveCurveSex: RankCurveSex = sex === 'other' ? rankCurveSex : sex;

  const livePreviews = useMemo(() => {
    const out: Record<string, { tier: ReturnType<typeof evaluateStrengthRank>['tier']; subTier: 1 | 2 | 3; pct: number }> = {};
    for (const lift of STARTER_LIFTS) {
      const val = Number(liftInputs[lift.id]);
      if (!Number.isFinite(val) || val <= 0) continue;
      const pair = STANDARDS_INDEX.get(lift.id);
      const curve = pair ? resolveCurveParams(effectiveCurveSex, pair.male, pair.female) : null;
      if (!curve) continue;
      const kg = toGrams(val, unit) / 1000;
      const res = evaluateStrengthRank(kg, parsedBwKg, parsedAge, curve, true);
      out[lift.id] = { tier: res.tier, subTier: res.subTier, pct: Math.round(res.percentile) };
    }
    return out;
  }, [liftInputs, effectiveCurveSex, parsedBwKg, parsedAge, unit]);

  const calibratedCount = Object.keys(livePreviews).length;

  const recommendedPlanId = useMemo(() => {
    const ids = new Set(plans.map((pl) => pl.id));
    if (daysPerWeek <= 2 && ids.has('plan_hybrid_2d')) return 'plan_hybrid_2d';
    if (daysPerWeek === 3 && ids.has('plan_foundational_3d_lp')) return 'plan_foundational_3d_lp';
    if (daysPerWeek >= 6 && ids.has('plan_ppl_6d')) return 'plan_ppl_6d';
    if (primaryGoal === 'strength') {
      if ((trainingAge === 'sedentary' || trainingAge === 'casual') && ids.has('plan_gzclp_4d')) {
        return 'plan_gzclp_4d';
      }
      if (ids.has('plan_531_wave')) return 'plan_531_wave';
    }
    if (primaryGoal === 'hypertrophy' && ids.has('plan_phul_4d')) return 'plan_phul_4d';
    if (ids.has('plan_bulletproof_hypertrophy')) return 'plan_bulletproof_hypertrophy';
    return plans[0]?.id ?? '';
  }, [plans, daysPerWeek, primaryGoal, trainingAge]);

  const activePlanChoice = selectedPlanId ?? recommendedPlanId;
  const starterPrior = useMemo(
    () => scoreToTendonRank(getStarterTendonPrior(trainingAge, parsedAge, crankyTendons.length > 0).score),
    [trainingAge, parsedAge, crankyTendons.length]
  );

  const toggleCranky = (tid: TendonId) => {
    setCrankyTendons((prev) => (prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid]));
  };

  const handleUnitChange = (next: WeightUnit) => {
    if (next === unit) return;
    const curBw = Number(bwDraft);
    if (Number.isFinite(curBw) && curBw > 0) {
      const converted = next === 'kg' ? curBw / 2.20462 : curBw * 2.20462;
      setBwDraft(String(Math.round(converted)));
    }
    setUnit(next);
  };

  const handleFinish = (skipAll = false) => {
    const starterLifts = skipAll
      ? []
      : STARTER_LIFTS.map((l) => {
          const val = Number(liftInputs[l.id]);
          return Number.isFinite(val) && val > 0 ? { exerciseId: l.id, e1rmVal: val } : null;
        }).filter((x): x is { exerciseId: string; e1rmVal: number } => x !== null);

    const bwNum = Number(bwDraft);
    completeOnboarding({
      displayName: displayName.trim(),
      primaryGoal,
      daysPerWeekGoal: daysPerWeek,
      equipmentAccess,
      selectedPlanId: activePlanChoice || undefined,
      weekStartDay,
      ageYears: parsedAge,
      sex,
      rankCurveSex: effectiveCurveSex,
      unit,
      bodyweightVal: Number.isFinite(bwNum) && bwNum > 30 ? bwNum : unit === 'lb' ? 175 : 80,
      trainingAge,
      tendonMode,
      crankyTendons,
      starterLifts,
      disclaimerAccepted: disclaimerChecked,
    });
    router.replace('/(tabs)');
  };

  const chosenPlanObj = plans.find((pl) => pl.id === activePlanChoice) ?? plans[0] ?? null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: S.margin,
          paddingTop: 12,
          paddingBottom: 42,
          gap: 18,
        }}>
        {/* 4pt Step Progress Bar */}
        <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 14 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <View
              key={n}
              style={{
                flex: 1,
                height: S.progressHeight,
                borderRadius: 2,
                backgroundColor: n <= step ? C.ink : C.raised,
              }}
            />
          ))}
        </View>

        {/* Brand Wordmark + Skip */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {step > 1 && (
              <Pressable
                onPress={() => setStep((s) => Math.max(1, s - 1))}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: C.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                <ChevronLeft size={18} color={C.ink} />
              </Pressable>
            )}
            <BrandGlyph label="SINEW" />
          </View>
          <Pressable
            onPress={() => handleFinish(true)}
            style={{
              backgroundColor: C.raised,
              borderRadius: R.pill,
              paddingHorizontal: 14,
              paddingVertical: 7,
            }}>
            <Text style={{ color: C.text, fontSize: 12.5, fontWeight: '700' }}>Skip</Text>
          </Pressable>
        </View>

        {/* STEP 1: Matches Citron Cadre Panel 1! */}
        {step === 1 && (
          <View style={{ gap: 18 }}>
            <BumperPlateHero unitLabel={unit === 'lb' ? '45 LB' : '20 KG'} />

            {/* 3-card Poster Trio */}
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 8 }}>
              {POSTER_GOALS.map((g, idx) => {
                const isCenter = idx === 1;
                const active = primaryGoal === g.id;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => setPrimaryGoal(g.id)}
                    style={{
                      flex: isCenter ? 1.2 : 1,
                      height: isCenter ? 132 : 114,
                      borderRadius: R.poster,
                      backgroundColor: active ? '#222416' : C.surface,
                      borderWidth: active ? 1.5 : 1,
                      borderColor: active ? C.citron : 'rgba(255,255,255,0.16)',
                      padding: 10,
                      justifyContent: 'flex-end',
                    }}>
                    <View
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 12,
                        backgroundColor: active ? C.citron : C.raised,
                        marginBottom: 'auto',
                        alignSelf: 'center',
                        marginTop: 8,
                        opacity: active ? 0.9 : 0.65,
                      }}
                    />
                    <Text style={{ color: C.ink, fontSize: isCenter ? 13 : 11.5, fontWeight: '800', lineHeight: 14 }}>
                      {g.line1}
                    </Text>
                    <Text
                      style={{
                        color: active ? C.citron : C.ink,
                        fontSize: isCenter ? 13 : 11.5,
                        fontWeight: '800',
                        lineHeight: 14,
                      }}>
                      {g.line2}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Optional Extra Goals */}
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
              {EXTRA_GOALS.map((g) => (
                <SelectPill
                  key={g.id}
                  label={g.label}
                  active={primaryGoal === g.id}
                  onPress={() => setPrimaryGoal(g.id)}
                />
              ))}
            </View>

            {/* Heavy Centered Title + Copy */}
            <View style={{ alignItems: 'center', gap: 6, paddingHorizontal: 8 }}>
              <Text style={{ ...T.screenTitle, color: C.ink, textAlign: 'center', fontSize: 29 }}>
                {"LET'S BUILD YOUR BASE"}
              </Text>
              <Text style={{ ...T.body, color: C.secondary, textAlign: 'center', fontSize: 14.5 }}>
                Pair ranked muscle strength with tendon durability — 100% private and local on your device.
              </Text>
            </View>

            {/* Name Input & Experience */}
            <CitronCard style={{ gap: 12 }}>
              <CitronEyebrow>ATHLETE NAME (OPTIONAL)</CitronEyebrow>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your name"
                placeholderTextColor={C.tertiary}
                style={{
                  backgroundColor: C.raised,
                  borderRadius: R.input,
                  borderWidth: 1,
                  borderColor: C.hairline,
                  color: C.ink,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  fontSize: 15,
                  fontWeight: '600',
                }}
              />
              <CitronEyebrow>TRAINING EXPERIENCE</CitronEyebrow>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {TRAINING_AGES.map((ta) => {
                  const active = trainingAge === ta.id;
                  return (
                    <Pressable
                      key={ta.id}
                      onPress={() => setTrainingAge(ta.id)}
                      style={{
                        width: '48.5%',
                        backgroundColor: active ? C.citronWash : C.raised,
                        borderRadius: 14,
                        borderWidth: active ? 1.5 : 0,
                        borderColor: C.citron,
                        padding: 11,
                      }}>
                      <Text style={{ color: active ? C.citron : C.ink, fontSize: 13, fontWeight: '800' }}>
                        {ta.label}
                      </Text>
                      <Text style={{ color: C.secondary, fontSize: 11, marginTop: 2 }}>{ta.desc}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </CitronCard>
          </View>
        )}

        {/* STEP 2: Rank Baseline */}
        {step === 2 && (
          <View style={{ gap: 16 }}>
            <View>
              <CitronEyebrow citron>STEP 2 OF 5 · PROFILE</CitronEyebrow>
              <Text style={{ ...T.cardTitle, color: C.ink, marginTop: 6 }}>RANK</Text>
              <Text style={{ ...T.cardTitle, color: C.ink }}>BASELINE</Text>
              <Text style={{ ...T.body, color: C.secondary, marginTop: 8, fontSize: 14.5 }}>
                Scales strength percentiles offline by age, sex, and bodyweight.
              </Text>
            </View>

            <CitronCard style={{ gap: 14 }}>
              <CitronEyebrow>PREFERRED UNIT</CitronEyebrow>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['lb', 'kg'] as WeightUnit[]).map((u) => (
                  <SelectPill key={u} label={u.toUpperCase()} active={unit === u} onPress={() => handleUnitChange(u)} />
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1, gap: 6 }}>
                  <CitronEyebrow>AGE</CitronEyebrow>
                  <TextInput
                    keyboardType="number-pad"
                    value={ageDraft}
                    onChangeText={setAgeDraft}
                    placeholder="28"
                    placeholderTextColor={C.tertiary}
                    style={{
                      backgroundColor: C.raised,
                      borderRadius: R.input,
                      borderWidth: 1,
                      borderColor: C.hairline,
                      color: C.ink,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      fontSize: 16,
                      fontWeight: '700',
                    }}
                  />
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <CitronEyebrow>BODYWEIGHT ({unit.toUpperCase()})</CitronEyebrow>
                  <TextInput
                    keyboardType="decimal-pad"
                    value={bwDraft}
                    onChangeText={setBwDraft}
                    placeholder={unit === 'lb' ? '175' : '80'}
                    placeholderTextColor={C.tertiary}
                    style={{
                      backgroundColor: C.raised,
                      borderRadius: R.input,
                      borderWidth: 1,
                      borderColor: C.hairline,
                      color: C.ink,
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      fontSize: 16,
                      fontWeight: '700',
                    }}
                  />
                </View>
              </View>

              <CitronEyebrow>SEX</CitronEyebrow>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['male', 'female', 'other'] as Sex[]).map((s) => (
                  <SelectPill
                    key={s}
                    label={s.charAt(0).toUpperCase() + s.slice(1)}
                    active={sex === s}
                    onPress={() => {
                      setSex(s);
                      setRankCurveSex(s === 'other' ? 'midpoint' : s);
                    }}
                  />
                ))}
              </View>

              {sex === 'other' && (
                <>
                  <CitronEyebrow>REFERENCE CURVE</CitronEyebrow>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['midpoint', 'male', 'female'] as RankCurveSex[]).map((r) => (
                      <SelectPill
                        key={r}
                        label={r.charAt(0).toUpperCase() + r.slice(1)}
                        active={rankCurveSex === r}
                        onPress={() => setRankCurveSex(r)}
                      />
                    ))}
                  </View>
                </>
              )}
            </CitronCard>

            <CitronCard style={{ gap: 12 }}>
              <CitronEyebrow>TARGET DAYS / WEEK</CitronEyebrow>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[2, 3, 4, 5, 6].map((d) => (
                  <SelectPill key={d} label={`${d}d`} active={daysPerWeek === d} onPress={() => setDaysPerWeek(d)} />
                ))}
              </View>

              <CitronEyebrow>EQUIPMENT ACCESS</CitronEyebrow>
              <View style={{ gap: 8 }}>
                {EQUIPMENT_OPTIONS.map((eq) => {
                  const active = equipmentAccess === eq.id;
                  return (
                    <Pressable
                      key={eq.id}
                      onPress={() => setEquipmentAccess(eq.id)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        backgroundColor: active ? C.citronWash : C.raised,
                        borderWidth: active ? 1.5 : 0,
                        borderColor: C.citron,
                        borderRadius: 14,
                        paddingHorizontal: 14,
                        paddingVertical: 11,
                      }}>
                      <View>
                        <Text style={{ color: active ? C.citron : C.ink, fontSize: 14, fontWeight: '700' }}>
                          {eq.label}
                        </Text>
                        <Text style={{ color: C.secondary, fontSize: 11.5 }}>{eq.desc}</Text>
                      </View>
                      {active && <Check size={16} color={C.citron} />}
                    </Pressable>
                  );
                })}
              </View>
            </CitronCard>
          </View>
        )}

        {/* STEP 3: Tendon Health */}
        {step === 3 && (
          <View style={{ gap: 16 }}>
            <View>
              <CitronEyebrow citron>STEP 3 OF 5 · DURABILITY</CitronEyebrow>
              <Text style={{ ...T.cardTitle, color: C.ink, marginTop: 6 }}>TENDON</Text>
              <Text style={{ ...T.cardTitle, color: C.ink }}>PROFILE</Text>
              <Text style={{ ...T.body, color: C.secondary, marginTop: 8, fontSize: 14.5 }}>
                Flag any cranky joints so load-ramp alerts protect you from day one.
              </Text>
            </View>

            <CitronCard style={{ gap: 12 }}>
              <CitronEyebrow>CRANKY OR RECOVERING AREAS?</CitronEyebrow>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {TENDON_ANCHORS.map((anchor) => (
                  <SelectPill
                    key={anchor.id}
                    label={anchor.displayName}
                    active={crankyTendons.includes(anchor.id)}
                    onPress={() => toggleCranky(anchor.id)}
                  />
                ))}
              </View>
              <Text style={{ color: C.tertiary, fontSize: 12 }}>
                {crankyTendons.length === 0
                  ? 'All 8 tendon hubs start with an honest Estimated durability prior.'
                  : `${crankyTendons.length} flagged — starting load jumps stay conservative.`}
              </Text>
            </CitronCard>

            <CitronCard style={{ gap: 10 }}>
              <CitronEyebrow>TENDON INTELLIGENCE MODE</CitronEyebrow>
              {TENDON_MODES.map((m) => {
                const active = tendonMode === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => setTendonMode(m.id)}
                    style={{
                      backgroundColor: active ? C.citronWash : C.raised,
                      borderWidth: active ? 1.5 : 0,
                      borderColor: C.citron,
                      borderRadius: 14,
                      padding: 12,
                    }}>
                    <Text style={{ color: active ? C.citron : C.ink, fontSize: 14, fontWeight: '800' }}>
                      {m.label}
                    </Text>
                    <Text style={{ color: C.secondary, fontSize: 12, marginTop: 2 }}>{m.desc}</Text>
                  </Pressable>
                );
              })}
            </CitronCard>

            <CitronCard style={{ gap: 10 }}>
              <CitronEyebrow>WEEK STARTS ON</CitronEyebrow>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {[
                  { id: 0, label: 'Sunday' },
                  { id: 1, label: 'Monday' },
                ].map((d) => (
                  <SelectPill key={d.id} label={d.label} active={weekStartDay === d.id} onPress={() => setWeekStartDay(d.id)} />
                ))}
              </View>
            </CitronCard>
          </View>
        )}

        {/* STEP 4: Starter Lifts w/ LIVE Mini Rank Preview */}
        {step === 4 && (
          <View style={{ gap: 16 }}>
            <View>
              <CitronEyebrow citron>STEP 4 OF 5 · OPTIONAL</CitronEyebrow>
              <Text style={{ ...T.cardTitle, color: C.ink, marginTop: 6 }}>STARTER</Text>
              <Text style={{ ...T.cardTitle, color: C.ink }}>LIFTS</Text>
              <Text style={{ ...T.body, color: C.secondary, marginTop: 8, fontSize: 14.5 }}>
                Enter an estimated 1RM to preview your live rank badge right away.
              </Text>
            </View>

            <CitronCard style={{ gap: 4, paddingVertical: 8 }}>
              {STARTER_LIFTS.map((lift, idx) => {
                const preview = livePreviews[lift.id];
                return (
                  <View
                    key={lift.id}
                    style={{
                      paddingVertical: 12,
                      borderBottomWidth: idx < STARTER_LIFTS.length - 1 ? 0.5 : 0,
                      borderBottomColor: C.hairline,
                      gap: 8,
                    }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      <Text style={{ color: C.ink, fontSize: 15, fontWeight: '600', flex: 1 }}>{lift.label}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <TextInput
                          keyboardType="decimal-pad"
                          placeholder={unit === 'lb' ? lift.hintLb : lift.hintKg}
                          placeholderTextColor={C.tertiary}
                          value={liftInputs[lift.id] ?? ''}
                          onChangeText={(txt) => setLiftInputs((prev) => ({ ...prev, [lift.id]: txt }))}
                          style={{
                            width: 82,
                            backgroundColor: C.raised,
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: C.hairline,
                            color: C.ink,
                            paddingVertical: 8,
                            textAlign: 'center',
                            fontSize: 15,
                            fontWeight: '800',
                            fontVariant: ['tabular-nums'],
                          }}
                        />
                        <Text style={{ color: C.secondary, fontSize: 11.5, fontWeight: '700', width: 22 }}>
                          {unit.toUpperCase()}
                        </Text>
                      </View>
                    </View>
                    {preview && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <MuscleRankBadge tier={preview.tier} subTier={preview.subTier} compact />
                        <Text style={{ color: C.citron, fontSize: 11.5, fontWeight: '700' }}>
                          ~{preview.pct}th percentile
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </CitronCard>
          </View>
        )}

        {/* STEP 5: Recommended Starting Plan Reveal */}
        {step === 5 && (
          <View style={{ gap: 16 }}>
            <View>
              <CitronEyebrow citron>STEP 5 OF 5 · BLUEPRINT</CitronEyebrow>
              <Text style={{ ...T.cardTitle, color: C.ink, marginTop: 6 }}>READY TO</Text>
              <Text style={{ ...T.cardTitle, color: C.ink }}>TRAIN</Text>
            </View>

            <CitronCard style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ gap: 6 }}>
                <CitronEyebrow>TENDON PRIOR</CitronEyebrow>
                <TendonMaterialBadge
                  tier={starterPrior.tier}
                  confidence={crankyTendons.length > 0 ? 'flagged' : 'estimated'}
                />
              </View>
              <View style={{ alignItems: 'flex-end', gap: 4 }}>
                <CitronEyebrow>CALIBRATED</CitronEyebrow>
                <Text style={{ color: C.ink, fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                  {calibratedCount} / 5
                </Text>
              </View>
            </CitronCard>

            {chosenPlanObj && (
              <CitronCard outlined withRings style={{ gap: 10 }}>
                <CitronEyebrow citron>RECOMMENDED · {chosenPlanObj.daysPerWeek}D / WK</CitronEyebrow>
                <Text style={{ color: C.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.6 }}>
                  {chosenPlanObj.name.toUpperCase()}
                </Text>
                <Text style={{ color: C.text, fontSize: 13.5, lineHeight: 19 }}>
                  {chosenPlanObj.description}
                </Text>
              </CitronCard>
            )}

            <CitronCard style={{ gap: 10 }}>
              <CitronEyebrow>OR CHOOSE ANOTHER SPLIT</CitronEyebrow>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
                {plans.map((pl) => (
                  <SelectPill
                    key={pl.id}
                    label={`${pl.name.split(' (')[0]} · ${pl.daysPerWeek}d`}
                    active={pl.id === activePlanChoice}
                    onPress={() => setSelectedPlanId(pl.id)}
                  />
                ))}
              </View>
            </CitronCard>

            <Pressable
              onPress={() => setDisclaimerChecked((v) => !v)}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 12,
                backgroundColor: C.surface,
                borderRadius: 16,
                padding: 14,
                borderWidth: 1,
                borderColor: disclaimerChecked ? C.citron : C.hairline,
              }}>
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 6,
                  backgroundColor: disclaimerChecked ? C.citron : 'transparent',
                  borderWidth: disclaimerChecked ? 0 : 1.5,
                  borderColor: C.tertiary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: 2,
                }}>
                {disclaimerChecked && <Check size={13} color={C.onCitron} strokeWidth={3} />}
              </View>
              <Text style={{ flex: 1, color: C.secondary, fontSize: 12, lineHeight: 17 }}>
                <Text style={{ color: C.ink, fontWeight: '700' }}>Non-diagnostic notice: </Text>
                Sinew tracks workload ratios and training guidance only — not medical advice. Stop any lift that causes sharp pain and consult a clinician.
              </Text>
            </Pressable>
          </View>
        )}

      </ScrollView>

      {/* Sticky 58pt Full-Width Citron Capsule CTA (DESIGN.md: always reachable above fold) */}
      <View
        style={{
          paddingHorizontal: S.margin,
          paddingTop: 10,
          paddingBottom: 18,
          backgroundColor: tokens.background,
          borderTopWidth: 0.5,
          borderTopColor: C.hairline,
        }}>
        <CitronCapsuleButton
          label={
            step < TOTAL_STEPS
              ? step === 4 && calibratedCount === 0
                ? 'SKIP LIFTS & CONTINUE'
                : 'CONTINUE'
              : 'ENTER SINEW'
          }
          disabled={step === 5 && !disclaimerChecked}
          onPress={() => {
            if (step < TOTAL_STEPS) setStep((s) => s + 1);
            else handleFinish(false);
          }}
        />
      </View>
    </SafeAreaView>
  );
}
