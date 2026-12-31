// Pure session-vs-routine diff engine using frozen routine_snapshot_json.

import type { LoggedSet, RoutineSnapshotExercise } from '@/types/domain';

export type ExerciseDiffKind =
  | 'unchanged'
  | 'modified'
  | 'added_exercise'
  | 'swapped_exercise'
  | 'removed_exercise';

export interface SessionExerciseInput {
  exerciseId: string;
  exerciseName: string;
  routineExerciseId: string | null;
  origin: 'template' | 'added' | 'swapped';
  replacesExerciseId: string | null;
  swapScope: 'today_only' | 'update_routine' | null;
  sets: LoggedSet[];
}

export interface ExerciseDiffItem {
  exerciseId: string;
  exerciseName: string;
  kind: ExerciseDiffKind;
  setCountDelta: number; // e.g. +1 set or -1 set
  replacedExerciseName?: string;
  notes: string[];
}

export function diffSessionVsSnapshot(
  snapshot: RoutineSnapshotExercise[] | null,
  sessionExercises: SessionExerciseInput[]
): ExerciseDiffItem[] {
  if (!snapshot || snapshot.length === 0) return [];

  const diffs: ExerciseDiffItem[] = [];
  const snapByRoutineExId = new Map<string, RoutineSnapshotExercise>();
  for (const s of snapshot) {
    snapByRoutineExId.set(s.routineExerciseId, s);
  }

  const seenRoutineExIds = new Set<string>();

  for (const se of sessionExercises) {
    const completedWorking = se.sets.filter(
      (s) => s.isCompleted && s.setType !== 'warmup'
    );

    if (se.origin === 'added') {
      diffs.push({
        exerciseId: se.exerciseId,
        exerciseName: se.exerciseName,
        kind: 'added_exercise',
        setCountDelta: completedWorking.length,
        notes: [`Added (${completedWorking.length} working set${completedWorking.length === 1 ? '' : 's'})`],
      });
      continue;
    }

    const template = se.routineExerciseId ? snapByRoutineExId.get(se.routineExerciseId) : undefined;
    if (se.routineExerciseId) seenRoutineExIds.add(se.routineExerciseId);

    if (se.origin === 'swapped') {
      diffs.push({
        exerciseId: se.exerciseId,
        exerciseName: se.exerciseName,
        kind: 'swapped_exercise',
        setCountDelta: completedWorking.length - (template?.targetSets ?? 0),
        replacedExerciseName: template?.exerciseName,
        notes: [
          `Swapped from ${template?.exerciseName ?? 'template'}${se.swapScope === 'update_routine' ? ' (routine updated)' : ' (today only)'}`,
        ],
      });
      continue;
    }

    if (!template) continue;

    const delta = completedWorking.length - template.targetSets;
    const notes: string[] = [];
    if (delta > 0) notes.push(`+${delta} set${delta === 1 ? '' : 's'} vs routine`);
    if (delta < 0) notes.push(`${delta} set${delta === -1 ? '' : 's'} vs routine`);

    diffs.push({
      exerciseId: se.exerciseId,
      exerciseName: se.exerciseName,
      kind: delta === 0 ? 'unchanged' : 'modified',
      setCountDelta: delta,
      notes,
    });
  }

  // Flag template exercises that were skipped entirely
  for (const tpl of snapshot) {
    if (!seenRoutineExIds.has(tpl.routineExerciseId)) {
      diffs.push({
        exerciseId: tpl.exerciseId,
        exerciseName: tpl.exerciseName,
        kind: 'removed_exercise',
        setCountDelta: -tpl.targetSets,
        notes: ['Skipped from routine today'],
      });
    }
  }

  return diffs;
}
