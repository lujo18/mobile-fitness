import type { SQLiteDatabase } from 'expo-sqlite';

import exercisesSeed from '@/db/seeds/exercises_v1.json';
import plansSeed from '@/db/seeds/plans_v1.json';
import progressionRulesSeed from '@/db/seeds/progression_rules_v1.json';
import routinesSeed from '@/db/seeds/routines_v1.json';
import standardsSeed from '@/db/seeds/standards_v1.json';
import tendonsSeed from '@/db/seeds/tendons_v1.json';

export const BUNDLED_CATALOG_VERSION = 1;

interface SeedExercise {
  id: string;
  name: string;
  aliases: string[];
  isSystem: boolean;
  catalogVersion: number;
  equipment: string;
  movementPattern: string;
  loadMode: string;
  volumeMultiplier: number;
  isUnilateral: boolean;
  bwCoefficient: number;
  defaultIncrementG: number;
  defaultBarWeightG: number | null;
  defaultRestSec: number;
  isCompound: boolean;
  rankEligible: boolean;
  referenceCurveExerciseId: string | null;
  mappingConfidence: string;
  stressType: string;
  tendonMultiplier: number;
  instructions: string;
  muscleWeights: Array<{ bodyAreaId: string; weight: number; isPrimary: boolean }>;
  tendonWeights: Array<{ tendonId: string; weight: number; sideSensitivity: string; note?: string }>;
}

/**
 * Idempotently seeds/upgrades system catalog rows (is_system = 1) inside a transaction.
 * Guarantees user-created exercises (is_system = 0) and exercise_user_prefs are NEVER modified.
 */
export async function seedCatalogIfNeeded(db: SQLiteDatabase): Promise<boolean> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM app_meta WHERE key = 'catalog_version'`
  );
  const installedVersion = row ? Number(row.value) : 0;

  if (installedVersion >= BUNDLED_CATALOG_VERSION) return false;

  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    // 1. Default Equipment Profile
    await db.runAsync(
      `INSERT OR IGNORE INTO equipment_profiles
        (id, name, is_default, bar_weight_g, plates_json, db_increments_json, cable_increment_g, updated_at)
       VALUES (?, ?, 1, 20412, ?, ?, 2268, ?)`,
      'eq_default_commercial',
      'Commercial Gym',
      JSON.stringify({ lb: [45, 25, 10, 5, 2.5], kg: [20, 15, 10, 5, 2.5, 1.25] }),
      JSON.stringify({ unit: 'lb', steps: [{ upTo: 50, step: 5 }, { upTo: 150, step: 10 }] }),
      now
    );

    // 2. System Exercises (upsert without touching is_system = 0 or exercise_user_prefs)
    for (const ex of exercisesSeed as SeedExercise[]) {
      await db.runAsync(
        `INSERT INTO exercises (
          id, name, aliases_json, is_system, catalog_version, equipment, movement_pattern,
          load_mode, volume_multiplier, is_unilateral, bw_coefficient, default_increment_g,
          default_bar_weight_g, default_rest_sec, is_compound, rank_eligible,
          reference_curve_exercise_id, mapping_confidence, stress_type, tendon_multiplier,
          instructions, created_at, updated_at
        ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          aliases_json = excluded.aliases_json,
          catalog_version = excluded.catalog_version,
          equipment = excluded.equipment,
          movement_pattern = excluded.movement_pattern,
          load_mode = excluded.load_mode,
          volume_multiplier = excluded.volume_multiplier,
          is_unilateral = excluded.is_unilateral,
          bw_coefficient = excluded.bw_coefficient,
          default_increment_g = excluded.default_increment_g,
          default_bar_weight_g = excluded.default_bar_weight_g,
          default_rest_sec = excluded.default_rest_sec,
          is_compound = excluded.is_compound,
          rank_eligible = excluded.rank_eligible,
          mapping_confidence = excluded.mapping_confidence,
          stress_type = excluded.stress_type,
          tendon_multiplier = excluded.tendon_multiplier,
          instructions = excluded.instructions,
          updated_at = excluded.updated_at
        WHERE exercises.is_system = 1`,
        ex.id,
        ex.name,
        JSON.stringify(ex.aliases),
        BUNDLED_CATALOG_VERSION,
        ex.equipment,
        ex.movementPattern,
        ex.loadMode,
        ex.volumeMultiplier,
        ex.isUnilateral ? 1 : 0,
        ex.bwCoefficient,
        ex.defaultIncrementG,
        ex.defaultBarWeightG,
        ex.defaultRestSec,
        ex.isCompound ? 1 : 0,
        ex.rankEligible ? 1 : 0,
        ex.referenceCurveExerciseId,
        ex.mappingConfidence,
        ex.stressType,
        ex.tendonMultiplier,
        ex.instructions,
        now,
        now
      );

      for (const mw of ex.muscleWeights) {
        await db.runAsync(
          `INSERT OR REPLACE INTO exercise_muscle_weights (exercise_id, body_area_id, weight, is_primary)
           VALUES (?, ?, ?, ?)`,
          ex.id,
          mw.bodyAreaId,
          mw.weight,
          mw.isPrimary ? 1 : 0
        );
      }
    }

    // 3. Tendon Anchors + starter tendon_state rows
    for (const ta of tendonsSeed) {
      await db.runAsync(
        `INSERT OR REPLACE INTO tendon_anchors
          (id, display_name, anatomical_note, benchmark_exercise_id, benchmark_source_type, default_cooldown_hours)
         VALUES (?, ?, ?, ?, ?, ?)`,
        ta.id,
        ta.displayName,
        ta.anatomicalNote,
        ta.benchmarkExerciseId,
        ta.benchmarkSourceType,
        ta.defaultCooldownHours
      );

      await db.runAsync(
        `INSERT OR IGNORE INTO tendon_state (tendon_id, score, confidence, recovery_status, updated_at)
         VALUES (?, 340, 'estimated', 'ready', ?)`,
        ta.id,
        now
      );
    }

    // 4. Exercise <-> Tendon Weights
    for (const ex of exercisesSeed as SeedExercise[]) {
      for (const tw of ex.tendonWeights) {
        await db.runAsync(
          `INSERT OR REPLACE INTO exercise_tendon_weights (exercise_id, tendon_id, weight, side_sensitivity, note)
           VALUES (?, ?, ?, ?, ?)`,
          ex.id,
          tw.tendonId,
          tw.weight,
          tw.sideSensitivity,
          tw.note ?? null
        );
      }
    }

    // 5. Parametric Strength Standards
    for (const std of standardsSeed) {
      await db.runAsync(
        `INSERT OR REPLACE INTO strength_standard_curves
          (exercise_id, sex, metric, curve_params_json, source_badge, version)
         VALUES (?, ?, ?, ?, ?, ?)`,
        std.exerciseId,
        std.sex,
        std.metric,
        JSON.stringify(std.curveParams),
        std.sourceBadge,
        std.version
      );
    }

    // 6. Standard Progression Rules
    for (const rule of progressionRulesSeed) {
      await db.runAsync(
        `INSERT OR REPLACE INTO progression_rules (id, name, is_system, engine, params_json, updated_at)
         VALUES (?, ?, 1, ?, ?, ?)`,
        rule.id,
        rule.name,
        rule.engine,
        JSON.stringify(rule.params),
        now
      );
    }

    // 7. Pre-coded Routines
    for (const rt of routinesSeed) {
      await db.runAsync(
        `INSERT OR IGNORE INTO routines (id, name, description, is_system, goal_tag, estimated_minutes, created_at, updated_at)
         VALUES (?, ?, '', 1, ?, ?, ?, ?)`,
        rt.id,
        rt.name,
        rt.goalTag,
        rt.estimatedMinutes,
        now,
        now
      );

      for (let i = 0; i < rt.exercises.length; i++) {
        const re = rt.exercises[i] as {
          exerciseId: string;
          tierLabel?: string;
          ruleId: string;
          sets: number;
          repMin?: number;
          repMax?: number;
          durationSec?: number;
          restSec: number;
          tempo?: string;
        };
        await db.runAsync(
          `INSERT OR IGNORE INTO routine_exercises (
            id, routine_id, exercise_id, position, tier_label, progression_rule_id,
            target_sets, target_rep_min, target_rep_max, target_duration_sec, tempo, rest_sec, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          `${rt.id}_re_${i}`,
          rt.id,
          re.exerciseId,
          i,
          re.tierLabel ?? null,
          re.ruleId,
          re.sets,
          re.repMin ?? null,
          re.repMax ?? null,
          re.durationSec ?? null,
          re.tempo ?? null,
          re.restSec,
          now
        );
      }
    }

    // 8. Flagship Plans
    for (const pl of plansSeed) {
      await db.runAsync(
        `INSERT OR IGNORE INTO plans (
          id, name, description, is_system, level, days_per_week, cycle_weeks,
          default_schedule_mode, default_missed_policy, created_at, updated_at
        ) VALUES (?, ?, ?, 1, ?, ?, ?, ?, 'shift_next', ?, ?)`,
        pl.id,
        pl.name,
        pl.description,
        pl.level,
        pl.daysPerWeek,
        pl.cycleWeeks,
        pl.defaultScheduleMode,
        now,
        now
      );

      for (let w = 1; w <= pl.cycleWeeks; w++) {
        const isDeload = pl.deloadWeek === w;
        const weekId = `${pl.id}_w${w}`;
        await db.runAsync(
          `INSERT OR IGNORE INTO plan_weeks (id, plan_id, week_number, label, is_deload, deload_volume_pct, deload_intensity_pct)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          weekId,
          pl.id,
          w,
          isDeload ? 'Deload Week' : `Week ${w}`,
          isDeload ? 1 : 0,
          isDeload ? 0.6 : 1.0,
          isDeload ? 0.9 : 1.0
        );

        for (let s = 0; s < pl.slots.length; s++) {
          const slot = pl.slots[s];
          await db.runAsync(
            `INSERT OR IGNORE INTO plan_day_slots (id, plan_week_id, day_index, routine_id, label, is_optional_bonus)
             VALUES (?, ?, ?, ?, ?, 0)`,
            `${weekId}_s${s}`,
            weekId,
            slot.dayIndex,
            slot.routineId,
            slot.label
          );
        }
      }
    }

    // 9. Mark catalog version installed
    await db.runAsync(
      `INSERT OR REPLACE INTO app_meta (key, value, updated_at) VALUES ('catalog_version', ?, ?)`,
      String(BUNDLED_CATALOG_VERSION),
      now
    );
  });

  return true;
}
