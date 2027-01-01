// Unified SinewRepository interface + dual-platform adapter (Schema v2):
// - Native (iOS/Android): expo-sqlite WAL + FK + dirty-digested FULL normalized sync
//   (fixes all legacy NULL FKs, populates rank caches, muscle_side_cache, rank_history,
//   body_display_prefs, routines, plans, equipment_profiles, exercise_user_prefs & proposals)
// - Web: AsyncStorage (avoids COOP/COEP SharedArrayBuffer requirements on web previews)

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type {
  BodyAreaId,
  BodyDisplayPrefs,
  EquipmentProfile,
  LoggedSet,
  MuscleSideCacheRow,
  ProgressionProposal,
  RankHistoryEntry,
  RankResult,
  TendonId,
  TendonState,
  UserProfile,
} from '@/types/domain';

export const LEGACY_ASYNC_KEY = 'sinew_v3_persisted_state_v1';
const SQLITE_SNAPSHOT_KEY = 'sinew_state_blob_v3';

export interface SyncableExerciseRank {
  exerciseId: string;
  bestE1rmG: number;
  allTimePrG: number;
  rank: RankResult;
  lastPerformedAt: string | null;
}

export interface SyncableAreaRank {
  areaId: BodyAreaId;
  rank: RankResult;
  topContributors: Array<{
    exerciseId: string;
    exerciseName: string;
    score1000: number;
    blendWeight: number;
  }>;
}

export interface SyncableRoutine {
  id: string;
  name: string;
  isSystem: boolean;
  goalTag: string | null;
  estimatedMinutes: number;
  folder?: string | null;
  archivedAt?: string | null;
  exercises: Array<{
    id: string;
    exerciseId: string;
    tierLabel: string | null;
    ruleId: string | null;
    targetSets: number;
    targetWeightG: number | null;
    targetRepMin: number | null;
    targetRepMax: number | null;
    targetDurationSec: number | null;
    tempo: string | null;
    restSec: number;
    notes: string;
    supersetGroupId: string | null;
    runtimeState: unknown;
  }>;
}

export interface SyncablePlan {
  id: string;
  name: string;
  description?: string;
  level?: string;
  daysPerWeek: number;
  cycleWeeks?: number;
  defaultScheduleMode?: 'rolling' | 'calendar';
  defaultMissedPolicy?: 'shift_next' | 'skip' | 'roll_window';
  slots: Array<{
    dayIndex: number;
    routineId: string;
    label: string;
  }>;
}

export interface SyncableActivePlan {
  planId: string;
  scheduleMode: 'rolling' | 'calendar';
  missedDayPolicy: 'shift_next' | 'skip' | 'roll_window';
  pinnedWeekdays: number[];
  currentWeekNumber: number;
  currentSlotCursor: number;
  startedAt: string;
  pausedAt?: string | null;
}

export interface SyncableExerciseUserPrefs {
  pinnedNote?: string;
  isFavorite?: boolean;
  unitOverride?: 'lb' | 'kg' | null;
  restSecOverride?: number | null;
  incrementOverrideG?: number | null;
}

export interface SyncablePersistedSnapshot {
  profile: UserProfile;
  equipmentProfile?: EquipmentProfile;
  exercisePrefs?: Record<string, SyncableExerciseUserPrefs>;
  routines?: SyncableRoutine[];
  customPlans?: SyncablePlan[];
  activePlan?: SyncableActivePlan | null;
  tendonStates: Record<TendonId, TendonState>;
  bodyweightLogs: Array<{ id: string; weightG: number; recordedAt: string }>;
  bodyMeasurements: Array<{ id: string; metric: string; value: number; recordedAt: string }>;
  morningChecks: Array<{
    id: string;
    tendonId: TendonId;
    side: 'both' | 'left' | 'right';
    triggerSessionId?: string | null;
    painScore: number;
    stiffnessMinutes?: number | null;
    zoneResult: 'green' | 'amber' | 'red';
    recordedAt: string;
  }>;
  proposals?: Array<
    ProgressionProposal & {
      id: string;
      sessionId: string;
      createdAt: string;
      resolvedAt: string | null;
    }
  >;
  sessions: Array<{
    id: string;
    routineId: string | null;
    planId: string | null;
    planWeekNumber: number | null;
    name: string;
    workoutDate: string;
    startedAt: string;
    completedAt: string | null;
    status: 'in_progress' | 'completed';
    isPaused: boolean;
    pausedAt: string | null;
    pausedDurationSec: number;
    isImported?: boolean;
    importSource?: string | null;
    routineSnapshot: unknown;
    bodyweightAtSessionG: number;
    totalVolumeG: number;
    totalWorkingSets: number;
    totalTutSec: number;
    notes: string;
    exercises: Array<{
      id: string;
      exerciseId: string;
      routineExerciseId: string | null;
      origin: 'template' | 'added' | 'swapped';
      replacesExerciseId: string | null;
      swapScope: 'today_only' | 'update_routine' | null;
      supersetGroupId: string | null;
      tempo: string | null;
      routineNoteSnapshot: string;
      notes: string;
      sets: LoggedSet[];
    }>;
  }>;
  // Derived v2 caches & preferences
  exerciseRanks?: SyncableExerciseRank[];
  areaRanks?: Record<BodyAreaId, SyncableAreaRank>;
  muscleSideCache?: MuscleSideCacheRow[];
  rankHistory?: RankHistoryEntry[];
  bodyDisplayPrefs?: BodyDisplayPrefs;
}

export interface SinewRepository {
  backend: 'sqlite' | 'async_storage';
  loadStateJson(): Promise<string | null>;
  saveStateJson(serialized: string): Promise<void>;
  syncNormalizedState?(state: SyncablePersistedSnapshot): Promise<void>;
  getRankHistory?(entityType?: 'exercise' | 'body_area' | 'tendon', entityId?: string): Promise<RankHistoryEntry[]>;
  getMuscleSideCache?(): Promise<MuscleSideCacheRow[]>;
  clearState(): Promise<void>;
}

const VALID_MEASUREMENT_METRICS = new Set([
  'bodyfat_pct', 'neck_cm', 'shoulders_cm', 'chest_cm', 'waist_cm', 'hips_cm',
  'bicep_l_cm', 'bicep_r_cm', 'forearm_l_cm', 'forearm_r_cm',
  'thigh_l_cm', 'thigh_r_cm', 'calf_l_cm', 'calf_r_cm',
]);

async function createSqliteRepository(): Promise<SinewRepository> {
  const { getDatabase } = await import('@/db/sqliteLoader');
  const db = await getDatabase();

  // One-time seamless migration from AsyncStorage blob into SQLite app_meta snapshot
  const migratedFlag = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'migrated_from_async'`
  );
  if (!migratedFlag) {
    const legacy = await AsyncStorage.getItem(LEGACY_ASYNC_KEY);
    if (legacy) {
      await db.withTransactionAsync(async () => {
        const now = new Date().toISOString();
        await db.runAsync(
          `INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)`,
          SQLITE_SNAPSHOT_KEY,
          legacy,
          now
        );
        await db.runAsync(
          `INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES ('migrated_from_async', '1', ?)`,
          now
        );
      });
    } else {
      await db.runAsync(
        `INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES ('migrated_from_async', '1', ?)`,
        new Date().toISOString()
      );
    }
  }

  const digests: Record<string, string> = {};

  return {
    backend: 'sqlite',
    async loadStateJson() {
      const row = await db.getFirstAsync<{ value: string }>(
        `SELECT value FROM app_meta WHERE key = ?`,
        SQLITE_SNAPSHOT_KEY
      );
      return row?.value ?? null;
    },
    async saveStateJson(serialized: string) {
      await db.runAsync(
        `INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES (?, ?, ?)`,
        SQLITE_SNAPSHOT_KEY,
        serialized,
        new Date().toISOString()
      );
    },
    async syncNormalizedState(state: SyncablePersistedSnapshot) {
      const now = new Date().toISOString();
      const bwDigest = JSON.stringify(state.bodyweightLogs);
      const bmDigest = JSON.stringify(state.bodyMeasurements);
      const mcDigest = JSON.stringify(state.morningChecks);
      const sesDigest = JSON.stringify(state.sessions);
      const rtDigest = JSON.stringify(state.routines ?? []);
      const plDigest = JSON.stringify(state.customPlans ?? []);
      const apDigest = JSON.stringify(state.activePlan ?? null);
      const eqDigest = JSON.stringify(state.equipmentProfile ?? null);
      const prefDigest = JSON.stringify(state.exercisePrefs ?? {});
      const propDigest = JSON.stringify(state.proposals ?? []);
      const exRankDigest = JSON.stringify(state.exerciseRanks ?? []);
      const arRankDigest = JSON.stringify(state.areaRanks ?? {});
      const msDigest = JSON.stringify(state.muscleSideCache ?? []);
      const rhDigest = JSON.stringify(state.rankHistory ?? []);
      const dpDigest = JSON.stringify(state.bodyDisplayPrefs ?? null);

      await db.withTransactionAsync(async () => {
        // 1. User profile (all v2 columns)
        const p = state.profile;
        const safeAge = Math.min(110, Math.max(13, Math.round(p.ageYears)));
        await db.runAsync(
          `INSERT OR REPLACE INTO user_profile (
            id, age_years, sex, rank_curve_sex, preferred_unit, theme_mode, training_age,
            tendon_mode, week_start_day, keep_screen_awake, auto_start_rest, timer_feedback,
            default_rest_compound_sec, default_rest_isolation_sec, disclaimer_accepted_at,
            display_name, primary_goal, days_per_week_goal, equipment_access,
            use_custom_keypad, high_contrast_digits, timer_sound_preset, metric_goals_json,
            updated_at
          ) VALUES ('local_user', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          safeAge,
          p.sex,
          p.rankCurveSex,
          p.preferredUnit,
          p.themeMode,
          p.trainingAge,
          p.tendonMode,
          p.weekStartDay,
          p.keepScreenAwake ? 1 : 0,
          p.autoStartRest ? 1 : 0,
          p.timerFeedback,
          p.defaultRestCompoundSec,
          p.defaultRestIsolationSec,
          p.disclaimerAcceptedAt ?? null,
          p.displayName ?? null,
          p.primaryGoal ?? null,
          p.daysPerWeekGoal ?? null,
          p.equipmentAccess ?? null,
          p.useCustomKeypad ? 1 : 0,
          p.highContrastDigits ? 1 : 0,
          p.timerSoundPreset ?? 'classic',
          JSON.stringify(p.metricGoals ?? {}),
          now
        );

        // 2. Equipment profile
        if (state.equipmentProfile && digests.eq !== eqDigest) {
          const eq = state.equipmentProfile;
          await db.runAsync(
            `INSERT OR REPLACE INTO equipment_profiles (
              id, name, is_default, bar_weight_g, plates_json, db_increments_json, cable_increment_g, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            eq.id,
            eq.name,
            eq.isDefault ? 1 : 0,
            Math.round(eq.barWeightG),
            JSON.stringify(eq.plates),
            JSON.stringify(eq.dbIncrements),
            Math.round(eq.cableIncrementG),
            eq.updatedAt || now
          );
          digests.eq = eqDigest;
        }

        // 3. Exercise user prefs
        if (state.exercisePrefs && digests.pref !== prefDigest) {
          for (const [exerciseId, ep] of Object.entries(state.exercisePrefs)) {
            await db.runAsync(
              `INSERT OR REPLACE INTO exercise_user_prefs (
                exercise_id, pinned_note, is_favorite, unit_override, rest_sec_override,
                increment_override_g, last_performed_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)`,
              exerciseId,
              ep.pinnedNote ?? '',
              ep.isFavorite ? 1 : 0,
              ep.unitOverride ?? null,
              ep.restSecOverride ?? null,
              ep.incrementOverrideG ?? null,
              now
            );
          }
          digests.pref = prefDigest;
        }

        // 4. Routines & routine_exercises
        if (state.routines && digests.rt !== rtDigest) {
          for (const rt of state.routines) {
            await db.runAsync(
              `INSERT OR REPLACE INTO routines (
                id, name, description, is_system, goal_tag, estimated_minutes, folder, archived_at, created_at, updated_at, deleted_at
              ) VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, ?, NULL)`,
              rt.id,
              rt.name,
              rt.isSystem ? 1 : 0,
              rt.goalTag ?? null,
              rt.estimatedMinutes,
              rt.folder ?? null,
              rt.archivedAt ?? null,
              now,
              now
            );
            await db.runAsync(`DELETE FROM routine_exercises WHERE routine_id = ?`, rt.id);
            for (let pos = 0; pos < rt.exercises.length; pos++) {
              const re = rt.exercises[pos];
              await db.runAsync(
                `INSERT OR IGNORE INTO routine_exercises (
                  id, routine_id, exercise_id, position, superset_group_id, tier_label,
                  progression_rule_id, target_sets, target_rep_min, target_rep_max,
                  target_weight_g, target_duration_sec, target_rpe, tempo, rest_sec, notes,
                  progression_state_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
                re.id,
                rt.id,
                re.exerciseId,
                pos,
                re.supersetGroupId,
                re.tierLabel,
                re.ruleId,
                re.targetSets,
                re.targetRepMin,
                re.targetRepMax,
                re.targetWeightG === null ? null : Math.round(re.targetWeightG),
                re.targetDurationSec,
                re.tempo,
                re.restSec,
                re.notes ?? '',
                JSON.stringify(re.runtimeState ?? {}),
                now
              );
            }
          }
          digests.rt = rtDigest;
        }

        // 5. Custom plans + slots
        if (state.customPlans && digests.pl !== plDigest) {
          for (const pl of state.customPlans) {
            await db.runAsync(
              `INSERT OR REPLACE INTO plans (
                id, name, description, is_system, level, days_per_week, cycle_weeks,
                default_schedule_mode, default_missed_policy, created_at, updated_at, deleted_at
              ) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, NULL)`,
              pl.id,
              pl.name,
              pl.description ?? '',
              pl.level ?? 'all',
              pl.daysPerWeek,
              pl.cycleWeeks ?? 1,
              pl.defaultScheduleMode ?? 'rolling',
              pl.defaultMissedPolicy ?? 'shift_next',
              now,
              now
            );
            const weekId = `${pl.id}_w1`;
            await db.runAsync(
              `INSERT OR REPLACE INTO plan_weeks (id, plan_id, week_number, label, is_deload, deload_volume_pct, deload_intensity_pct)
               VALUES (?, ?, 1, 'Week 1', 0, 1.0, 1.0)`,
              weekId,
              pl.id
            );
            await db.runAsync(`DELETE FROM plan_day_slots WHERE plan_week_id = ?`, weekId);
            for (let i = 0; i < pl.slots.length; i++) {
              const s = pl.slots[i];
              await db.runAsync(
                `INSERT OR IGNORE INTO plan_day_slots (id, plan_week_id, day_index, routine_id, label, is_optional_bonus)
                 VALUES (?, ?, ?, ?, ?, 0)`,
                `${weekId}_d${i}`,
                weekId,
                Math.min(6, Math.max(0, s.dayIndex)),
                s.routineId,
                s.label ?? ''
              );
            }
          }
          digests.pl = plDigest;
        }

        // 6. Active plan state
        if (digests.ap !== apDigest) {
          if (!state.activePlan) {
            await db.runAsync(`DELETE FROM active_plan_state`);
          } else {
            const ap = state.activePlan;
            await db.runAsync(
              `INSERT OR REPLACE INTO active_plan_state (
                id, plan_id, schedule_mode, missed_day_policy, pinned_weekdays_json,
                current_week_number, current_slot_cursor, started_at, paused_at, updated_at
              ) VALUES ('active', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              ap.planId,
              ap.scheduleMode,
              ap.missedDayPolicy,
              JSON.stringify(ap.pinnedWeekdays ?? []),
              ap.currentWeekNumber,
              ap.currentSlotCursor,
              ap.startedAt,
              ap.pausedAt ?? null,
              now
            );
          }
          digests.ap = apDigest;
        }

        // 7. Bodyweight & measurements
        if (digests.bw !== bwDigest) {
          await db.runAsync(`DELETE FROM bodyweight_logs`);
          for (const bw of state.bodyweightLogs) {
            if (bw.weightG <= 0) continue;
            await db.runAsync(
              `INSERT OR REPLACE INTO bodyweight_logs (id, weight_g, recorded_at, deleted_at) VALUES (?, ?, ?, NULL)`,
              bw.id,
              Math.round(bw.weightG),
              bw.recordedAt
            );
          }
          digests.bw = bwDigest;
        }

        if (digests.bm !== bmDigest) {
          await db.runAsync(`DELETE FROM body_measurements`);
          for (const bm of state.bodyMeasurements) {
            if (!VALID_MEASUREMENT_METRICS.has(bm.metric)) continue;
            await db.runAsync(
              `INSERT OR REPLACE INTO body_measurements (id, metric, value, recorded_at, notes, deleted_at) VALUES (?, ?, ?, ?, '', NULL)`,
              bm.id,
              bm.metric,
              bm.value,
              bm.recordedAt
            );
          }
          digests.bm = bmDigest;
        }

        // 8. Tendon states
        for (const ts of Object.values(state.tendonStates)) {
          await db.runAsync(
            `INSERT OR REPLACE INTO tendon_state (
              tendon_id, score, confidence, recovery_status, acute_load_7d, chronic_load_28d, acwr,
              ready_at, last_stimulus_at, pending_check_due_at, pending_check_session_id,
              clean_weeks_streak, baseline_test_value, latest_test_value, latest_morning_pain,
              affected_side, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ts.tendonId,
            Math.min(1000, Math.max(1, Math.round(ts.score))),
            ts.confidence,
            ts.recoveryStatus,
            ts.acuteLoad7d,
            ts.chronicLoad28d,
            ts.acwr,
            ts.readyAt,
            ts.lastStimulusAt,
            ts.pendingCheckDueAt,
            ts.pendingCheckSessionId,
            ts.cleanWeeksStreak,
            ts.baselineTestValue,
            ts.latestTestValue,
            ts.latestMorningPain,
            ts.affectedSide,
            ts.updatedAt
          );
        }

        // 9. Morning checks (preserves trigger_session_id & stiffness_minutes)
        if (digests.mc !== mcDigest) {
          await db.runAsync(`DELETE FROM morning_checks`);
          for (const mc of state.morningChecks) {
            await db.runAsync(
              `INSERT OR REPLACE INTO morning_checks (id, tendon_id, side, trigger_session_id, pain_score, stiffness_minutes, zone_result, recorded_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              mc.id,
              mc.tendonId,
              mc.side,
              mc.triggerSessionId ?? null,
              Math.min(10, Math.max(0, Math.round(mc.painScore))),
              mc.stiffnessMinutes ?? null,
              mc.zoneResult,
              mc.recordedAt
            );
          }
          digests.mc = mcDigest;
        }

        // 10. Sessions, session_exercises & logged_sets (with real routine_id, plan_id, replaces_exercise_id, parent_set_id)
        const sessionsChanged = digests.ses !== sesDigest;
        if (sessionsChanged) {
          const validRoutineRows = await db.getAllAsync<{ id: string }>(`SELECT id FROM routines`);
          const validRoutineIds = new Set(validRoutineRows.map((r) => r.id));
          const validPlanRows = await db.getAllAsync<{ id: string }>(`SELECT id FROM plans`);
          const validPlanIds = new Set(validPlanRows.map((r) => r.id));

          await db.runAsync(`DELETE FROM logged_sets`);
          await db.runAsync(`DELETE FROM session_exercises`);
          await db.runAsync(`DELETE FROM sessions`);

          for (const ses of state.sessions) {
            const safeRoutineId = ses.routineId && validRoutineIds.has(ses.routineId) ? ses.routineId : null;
            const safePlanId = ses.planId && validPlanIds.has(ses.planId) ? ses.planId : null;
            await db.runAsync(
              `INSERT OR REPLACE INTO sessions (
                id, routine_id, plan_id, plan_week_number, name, workout_date, started_at, completed_at,
                status, is_paused, paused_at, paused_duration_sec, is_imported, import_source,
                routine_snapshot_json, bodyweight_at_session_g, total_volume_g, total_working_sets, total_tut_sec, notes
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              ses.id,
              safeRoutineId,
              safePlanId,
              ses.planWeekNumber,
              ses.name,
              ses.workoutDate,
              ses.startedAt,
              ses.completedAt,
              ses.status,
              ses.isPaused ? 1 : 0,
              ses.pausedAt,
              ses.pausedDurationSec,
              ses.isImported ? 1 : 0,
              ses.importSource ?? null,
              ses.routineSnapshot ? JSON.stringify(ses.routineSnapshot) : null,
              Math.round(ses.bodyweightAtSessionG),
              Math.round(ses.totalVolumeG),
              Math.round(ses.totalWorkingSets),
              Math.round(ses.totalTutSec),
              ses.notes
            );

            for (let pos = 0; pos < ses.exercises.length; pos++) {
              const se = ses.exercises[pos];
              await db.runAsync(
                `INSERT OR IGNORE INTO session_exercises (
                  id, session_id, exercise_id, routine_exercise_id, position, origin,
                  replaces_exercise_id, swap_scope, superset_group_id, tempo, routine_note_snapshot, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                se.id,
                ses.id,
                se.exerciseId,
                se.routineExerciseId,
                pos,
                se.origin,
                se.replacesExerciseId ?? null,
                se.swapScope,
                se.supersetGroupId,
                se.tempo,
                se.routineNoteSnapshot,
                se.notes
              );

              for (const st of se.sets) {
                const clampedRir = st.rir === null ? null : Math.min(5, Math.max(0, st.rir));
                const clampedRpe = st.rpe === null ? null : Math.min(10, Math.max(5, st.rpe));
                const clampedPain = st.painScore === null ? null : Math.min(10, Math.max(0, Math.round(st.painScore)));
                await db.runAsync(
                  `INSERT OR IGNORE INTO logged_sets (
                    id, session_exercise_id, parent_set_id, set_index, set_type, side, weight_g,
                    entry_unit, volume_multiplier_snapshot, reps, duration_sec, distance_cm, rir, rpe,
                    tempo, pain_score, e1rm_g, set_volume_g, is_pr_e1rm, is_pr_volume, is_completed, completed_at
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                  st.id,
                  se.id,
                  st.parentSetId ?? null,
                  st.setIndex,
                  st.setType,
                  st.side,
                  st.weightG === null ? null : Math.round(st.weightG),
                  st.entryUnit,
                  st.volumeMultiplierSnapshot,
                  st.reps,
                  st.durationSec,
                  st.distanceCm,
                  clampedRir,
                  clampedRpe,
                  st.tempo,
                  clampedPain,
                  st.e1rmG === null ? null : Math.round(st.e1rmG),
                  Math.round(st.setVolumeG),
                  st.isPrE1rm ? 1 : 0,
                  st.isPrVolume ? 1 : 0,
                  st.isCompleted ? 1 : 0,
                  st.completedAt
                );
              }
            }
          }
          digests.ses = sesDigest;
        }

        // 11. Progression proposals
        if (state.proposals && digests.prop !== propDigest) {
          await db.runAsync(`DELETE FROM progression_proposals`);
          for (const pr of state.proposals) {
            await db.runAsync(
              `INSERT OR IGNORE INTO progression_proposals (
                id, session_id, routine_exercise_id, exercise_id, rule_engine, status,
                reason_code, reason_human, tendon_warning_level, tendon_id,
                current_payload_json, proposed_payload_json, safe_alternative_json,
                user_final_payload_json, resolved_at, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
              pr.id,
              pr.sessionId,
              pr.routineExerciseId,
              pr.exerciseId,
              pr.ruleEngine,
              pr.status,
              pr.reasonCode,
              pr.reasonHuman,
              pr.tendonWarningLevel,
              pr.tendonId,
              JSON.stringify(pr.currentPayload),
              JSON.stringify(pr.proposedPayload),
              pr.safeAlternative ? JSON.stringify(pr.safeAlternative) : null,
              pr.resolvedAt,
              pr.createdAt
            );
          }
          digests.prop = propDigest;
        }

        // 12. Exercise & Area Rank Caches
        if (state.exerciseRanks && digests.exRank !== exRankDigest) {
          await db.runAsync(`DELETE FROM exercise_rank_cache`);
          for (const er of state.exerciseRanks) {
            await db.runAsync(
              `INSERT OR IGNORE INTO exercise_rank_cache (
                exercise_id, best_e1rm_90d_g, all_time_pr_e1rm_g, score_1000, percentile, tier, sub_tier, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              er.exerciseId,
              Math.round(er.bestE1rmG),
              Math.round(er.allTimePrG),
              Math.round(er.rank.score1000),
              er.rank.percentile,
              er.rank.tier,
              er.rank.subTier,
              er.lastPerformedAt ?? now
            );
          }
          digests.exRank = exRankDigest;
        }

        if (state.areaRanks && digests.arRank !== arRankDigest) {
          await db.runAsync(`DELETE FROM area_rank_cache`);
          for (const ar of Object.values(state.areaRanks)) {
            await db.runAsync(
              `INSERT OR REPLACE INTO area_rank_cache (
                body_area_id, score_1000, tier, sub_tier, top_exercises_json, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?)`,
              ar.areaId,
              Math.round(ar.rank.score1000),
              ar.rank.tier,
              ar.rank.subTier,
              JSON.stringify(ar.topContributors),
              now
            );
          }
          digests.arRank = arRankDigest;
        }

        // 13. MuscleMap Per-Side Cache
        if (state.muscleSideCache && digests.ms !== msDigest) {
          await db.runAsync(`DELETE FROM muscle_side_cache`);
          for (const ms of state.muscleSideCache) {
            await db.runAsync(
              `INSERT OR REPLACE INTO muscle_side_cache (
                muscle_slug, side, body_area_id, recovery_pct, fatigue_intensity,
                volume_7d_g, volume_28d_g, score_1000, last_hit_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              ms.muscleSlug,
              ms.side,
              ms.bodyAreaId,
              Math.min(100, Math.max(0, Math.round(ms.recoveryPct))),
              Math.min(1, Math.max(0, ms.fatigueIntensity)),
              Math.round(ms.volume7dG),
              Math.round(ms.volume28dG),
              Math.round(ms.score1000),
              ms.lastHitAt,
              ms.updatedAt || now
            );
          }
          digests.ms = msDigest;
        }

        // 14. Rank History
        if (state.rankHistory && digests.rh !== rhDigest) {
          for (const rh of state.rankHistory) {
            await db.runAsync(
              `INSERT OR IGNORE INTO rank_history (
                id, entity_type, entity_id, entity_name, prev_score_1000, new_score_1000,
                prev_tier, new_tier, sub_tier, trigger_session_id, recorded_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              rh.id,
              rh.entityType,
              rh.entityId,
              rh.entityName,
              rh.prevScore1000,
              Math.round(rh.newScore1000),
              rh.prevTier,
              rh.newTier,
              rh.subTier,
              rh.triggerSessionId,
              rh.recordedAt
            );
          }
          digests.rh = rhDigest;
        }

        // 15. Body Display Prefs
        if (state.bodyDisplayPrefs && digests.dp !== dpDigest) {
          const dp = state.bodyDisplayPrefs;
          await db.runAsync(
            `INSERT OR REPLACE INTO body_display_prefs (
              id, anatomy_gender, default_layer, show_sub_groups, heatmap_scale_id,
              rank_palette_mode, share_show_tendons, share_show_sub_groups, updated_at
            ) VALUES ('local_user', ?, ?, ?, ?, ?, ?, ?, ?)`,
            dp.anatomyGender,
            dp.defaultLayer,
            dp.showSubGroups ? 1 : 0,
            dp.heatmapScaleId,
            dp.rankPaletteMode,
            dp.shareShowTendons ? 1 : 0,
            dp.shareShowSubGroups ? 1 : 0,
            dp.updatedAt || now
          );
          digests.dp = dpDigest;
        }
      });
    },
    async getRankHistory(entityType, entityId) {
      if (entityType && entityId) {
        const rows = await db.getAllAsync<{
          id: string;
          entity_type: 'exercise' | 'body_area' | 'tendon';
          entity_id: string;
          entity_name: string;
          prev_score_1000: number | null;
          new_score_1000: number;
          prev_tier: string | null;
          new_tier: string;
          sub_tier: 1 | 2 | 3;
          trigger_session_id: string | null;
          recorded_at: string;
        }>(
          `SELECT * FROM rank_history WHERE entity_type = ? AND entity_id = ? ORDER BY recorded_at DESC LIMIT 50`,
          entityType,
          entityId
        );
        return rows.map((r) => ({
          id: r.id,
          entityType: r.entity_type,
          entityId: r.entity_id,
          entityName: r.entity_name,
          prevScore1000: r.prev_score_1000,
          newScore1000: r.new_score_1000,
          prevTier: r.prev_tier,
          newTier: r.new_tier,
          subTier: r.sub_tier,
          triggerSessionId: r.trigger_session_id,
          recordedAt: r.recorded_at,
        }));
      }
      const rows = await db.getAllAsync<{
        id: string;
        entity_type: 'exercise' | 'body_area' | 'tendon';
        entity_id: string;
        entity_name: string;
        prev_score_1000: number | null;
        new_score_1000: number;
        prev_tier: string | null;
        new_tier: string;
        sub_tier: 1 | 2 | 3;
        trigger_session_id: string | null;
        recorded_at: string;
      }>(`SELECT * FROM rank_history ORDER BY recorded_at DESC LIMIT 100`);
      return rows.map((r) => ({
        id: r.id,
        entityType: r.entity_type,
        entityId: r.entity_id,
        entityName: r.entity_name,
        prevScore1000: r.prev_score_1000,
        newScore1000: r.new_score_1000,
        prevTier: r.prev_tier,
        newTier: r.new_tier,
        subTier: r.sub_tier,
        triggerSessionId: r.trigger_session_id,
        recordedAt: r.recorded_at,
      }));
    },
    async getMuscleSideCache() {
      const rows = await db.getAllAsync<{
        muscle_slug: string;
        side: 'left' | 'right' | 'both';
        body_area_id: BodyAreaId | null;
        recovery_pct: number;
        fatigue_intensity: number;
        volume_7d_g: number;
        volume_28d_g: number;
        score_1000: number;
        last_hit_at: string | null;
        updated_at: string;
      }>(`SELECT * FROM muscle_side_cache`);
      return rows.map((r) => ({
        muscleSlug: r.muscle_slug,
        side: r.side,
        bodyAreaId: r.body_area_id,
        recoveryPct: r.recovery_pct,
        fatigueIntensity: r.fatigue_intensity,
        volume7dG: r.volume_7d_g,
        volume28dG: r.volume_28d_g,
        score1000: r.score_1000,
        lastHitAt: r.last_hit_at,
        updatedAt: r.updated_at,
      }));
    },
    async clearState() {
      await db.withTransactionAsync(async () => {
        await db.runAsync(`DELETE FROM app_meta WHERE key = ?`, SQLITE_SNAPSHOT_KEY);
        await db.runAsync(`DELETE FROM logged_sets`);
        await db.runAsync(`DELETE FROM session_exercises`);
        await db.runAsync(`DELETE FROM sessions`);
        await db.runAsync(`DELETE FROM morning_checks`);
        await db.runAsync(`DELETE FROM progression_proposals`);
        await db.runAsync(`DELETE FROM bodyweight_logs`);
        await db.runAsync(`DELETE FROM body_measurements`);
        await db.runAsync(`DELETE FROM exercise_rank_cache`);
        await db.runAsync(`DELETE FROM area_rank_cache`);
        await db.runAsync(`DELETE FROM muscle_side_cache`);
        await db.runAsync(`DELETE FROM rank_history`);
        await db.runAsync(`DELETE FROM body_display_prefs`);
        await db.runAsync(`DELETE FROM active_plan_state`);
      });
      for (const k of Object.keys(digests)) delete digests[k];
      await AsyncStorage.removeItem(LEGACY_ASYNC_KEY).catch(() => {});
    },
  };
}

function createWebRepository(): SinewRepository {
  return {
    backend: 'async_storage',
    loadStateJson: () => AsyncStorage.getItem(LEGACY_ASYNC_KEY),
    saveStateJson: (serialized: string) => AsyncStorage.setItem(LEGACY_ASYNC_KEY, serialized),
    clearState: () => AsyncStorage.removeItem(LEGACY_ASYNC_KEY),
  };
}

let cachedRepo: Promise<SinewRepository> | null = null;

export function getRepository(): Promise<SinewRepository> {
  if (!cachedRepo) {
    cachedRepo =
      Platform.OS === 'web'
        ? Promise.resolve(createWebRepository())
        : createSqliteRepository().catch(() => createWebRepository());
  }
  return cachedRepo;
}
