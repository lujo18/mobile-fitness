import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { fromGrams } from '@/engines/calc';
import type { WeightUnit } from '@/types/domain';

export interface ExportableSessionRow {
  sessionId: string;
  workoutDate: string;
  sessionName: string;
  exerciseName: string;
  setIndex: number;
  setType: string;
  side: string;
  weightG: number | null;
  reps: number | null;
  durationSec: number | null;
  rpe: number | null;
  painScore: number | null;
  volumeG: number;
}

function csvEscape(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? '' : String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildWorkoutsCsv(rows: ExportableSessionRow[], unit: WeightUnit): string {
  const header = [
    'date',
    'session',
    'exercise',
    'set_order',
    'set_type',
    'side',
    `weight_${unit}`,
    'reps',
    'duration_sec',
    'rpe',
    'pain_0_10',
    `volume_${unit}`,
  ].join(',');

  const lines = rows.map((r) =>
    [
      csvEscape(r.workoutDate),
      csvEscape(r.sessionName),
      csvEscape(r.exerciseName),
      r.setIndex + 1,
      csvEscape(r.setType),
      csvEscape(r.side),
      r.weightG !== null ? fromGrams(r.weightG, unit, 1) : '',
      r.reps ?? '',
      r.durationSec ?? '',
      r.rpe ?? '',
      r.painScore ?? '',
      fromGrams(r.volumeG, unit, 1),
    ].join(',')
  );

  return [header, ...lines].join('\n');
}

export async function exportTextFile(filename: string, contents: string, mimeType: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    const blob = new Blob([contents], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    return true;
  }

  const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!baseDir) return false;
  const path = `${baseDir}${filename}`;
  await FileSystem.writeAsStringAsync(path, contents, { encoding: FileSystem.EncodingType.UTF8 });
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(path, { mimeType, dialogTitle: filename });
  }
  return true;
}
