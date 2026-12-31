// Unified SinewRepository interface + dual-platform adapter:
// - Native (iOS/Android): expo-sqlite WAL + FK + one-time AsyncStorage migration + normalized table sync
// - Web: AsyncStorage (avoids COOP/COEP SharedArrayBuffer requirements on web previews)

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import type { LoggedSet, TendonId, TendonState, UserProfile } from '@/types/domain';

export const LEGACY_ASYNC_KEY = 'sinew_v3_persisted_state_v1';
const SQLITE_SNAPSHOT_KEY = 'sinew_state_blob_v3';

export interface SyncablePersistedSnapshot {
  profile: UserProfile;
  tendonStates: Record<TendonId, TendonState>;
  bodyweightLogs: Array<{ id: string; weightG: number; recordedAt: string }>;
  bodyMeasurements: Array<{ id: string; metric: string; value: number; recordedAt: string }>;
  morningChecks: Array<{
    id: string;
    tendonId: TendonId;
    side: 'both' | 'left' | 'right';
    painScore: number;
    zoneResult: 'green' | 'amber' | 'red';
    recordedAt: string;
  }>;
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
}

export interface SinewRepository {
  backend: 'sqlite' | 'async_storage';
  loadStateJson(): Promise<string | null>;
  saveStateJson(serialized: string): Promise<void>;
  syncNormalizedState?(state: SyncablePersistedSnapshot): Promise<void>;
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
      const store = (createSqliteRepository as unknown as {
        _digests?: { bw?: string; bm?: string; mc?: string; ses?: string };
      });
      if (!store._digests) store._digests = {};
      const last = store._digests;

      await db.withTransactionAsync(async () => {
        const p = state.profile;
        const safeAge = Math.min(110, Math.max(13, Math.round(p.ageYears)));
        await db.runAsync(
          `INSERT OR REPLACE INTO user_profile (
            id, age_years, sex, rank_curve_sex, preferred_unit, theme_mode, training_age,
            tendon_mode, week_start_day, keep_screen_awake, auto_start_rest, timer_feedback,
            default_rest_compound_sec, default_rest_isolation_sec, disclaimer_accepted_at, updated_at
          ) VALUES ('local_user', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          now
        );

        if (last.bw !== bwDigest) {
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
          last.bw = bwDigest;
        }

        if (last.bm !== bmDigest) {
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
          last.bm = bmDigest;
        }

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

        if (last.mc !== mcDigest) {
          await db.runAsync(`DELETE FROM morning_checks`);
          for (const mc of state.morningChecks) {
            await db.runAsync(
              `INSERT OR REPLACE INTO morning_checks (id, tendon_id, side, trigger_session_id, pain_score, stiffness_minutes, zone_result, recorded_at) VALUES (?, ?, ?, NULL, ?, NULL, ?, ?)`,
              mc.id,
              mc.tendonId,
              mc.side,
              Math.min(10, Math.max(0, Math.round(mc.painScore))),
              mc.zoneResult,
              mc.recordedAt
            );
          }
          last.mc = mcDigest;
        }

        const sessionsChanged = last.ses !== sesDigest;
        if (sessionsChanged) {
          await db.runAsync(`DELETE FROM logged_sets`);
          await db.runAsync(`DELETE FROM session_exercises`);
          await db.runAsync(`DELETE FROM sessions`);
          last.ses = sesDigest;
        }
        for (const ses of sessionsChanged ? state.sessions : []) {
          await db.runAsync(
            `INSERT OR REPLACE INTO sessions (
              id, routine_id, plan_id, plan_week_number, name, workout_date, started_at, completed_at,
              status, is_paused, paused_at, paused_duration_sec, is_imported, import_source,
              routine_snapshot_json, bodyweight_at_session_g, total_volume_g, total_working_sets, total_tut_sec, notes
            ) VALUES (?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ses.id,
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
              ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
              se.id,
              ses.id,
              se.exerciseId,
              se.routineExerciseId,
              pos,
              se.origin,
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
                ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                st.id,
                se.id,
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
      });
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
      });
      (createSqliteRepository as unknown as { _digests?: Record<string, string> })._digests = {};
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
