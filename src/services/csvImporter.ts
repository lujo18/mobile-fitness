// Pure RFC-4180 CSV parser & Strong/Hevy workout history importer (ZERO React / OS imports).

import { toGrams } from '@/engines/calc';
import type { Exercise, SetType, WeightUnit } from '@/types/domain';

export type ImportSource = 'hevy_csv' | 'strong_csv' | 'generic_csv';

export interface ParsedImportSet {
  workoutDate: string; // YYYY-MM-DD
  startedAt: string;   // ISO
  workoutName: string;
  exerciseNameRaw: string;
  setIndex: number;
  setType: SetType;
  weightG: number | null;
  reps: number | null;
  durationSec: number | null;
  rpe: number | null;
}

export interface ParsedImportResult {
  source: ImportSource;
  detectedUnit: WeightUnit;
  workouts: Array<{
    key: string;
    workoutDate: string;
    startedAt: string;
    workoutName: string;
    sets: ParsedImportSet[];
  }>;
  uniqueExerciseNames: string[];
  autoMatched: Record<string, string>; // rawName -> exerciseId
  unmatchedNames: string[];
}

/**
 * RFC-4180 compliant CSV tokenizer handling UTF-8 BOM, quoted fields, escaped quotes (""), and CRLF.
 */
export function parseCsvRows(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function mapSetType(raw: string | undefined): SetType {
  const v = (raw ?? '').toLowerCase();
  if (v.includes('warm')) return 'warmup';
  if (v.includes('drop')) return 'dropset';
  if (v.includes('fail')) return 'failure';
  if (v.includes('amrap')) return 'amrap';
  if (v.includes('iso')) return 'isometric_hold';
  return 'working';
}

function toIsoDate(raw: string): { workoutDate: string; startedAt: string } {
  const parsed = Date.parse(raw);
  if (Number.isFinite(parsed)) {
    const d = new Date(parsed);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return { workoutDate: `${y}-${m}-${day}`, startedAt: d.toISOString() };
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return { workoutDate: `${y}-${m}-${day}`, startedAt: now.toISOString() };
}

export function parseWorkoutCsv(
  rawText: string,
  exercises: Exercise[],
  fallbackUnit: WeightUnit = 'lb'
): ParsedImportResult {
  const rows = parseCsvRows(rawText);
  if (rows.length < 2) {
    return {
      source: 'generic_csv',
      detectedUnit: fallbackUnit,
      workouts: [],
      uniqueExerciseNames: [],
      autoMatched: {},
      unmatchedNames: [],
    };
  }

  const headers = rows[0].map((h) => h.toLowerCase().trim());
  const idx = (...candidates: string[]) => headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const isHevy = headers.includes('exercise_title') || headers.includes('start_time');
  const isStrong = headers.includes('workout name') && headers.includes('exercise name');
  const source: ImportSource = isHevy ? 'hevy_csv' : isStrong ? 'strong_csv' : 'generic_csv';

  const hasKg = headers.some((h) => h.includes('weight_kg') || h.includes('(kg)'));
  const hasLb = headers.some((h) => h.includes('weight_lb') || h.includes('(lb)'));
  const detectedUnit: WeightUnit = hasKg && !hasLb ? 'kg' : hasLb ? 'lb' : fallbackUnit;

  const colDate = idx('start_time', 'date');
  const colWorkout = idx('title', 'workout name', 'session');
  const colExercise = idx('exercise_title', 'exercise name', 'exercise');
  const colSetIdx = idx('set_index', 'set order', 'set_order');
  const colSetType = idx('set_type', 'set type');
  const colWeight = idx('weight_kg', 'weight_lbs', 'weight');
  const colReps = idx('reps');
  const colDuration = idx('duration_seconds', 'duration_sec', 'seconds');
  const colRpe = idx('rpe');

  const workoutMap = new Map<
    string,
    { key: string; workoutDate: string; startedAt: string; workoutName: string; sets: ParsedImportSet[] }
  >();
  const uniqueNamesSet = new Set<string>();

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const exName = colExercise >= 0 ? r[colExercise] : '';
    if (!exName) continue;

    const { workoutDate, startedAt } = toIsoDate(colDate >= 0 ? r[colDate] : '');
    const workoutName = (colWorkout >= 0 && r[colWorkout]) ? r[colWorkout] : 'Imported Workout';
    const key = `${workoutDate}::${workoutName}`;

    const wRaw = colWeight >= 0 && r[colWeight] ? Number(r[colWeight]) : NaN;
    const repsRaw = colReps >= 0 && r[colReps] ? Number(r[colReps]) : NaN;
    const durRaw = colDuration >= 0 && r[colDuration] ? Number(r[colDuration]) : NaN;
    const rpeRaw = colRpe >= 0 && r[colRpe] ? Number(r[colRpe]) : NaN;
    const setIdxRaw = colSetIdx >= 0 && r[colSetIdx] ? Number(r[colSetIdx]) : NaN;

    const parsedSet: ParsedImportSet = {
      workoutDate,
      startedAt,
      workoutName,
      exerciseNameRaw: exName,
      setIndex: Number.isFinite(setIdxRaw) ? Math.max(0, Math.round(setIdxRaw)) : i - 1,
      setType: mapSetType(colSetType >= 0 ? r[colSetType] : undefined),
      weightG: Number.isFinite(wRaw) && wRaw > 0 ? toGrams(wRaw, detectedUnit) : null,
      reps: Number.isFinite(repsRaw) && repsRaw > 0 ? Math.round(repsRaw) : null,
      durationSec: Number.isFinite(durRaw) && durRaw > 0 ? Math.round(durRaw) : null,
      rpe: Number.isFinite(rpeRaw) && rpeRaw >= 5 && rpeRaw <= 10 ? rpeRaw : null,
    };

    uniqueNamesSet.add(exName);
    const bucket = workoutMap.get(key) ?? { key, workoutDate, startedAt, workoutName, sets: [] };
    bucket.sets.push(parsedSet);
    workoutMap.set(key, bucket);
  }

  // Fuzzy alias matching against catalog
  const normIndex = new Map<string, string>();
  for (const ex of exercises) {
    normIndex.set(normalizeName(ex.name), ex.id);
    for (const a of ex.aliases) {
      normIndex.set(normalizeName(a), ex.id);
    }
  }

  const uniqueExerciseNames = Array.from(uniqueNamesSet).sort();
  const autoMatched: Record<string, string> = {};
  const unmatchedNames: string[] = [];

  for (const rawName of uniqueExerciseNames) {
    const n = normalizeName(rawName);
    const exact = normIndex.get(n);
    if (exact) {
      autoMatched[rawName] = exact;
      continue;
    }
    // Partial contains fallback for e.g. "Bench Press (Barbell)" -> "Barbell Bench Press"
    const tokens = n.split(' ').filter((t) => t.length > 2);
    let bestId: string | null = null;
    let bestScore = 0;
    for (const [k, id] of normIndex.entries()) {
      const kTokens = new Set(k.split(' '));
      const overlap = tokens.filter((t) => kTokens.has(t)).length;
      const score = tokens.length > 0 ? overlap / Math.max(tokens.length, kTokens.size) : 0;
      if (score > bestScore && score >= 0.6) {
        bestScore = score;
        bestId = id;
      }
    }
    if (bestId) autoMatched[rawName] = bestId;
    else unmatchedNames.push(rawName);
  }

  return {
    source,
    detectedUnit,
    workouts: Array.from(workoutMap.values()).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    uniqueExerciseNames,
    autoMatched,
    unmatchedNames,
  };
}
