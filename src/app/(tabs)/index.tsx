import { useRouter } from 'expo-router';
import {
  ArrowUpRight,
  Camera,
  Clock,
  Dumbbell,
  Flame,
  ListChecks,
  Plus,
  Settings,
  ShieldCheck,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, SafeAreaView, ScrollView, Text, View } from 'react-native';

import { AcwrDot, TendonMaterialBadge } from '@/components/bodygraph/RankBadges';
import { WeeklyRingsStrip } from '@/components/bodygraph/WeeklyRingsStrip';
import { WeeklyVolumeBarChart } from '@/components/charts/SinewCharts';
import {
  ArrowCircleButton,
  CitronCapsuleButton,
  CitronCard,
  CitronEyebrow,
  CitronMetaPill,
  CitronProgressRing,
  CitronWeekStrip,
  CodeTile,
} from '@/components/citron/CitronPrimitives';
import { TENDON_ANCHORS, TENDON_MAP } from '@/data/catalog';
import { fromGrams } from '@/engines/calc';
import { scoreToTendonRank } from '@/engines/ranking';
import { evaluateDeloadRecommendation, evaluateTendonWarning } from '@/engines/tendon';
import { useSyncUniwindTheme } from '@/hooks/useAppTheme';
import { useSinew } from '@/store/sinewStore';
import { computeWeeklyRecap } from '@/store/slices/weeklyStats';
import { CITRON_CADRE, splitTwoLines } from '@/theme/tokens';
import type { Side } from '@/types/domain';

const C = CITRON_CADRE.colors;
const S = CITRON_CADRE.spacing;
const T = CITRON_CADRE.type;

const WEEKDAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function TodayScreen() {
  const router = useRouter();
  const {
    data,
    activePlan,
    nextWorkoutRoutine,
    nextWorkoutReason,
    dueMorningCheckTendons,
    getWeeklyVolumeSeries,
    startWorkout,
    submitMorningCheck,
    launchTendonArmor,
    enableManualDeloadWeek,
    dismissDeloadUntil,
  } = useSinew();
  const tokens = useSyncUniwindTheme(data.profile.themeMode);

  const [checkSide, setCheckSide] = useState<Side>('both');
  const [confirmReplaceBlank, setConfirmReplaceBlank] = useState(false);

  const deloadRec = useMemo(
    () => evaluateDeloadRecommendation(data.sessions, data.tendonStates, Date.now()),
    [data.sessions, data.tendonStates]
  );

  const weeklySeries = getWeeklyVolumeSeries();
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
  const unit = data.profile.preferredUnit;
  const pendingProps = data.proposals.filter((p) => p.status === 'pending');
  const activeRoutinesCount = useMemo(
    () => data.routines.filter((r) => !r.archivedAt).length,
    [data.routines]
  );

  const todayHeaderDate = useMemo(() => {
    const now = new Date();
    const wk = now.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase();
    const mo = now.toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
    return `${wk}, ${mo} ${now.getDate()}`;
  }, []);

  const { weekDays, weeklyCount, weeklyGoal, streakWeeks, total7dVolume, volDeltaPct } = useMemo(() => {
    const now = new Date();
    const goal = data.profile.daysPerWeekGoal ?? 4;
    const sessionDates = new Set(data.sessions.map((s) => s.workoutDate));

    // Monday-anchored 7-day Citron Cadre strip
    const mondayOffset = (now.getDay() + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
    const days = Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const iso = d.toISOString().slice(0, 10);
      const isToday = i === mondayOffset;
      const isDone = sessionDates.has(iso);
      const isFuture = i > mondayOffset;
      const status: 'done' | 'today' | 'upcoming' | 'rest' = isToday
        ? 'today'
        : isDone
          ? 'done'
          : isFuture && i % 2 === 0
            ? 'upcoming'
            : 'rest';
      return { label: WEEKDAY_SHORT[i], dateNum: d.getDate(), status };
    });

    const weekStartMs = monday.getTime();
    const count = data.sessions.filter((s) => Date.parse(s.completedAt ?? s.startedAt) >= weekStartMs).length;

    const weekKey = (iso: string) => {
      const d = new Date(`${iso}T12:00:00`);
      const jan1 = new Date(d.getFullYear(), 0, 1);
      const week = Math.ceil(((d.getTime() - jan1.getTime()) / 86400000 + jan1.getDay() + 1) / 7);
      return `${d.getFullYear()}-W${week}`;
    };
    const wkSet = new Set(data.sessions.map((s) => weekKey(s.workoutDate)));
    let streak = 0;
    for (let i = 0; i < 104; i++) {
      const d = new Date(now.getTime() - i * 7 * 86400000);
      if (wkSet.has(weekKey(d.toISOString().slice(0, 10)))) streak++;
      else if (i > 0) break;
    }

    const nowMs = Date.now();
    const cur7 = data.sessions
      .filter((s) => nowMs - Date.parse(s.completedAt ?? s.startedAt) <= 7 * 86400000)
      .reduce((acc, s) => acc + s.totalVolumeG, 0);
    const prev7 = data.sessions
      .filter((s) => {
        const age = nowMs - Date.parse(s.completedAt ?? s.startedAt);
        return age > 7 * 86400000 && age <= 14 * 86400000;
      })
      .reduce((acc, s) => acc + s.totalVolumeG, 0);
    const delta = prev7 > 0 ? Math.round(((cur7 - prev7) / prev7) * 1000) / 10 : null;

    return {
      weekDays: days,
      weeklyCount: count,
      weeklyGoal: goal,
      streakWeeks: streak,
      total7dVolume: Math.round(fromGrams(cur7, unit, 0)),
      volDeltaPct: delta,
    };
  }, [data.sessions, data.profile.daysPerWeekGoal, unit]);

  const handleStartNext = () => {
    if (data.activeSession) {
      router.push('/workout/active');
      return;
    }
    startWorkout(nextWorkoutRoutine?.id ?? null);
    router.push('/workout/active');
  };

  const handleQuickEmpty = () => {
    if (data.activeSession && data.activeSession.exercises.length > 0) {
      setConfirmReplaceBlank(true);
      return;
    }
    if (data.activeSession) {
      router.push('/workout/active');
      return;
    }
    startWorkout(null, 'Blank Workout');
    router.push('/workout/active');
  };

  const handleOpenRoutines = () => {
    router.push('/(tabs)/train?section=routines');
  };

  const flaggedTendons = TENDON_ANCHORS.filter((a) => {
    const st = data.tendonStates[a.id];
    const w = evaluateTendonWarning(st);
    return w.level === 'amber' || w.level === 'red';
  });

  const displayFirst = data.profile.displayName?.trim().split(' ')[0]?.toUpperCase();
  const heroName = data.activeSession ? data.activeSession.name : nextWorkoutRoutine?.name ?? 'Quick Session';
  const [heroLine1, heroLine2] = splitTwoLines(heroName);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: tokens.background }}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: S.margin,
          paddingTop: 14,
          paddingBottom: 120,
          gap: 18,
        }}>
        {/* Header — Matches Citron Cadre Panel 2 */}
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <CitronEyebrow>{todayHeaderDate}</CitronEyebrow>
            <Text style={{ ...T.screenTitle, color: C.ink, marginTop: 6 }} numberOfLines={1}>
              {displayFirst ? `LET'S WORK, ${displayFirst}` : "LET'S WORK"}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              onPress={() => router.push('/tools/photos')}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: C.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Camera size={17} color={C.secondary} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/settings')}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                height: 38,
                borderRadius: 19,
                backgroundColor: C.surface,
                paddingHorizontal: 12,
                borderWidth: 1,
                borderColor: C.hairline,
              }}>
              <Flame size={14} color={C.citron} fill={streakWeeks > 0 ? C.citron : 'transparent'} />
              <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}>
                {streakWeeks}
              </Text>
              <Settings size={14} color={C.secondary} style={{ marginLeft: 2 }} />
            </Pressable>
          </View>
        </View>

        {/* Week Strip + 7-Day Activity Rings */}
        <CitronWeekStrip days={weekDays} />
        <Pressable
          onPress={() => router.push('/tools/awards')}
          style={{
            backgroundColor: C.surface,
            borderRadius: 18,
            paddingHorizontal: 14,
            paddingVertical: 10,
            gap: 8,
            borderWidth: 0.75,
            borderColor: 'rgba(255,255,255,0.06)',
          }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: C.tertiary, fontSize: 9.5, fontWeight: '800', letterSpacing: 1.2 }}>
              ACTIVITY RINGS · {weeklyRecap.daysTrained}D TRAINED
            </Text>
            <Text style={{ color: C.citron, fontSize: 10, fontWeight: '800' }}>Awards →</Text>
          </View>
          <WeeklyRingsStrip days={weeklyRecap.dailyRings} paletteMode={data.bodyDisplayPrefs.rankPaletteMode} />
        </Pressable>

        {/* Pending Progression Proposals Banner */}
        {pendingProps.length > 0 && data.lastReviewSessionId && (
          <Pressable
            onPress={() => router.push(`/workout/review/${data.lastReviewSessionId}`)}
            style={{
              backgroundColor: C.surface,
              borderRadius: 18,
              borderLeftWidth: 3,
              borderLeftColor: C.citron,
              paddingHorizontal: 14,
              paddingVertical: 12,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={{ color: C.ink, fontSize: 14, fontWeight: '700' }}>
                {pendingProps.length} proposal{pendingProps.length === 1 ? '' : 's'} ready to review
              </Text>
              <Text style={{ color: C.secondary, fontSize: 12, marginTop: 2 }}>
                Confirm targets or pick tendon-safe loads.
              </Text>
            </View>
            <View
              style={{
                backgroundColor: C.citronWash,
                borderRadius: 9999,
                paddingHorizontal: 12,
                paddingVertical: 6,
              }}>
              <Text style={{ color: C.citron, fontSize: 11.5, fontWeight: '800' }}>REVIEW</Text>
            </View>
          </Pressable>
        )}

        {/* 24h Morning Joint Check (when due) */}
        {dueMorningCheckTendons.length > 0 && (
          <CitronCard style={{ gap: 12 }}>
            <CitronEyebrow citron>24H MORNING JOINT CHECK</CitronEyebrow>
            {dueMorningCheckTendons.slice(0, 1).map((tid) => {
              const anchor = TENDON_MAP[tid];
              return (
                <View key={tid} style={{ gap: 10 }}>
                  <Text style={{ color: C.ink, fontSize: 16, fontWeight: '700' }}>
                    How does your {anchor.displayName} feel this morning?
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['both', 'left', 'right'] as Side[]).map((s) => {
                      const active = checkSide === s;
                      return (
                        <Pressable
                          key={s}
                          onPress={() => setCheckSide(s)}
                          style={{
                            backgroundColor: active ? C.citron : C.raised,
                            borderRadius: 9999,
                            paddingHorizontal: 14,
                            paddingVertical: 7,
                          }}>
                          <Text
                            style={{
                              color: active ? C.onCitron : C.text,
                              fontSize: 12,
                              fontWeight: '700',
                              textTransform: 'capitalize',
                            }}>
                            {s}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Pressable
                      onPress={() => submitMorningCheck(tid, 1, checkSide)}
                      style={{ flex: 1, backgroundColor: C.citron, borderRadius: 9999, paddingVertical: 11, alignItems: 'center' }}>
                      <Text style={{ color: C.onCitron, fontSize: 12.5, fontWeight: '800' }}>0–2 Good</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => submitMorningCheck(tid, 3, checkSide)}
                      style={{ flex: 1, backgroundColor: C.raised, borderRadius: 9999, paddingVertical: 11, alignItems: 'center' }}>
                      <Text style={{ color: C.ink, fontSize: 12.5, fontWeight: '700' }}>3–4 Tight</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => submitMorningCheck(tid, 6, checkSide)}
                      style={{ flex: 1, backgroundColor: C.raised, borderWidth: 1, borderColor: C.hairline, borderRadius: 9999, paddingVertical: 11, alignItems: 'center' }}>
                      <Text style={{ color: C.secondary, fontSize: 12.5, fontWeight: '700' }}>5+ Sore</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </CitronCard>
        )}

        {/* THE ONE CITRON-OUTLINED HERO CARD (DESIGN.md signature) */}
        <CitronCard outlined withRings>
          <View style={{ gap: 14, paddingRight: 16 }}>
            <CitronEyebrow citron>
              {activePlan
                ? `TODAY · WEEK ${data.activePlan?.currentWeekNumber ?? 1} · ${activePlan.daysPerWeek}D/WK`
                : 'TODAY · QUICK START'}
            </CitronEyebrow>

            <View style={{ gap: 2 }}>
              <Text style={{ ...T.cardTitle, color: C.ink }}>{heroLine1}</Text>
              {heroLine2 && <Text style={{ ...T.cardTitle, color: C.ink }}>{heroLine2}</Text>}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {nextWorkoutRoutine && !data.activeSession && (
                <>
                  <CitronMetaPill
                    icon={<Clock size={12} color={C.secondary} />}
                    label={`${nextWorkoutRoutine.estimatedMinutes} min`}
                  />
                  <CitronMetaPill
                    icon={<Dumbbell size={12} color={C.secondary} />}
                    label={`${nextWorkoutRoutine.exercises.length} moves`}
                  />
                </>
              )}
              <CitronMetaPill
                label={data.activePlan?.scheduleMode === 'calendar' ? 'Calendar' : 'Rolling'}
              />
            </View>
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: 22,
              gap: 10,
            }}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: C.text, fontSize: 13.5, fontWeight: '600', lineHeight: 18 }} numberOfLines={2}>
                {data.activeSession ? 'Session currently live' : nextWorkoutReason}
              </Text>
              <Text style={{ color: C.tertiary, fontSize: 11.5, fontWeight: '600' }}>
                {activePlan ? 'From your active plan' : 'Recommended session'}
              </Text>
            </View>
            <ArrowCircleButton
              label={data.activeSession ? 'Resume' : 'Start'}
              size={54}
              onPress={handleStartNext}
            />
          </View>
        </CitronCard>

        {/* Quick 3-Way Choice: Blank Workout vs. Browse Routine List */}
        <View style={{ flexDirection: 'row', gap: S.cardGap }}>
          <Pressable
            onPress={handleQuickEmpty}
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: C.surface,
              borderRadius: 20,
              padding: 15,
              borderWidth: 1,
              borderColor: C.hairline,
              gap: 10,
              opacity: pressed ? 0.85 : 1,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            })}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: C.citronWash,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Plus size={18} color={C.citron} strokeWidth={2.6} />
            </View>
            <View style={{ gap: 2 }}>
              <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '800', letterSpacing: -0.2, textTransform: 'uppercase' }}>
                Blank Workout
              </Text>
              <Text style={{ color: C.secondary, fontSize: 11.5 }}>
                Empty log · add moves
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={handleOpenRoutines}
            style={({ pressed }) => ({
              flex: 1,
              backgroundColor: C.surface,
              borderRadius: 20,
              padding: 15,
              borderWidth: 1,
              borderColor: C.hairline,
              gap: 10,
              opacity: pressed ? 0.85 : 1,
              transform: [{ scale: pressed ? 0.98 : 1 }],
            })}>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: C.raised,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <ListChecks size={18} color={C.ink} strokeWidth={2.2} />
            </View>
            <View style={{ gap: 2 }}>
              <Text style={{ color: C.ink, fontSize: 13.5, fontWeight: '800', letterSpacing: -0.2, textTransform: 'uppercase' }}>
                My Routines
              </Text>
              <Text style={{ color: C.secondary, fontSize: 11.5 }}>
                {activeRoutinesCount} saved templates
              </Text>
            </View>
          </Pressable>
        </View>

        {/* THIS WEEK & STREAK Progress Ring Cards (Matches Panel 3) */}
        <View style={{ flexDirection: 'row', gap: S.cardGap }}>
          <CitronCard style={{ flex: 1, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <CitronEyebrow>THIS WEEK</CitronEyebrow>
              <CitronProgressRing
                progress={weeklyCount / Math.max(1, weeklyGoal)}
                size={40}
                strokeWidth={5}
              />
            </View>
            <View>
              <Text style={{ color: C.ink, fontSize: 32, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] }}>
                {weeklyCount}{' '}
                <Text style={{ color: C.secondary, fontSize: 15, fontWeight: '600' }}>
                  of {weeklyGoal}
                </Text>
              </Text>
              <Text style={{ color: C.tertiary, fontSize: 12, marginTop: 2 }}>
                {Math.max(0, weeklyGoal - weeklyCount)} sessions to go
              </Text>
            </View>
          </CitronCard>

          <CitronCard style={{ flex: 1, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <CitronEyebrow>STREAK</CitronEyebrow>
              <CitronProgressRing
                progress={Math.min(1, streakWeeks / 8)}
                size={40}
                strokeWidth={5}
              />
            </View>
            <View>
              <Text style={{ color: C.ink, fontSize: 32, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] }}>
                {streakWeeks}{' '}
                <Text style={{ color: C.secondary, fontSize: 15, fontWeight: '600' }}>
                  wks
                </Text>
              </Text>
              <Text style={{ color: C.tertiary, fontSize: 12, marginTop: 2 }}>
                Keep the rhythm
              </Text>
            </View>
          </CitronCard>
        </View>

        {/* Weekly Volume Bar Chart (Citron Cadre Panel 3 style) */}
        <CitronCard style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
            <View>
              <CitronEyebrow>VOLUME · LAST 7 DAYS</CitronEyebrow>
              <Text style={{ ...T.figure, color: C.ink, marginTop: 6 }}>
                {total7dVolume.toLocaleString()}{' '}
                <Text style={{ color: C.secondary, fontSize: 18, fontWeight: '600' }}>{unit}</Text>
              </Text>
            </View>
            {volDeltaPct !== null && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 3,
                  backgroundColor: volDeltaPct >= 0 ? C.citronWash : C.raised,
                  borderRadius: 9999,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                }}>
                {volDeltaPct >= 0 && <ArrowUpRight size={13} color={C.citron} />}
                <Text
                  style={{
                    color: volDeltaPct >= 0 ? C.citron : C.secondary,
                    fontSize: 12,
                    fontWeight: '800',
                    fontVariant: ['tabular-nums'],
                  }}>
                  {volDeltaPct > 0 ? `${volDeltaPct}%` : `${volDeltaPct}%`}
                </Text>
              </View>
            )}
          </View>
          <WeeklyVolumeBarChart data={weeklySeries} unitLabel={unit} />
        </CitronCard>

        {/* Auto-Deload Week Recommendation Banner (P1-D) */}
        {(() => {
          const dismissedUntil = data.activePlan?.deloadDismissedUntil
            ? Date.parse(data.activePlan.deloadDismissedUntil)
            : 0;
          const manualDeloadUntil = data.activePlan?.manualDeloadWeekUntil
            ? Date.parse(data.activePlan.manualDeloadWeekUntil)
            : 0;
          const now = Date.now();
          if (manualDeloadUntil > now) {
            return (
              <CitronCard style={{ padding: 14, gap: 4 }}>
                <CitronEyebrow citron>DELOAD WEEK ACTIVE</CitronEyebrow>
                <Text style={{ color: C.secondary, fontSize: 12.5, lineHeight: 18 }}>
                  Weight progression proposals are paused until {new Date(manualDeloadUntil).toISOString().slice(0, 10)}. Aim for -30% volume & crisp tempo.
                </Text>
              </CitronCard>
            );
          }
          if (dismissedUntil > now) return null;
          if (!deloadRec.recommended) return null;
          return (
            <CitronCard style={{ padding: 16, gap: 10, borderColor: C.citron, borderWidth: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <CitronEyebrow citron>
                  {deloadRec.severity === 'urgent' ? 'DELOAD RECOMMENDED · URGENT' : 'DELOAD RECOMMENDED'}
                </CitronEyebrow>
              </View>
              <Text style={{ color: C.ink, fontSize: 14, fontWeight: '800' }}>
                Take a 1-week reset to protect joints &amp; rebound stronger
              </Text>
              {deloadRec.reasons.map((r) => (
                <Text key={r} style={{ color: C.secondary, fontSize: 12 }}>
                  • {r}
                </Text>
              ))}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 2 }}>
                <Pressable
                  onPress={() => enableManualDeloadWeek(7)}
                  style={{
                    flex: 1,
                    backgroundColor: C.citron,
                    borderRadius: 9999,
                    paddingVertical: 9,
                    alignItems: 'center',
                  }}>
                  <Text style={{ color: C.onCitron, fontSize: 12, fontWeight: '800' }}>Enable Deload</Text>
                </Pressable>
                <Pressable
                  onPress={() => dismissDeloadUntil(7)}
                  style={{
                    paddingHorizontal: 14,
                    backgroundColor: C.raised,
                    borderRadius: 9999,
                    paddingVertical: 9,
                    alignItems: 'center',
                  }}>
                  <Text style={{ color: C.secondary, fontSize: 12, fontWeight: '700' }}>Next Week</Text>
                </Pressable>
              </View>
            </CitronCard>
          );
        })()}

        {/* Tendon Status (flat graphite list with inset hairlines) */}
        {data.profile.tendonMode !== 'minimal' && (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <ShieldCheck size={15} color={C.citron} />
                <Text style={{ ...T.section, color: C.ink }}>TENDON READINESS</Text>
              </View>
              <Pressable onPress={() => router.push('/(tabs)/body')}>
                <Text style={{ color: C.secondary, fontSize: 12.5, fontWeight: '600' }}>Bodygraph →</Text>
              </Pressable>
            </View>

            <CitronCard style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
              {(flaggedTendons.length > 0 ? flaggedTendons : TENDON_ANCHORS.slice(0, 3)).map((anchor, idx, arr) => {
                const st = data.tendonStates[anchor.id];
                const tr = scoreToTendonRank(st.score);
                const w = evaluateTendonWarning(st);
                const code = anchor.displayName.slice(0, 2).toUpperCase();
                return (
                  <Pressable
                    key={anchor.id}
                    onPress={() => router.push(`/tendon/${anchor.id}`)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 12,
                      borderBottomWidth: idx < arr.length - 1 ? 0.5 : 0,
                      borderBottomColor: C.hairline,
                      gap: 10,
                    }}>
                    <CodeTile code={code} highlight={idx === 0 && flaggedTendons.length > 0} size={38} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ ...T.rowTitle, color: C.ink }} numberOfLines={1}>
                        {anchor.displayName}
                      </Text>
                      <View style={{ marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <TendonMaterialBadge
                          tier={tr.tier}
                          confidence={st.confidence}
                          paletteMode={data.bodyDisplayPrefs.rankPaletteMode}
                        />
                        {(w.level === 'amber' || w.level === 'red') && (
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation?.();
                              launchTendonArmor(anchor.id);
                              router.push('/workout/active');
                            }}
                            style={{
                              backgroundColor: C.citron,
                              borderRadius: 9999,
                              paddingHorizontal: 8,
                              paddingVertical: 2,
                            }}>
                            <Text style={{ color: C.onCitron, fontSize: 10, fontWeight: '800' }}>5m Armor →</Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                    <AcwrDot level={w.level} label={`${st.acwr.toFixed(2)}×`} />
                  </Pressable>
                );
              })}
            </CitronCard>
          </View>
        )}
      </ScrollView>

      {/* Guard when user taps Blank Workout while a live workout already has exercises */}
      <Modal
        visible={confirmReplaceBlank}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmReplaceBlank(false)}>
        <SafeAreaView style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(12,12,13,0.78)' }}>
          <View
            style={{
              marginHorizontal: 14,
              marginBottom: 18,
              backgroundColor: C.surface,
              borderRadius: 26,
              borderWidth: 1,
              borderColor: C.hairline,
              padding: 20,
              gap: 12,
            }}>
            <CitronEyebrow citron>WORKOUT IN PROGRESS</CitronEyebrow>
            <Text style={{ color: C.ink, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 }}>
              Resume or start blank?
            </Text>
            <Text style={{ color: C.secondary, fontSize: 13.5, lineHeight: 19 }}>
              You already have &ldquo;{data.activeSession?.name}&rdquo; open with{' '}
              {data.activeSession?.exercises.length ?? 0} exercise(s). Starting a new blank workout will replace it.
            </Text>
            <CitronCapsuleButton
              label="RESUME CURRENT WORKOUT"
              onPress={() => {
                setConfirmReplaceBlank(false);
                router.push('/workout/active');
              }}
            />
            <CitronCapsuleButton
              label="DISCARD & START BLANK"
              variant="secondary"
              onPress={() => {
                setConfirmReplaceBlank(false);
                startWorkout(null, 'Blank Workout');
                router.push('/workout/active');
              }}
            />
            <Pressable
              onPress={() => setConfirmReplaceBlank(false)}
              style={{ alignItems: 'center', paddingVertical: 6 }}>
              <Text style={{ color: C.tertiary, fontSize: 13, fontWeight: '700' }}>Cancel</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
