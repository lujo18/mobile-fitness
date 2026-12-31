// Pure scheduling engine supporting Rolling Queue (default) and Calendar-Bound plans.

import type { MissedDayPolicy, ScheduleMode } from '@/types/domain';

export interface ScheduleSlotRef {
  weekNumber: number;
  dayIndex: number; // 0..6
  routineId: string | null; // null = rest day
  label: string;
}

export interface NextWorkoutResult {
  mode: ScheduleMode;
  nextSlot: ScheduleSlotRef | null;
  isMissedDayAlert: boolean;
  missedPolicyApplied: MissedDayPolicy | null;
  reason: string;
}

/**
 * Computes the next workout slot deterministically.
 * - Rolling queue: advances sequentially through non-rest slots regardless of calendar weekday.
 * - Calendar-bound: matches today's weekday against pinnedWeekdays and applies missedDayPolicy.
 */
export function selectNextPlanWorkout(params: {
  mode: ScheduleMode;
  missedPolicy: MissedDayPolicy;
  slots: ScheduleSlotRef[]; // ordered by weekNumber, dayIndex
  currentWeekNumber: number;
  currentSlotCursor: number;
  todayWeekday: number; // 0=Sun..6=Sat
  pinnedWeekdays: number[] | null;
  lastCompletedDate: string | null; // YYYY-MM-DD
  todayDate: string; // YYYY-MM-DD
}): NextWorkoutResult {
  const {
    mode,
    missedPolicy,
    slots,
    currentWeekNumber,
    currentSlotCursor,
    todayWeekday,
    pinnedWeekdays,
    lastCompletedDate,
    todayDate,
  } = params;

  const trainingSlots = slots.filter(
    (s) => s.weekNumber === currentWeekNumber && s.routineId !== null
  );
  if (trainingSlots.length === 0) {
    return {
      mode,
      nextSlot: null,
      isMissedDayAlert: false,
      missedPolicyApplied: null,
      reason: 'Rest week or no workouts scheduled.',
    };
  }

  if (mode === 'rolling' || !pinnedWeekdays || pinnedWeekdays.length === 0) {
    const idx = ((currentSlotCursor % trainingSlots.length) + trainingSlots.length) % trainingSlots.length;
    return {
      mode: 'rolling',
      nextSlot: trainingSlots[idx],
      isMissedDayAlert: false,
      missedPolicyApplied: null,
      reason: `Up next in your rolling queue (${idx + 1}/${trainingSlots.length} this week).`,
    };
  }

  // Calendar-bound mode
  const isTodayPinned = pinnedWeekdays.includes(todayWeekday);
  const completedToday = lastCompletedDate === todayDate;

  if (completedToday) {
    const nextIdx = (currentSlotCursor + 1) % trainingSlots.length;
    return {
      mode: 'calendar',
      nextSlot: trainingSlots[nextIdx],
      isMissedDayAlert: false,
      missedPolicyApplied: null,
      reason: 'Today’s session is done. Previewing your next pinned workout.',
    };
  }

  if (isTodayPinned) {
    const pinnedPos = pinnedWeekdays.indexOf(todayWeekday);
    const chosen =
      missedPolicy === 'skip'
        ? trainingSlots[pinnedPos % trainingSlots.length]
        : trainingSlots[currentSlotCursor % trainingSlots.length];
    return {
      mode: 'calendar',
      nextSlot: chosen,
      isMissedDayAlert: false,
      missedPolicyApplied: missedPolicy,
      reason: `Scheduled for today (${chosen.label}).`,
    };
  }

  // Today is NOT a pinned weekday
  if (missedPolicy === 'roll_window' || missedPolicy === 'shift_next') {
    const next = trainingSlots[currentSlotCursor % trainingSlots.length];
    return {
      mode: 'calendar',
      nextSlot: next,
      isMissedDayAlert: true,
      missedPolicyApplied: missedPolicy,
      reason:
        missedPolicy === 'shift_next'
          ? 'Open day — run your next queued session anytime to stay on track.'
          : 'Catch-up window open from your previous missed day.',
    };
  }

  // 'skip' policy on non-training day -> rest day
  return {
    mode: 'calendar',
    nextSlot: null,
    isMissedDayAlert: false,
    missedPolicyApplied: 'skip',
    reason: 'Scheduled rest day.',
  };
}

/**
 * Anchors workout_date to started_at local YYYY-MM-DD (handles midnight rollover cleanly).
 */
export function getLocalWorkoutDate(startedAtMs: number): string {
  const d = new Date(startedAtMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
