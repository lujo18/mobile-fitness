// Canonical metadata & pure helpers for all 7 Sinew SetTypes.
// Keeps UI labels, colors, numbering, and calculation eligibility in one source of truth.

import type { LoggedSet, SetType } from '@/types/domain';

export interface SetTypeMeta {
  id: SetType;
  short: string;
  label: string;
  desc: string;
  color: string;
  bg: string;
  countsAsWorking: boolean;
  countsForE1rm: boolean;
  countsForVolumePr: boolean;
  tendonScale: number;
}

export const SET_TYPES: readonly SetTypeMeta[] = [
  {
    id: 'working',
    short: 'N',
    label: 'Normal',
    desc: 'Standard working set · feeds e1RM, PRs & volume',
    color: '#F2F2F4',
    bg: '#262629',
    countsAsWorking: true,
    countsForE1rm: true,
    countsForVolumePr: true,
    tendonScale: 1.0,
  },
  {
    id: 'warmup',
    short: 'W',
    label: 'Warm-Up',
    desc: 'Light feeder set · excluded from e1RM, PRs & working volume',
    color: '#FACC15',
    bg: 'rgba(250,204,21,0.14)',
    countsAsWorking: false,
    countsForE1rm: false,
    countsForVolumePr: false,
    tendonScale: 0.15,
  },
  {
    id: 'dropset',
    short: 'D',
    label: 'Drop Set',
    desc: 'Immediate load drop · counts in volume & fatigue, excluded from e1RM',
    color: '#FF7B57',
    bg: 'rgba(255,123,87,0.16)',
    countsAsWorking: true,
    countsForE1rm: false,
    countsForVolumePr: false,
    tendonScale: 0.65,
  },
  {
    id: 'myorep',
    short: 'M',
    label: 'Myo-Rep',
    desc: 'Clustered rest-pause mini-sets · hypertrophy volume, excluded from e1RM',
    color: '#C084FC',
    bg: 'rgba(192,132,252,0.16)',
    countsAsWorking: true,
    countsForE1rm: false,
    countsForVolumePr: false,
    tendonScale: 0.82,
  },
  {
    id: 'failure',
    short: 'F',
    label: 'Failure',
    desc: 'Taken to muscular failure · forces RIR = 0 in e1RM & 1.15× tendon load',
    color: '#F87171',
    bg: 'rgba(248,113,113,0.16)',
    countsAsWorking: true,
    countsForE1rm: true,
    countsForVolumePr: true,
    tendonScale: 1.15,
  },
  {
    id: 'amrap',
    short: 'A',
    label: 'AMRAP',
    desc: 'As many reps as possible · feeds e1RM & 5/3/1 / GZCLP progression',
    color: '#E3FF1F',
    bg: 'rgba(227,255,31,0.16)',
    countsAsWorking: true,
    countsForE1rm: true,
    countsForVolumePr: true,
    tendonScale: 1.15,
  },
  {
    id: 'isometric_hold',
    short: 'I',
    label: 'Iso Hold',
    desc: 'Timed tendon-remodeling hold · 1.3× isometric tendon multiplier',
    color: '#5EEAD4',
    bg: 'rgba(94,234,212,0.14)',
    countsAsWorking: true,
    countsForE1rm: false,
    countsForVolumePr: false,
    tendonScale: 1.3,
  },
] as const;

export const SET_TYPE_MAP: Record<SetType, SetTypeMeta> = Object.fromEntries(
  SET_TYPES.map((m) => [m.id, m])
) as Record<SetType, SetTypeMeta>;

const SET_TYPE_CYCLE: readonly SetType[] = [
  'working',
  'warmup',
  'dropset',
  'myorep',
  'failure',
  'amrap',
  'isometric_hold',
];

export function nextSetType(current: SetType): SetType {
  const idx = SET_TYPE_CYCLE.indexOf(current);
  return SET_TYPE_CYCLE[(idx + 1) % SET_TYPE_CYCLE.length];
}

/**
 * Returns the clean display badge for a set row:
 * - Warm-ups show `W` and do NOT consume working-set numbers (`W, 1, 2, 3`).
 * - Normal sets show their sequential working index (`1, 2, 3`).
 * - Special sets show their distinctive letter (`D`, `M`, `F`, `A`, `I`).
 */
export function getSetDisplayBadge(
  sets: readonly Pick<LoggedSet, 'setType'>[],
  index: number
): { label: string; color: string; bg: string } {
  const current = sets[index];
  if (!current) return { label: String(index + 1), color: '#F2F2F4', bg: '#262629' };
  const meta = SET_TYPE_MAP[current.setType];
  if (current.setType === 'working') {
    let workingNum = 0;
    for (let i = 0; i <= index; i++) {
      if (sets[i]?.setType !== 'warmup') workingNum += 1;
    }
    return { label: String(workingNum), color: meta.color, bg: meta.bg };
  }
  return { label: meta.short, color: meta.color, bg: meta.bg };
}

/** Summarizes completed (or all) sets by type for compact chips on Review/History cards. */
export function summarizeSetTypes(sets: readonly Pick<LoggedSet, 'setType' | 'isCompleted'>[]): string[] {
  const counts = new Map<SetType, number>();
  for (const s of sets) {
    if (!s.isCompleted) continue;
    counts.set(s.setType, (counts.get(s.setType) ?? 0) + 1);
  }
  const order: Array<[SetType, string]> = [
    ['warmup', 'WU'],
    ['working', 'Work'],
    ['amrap', 'AMRAP'],
    ['failure', 'Fail'],
    ['dropset', 'Drop'],
    ['myorep', 'Myo'],
    ['isometric_hold', 'Iso'],
  ];
  const out: string[] = [];
  for (const [id, tag] of order) {
    const n = counts.get(id) ?? 0;
    if (n > 0) out.push(`${n} ${tag}`);
  }
  return out;
}
