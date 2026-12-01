/**
 * Working-Day Calculator
 *
 * All inputs/outputs are UTC Date objects.
 * IST = UTC+5:30 (IST_OFFSET_MS).
 *
 * COUNTING CONVENTION:
 *   - Start day = day 0 (not counted toward the SLA).
 *   - Deadline = end of day N (23:59:59.999 IST converted to UTC).
 *   - e.g. effectiveStart=Monday → 2 working days → deadline=end of Wednesday
 *
 * WORKING DAYS:
 *   - Monday to Friday: working, unless holiday
 *   - 1st, 3rd, 5th Saturday: working, unless holiday
 *   - 2nd, 4th Saturday: non-working (always)
 *   - Sunday: non-working (always)
 *   - Holidays: non-working (passed as array of ISO date strings 'YYYY-MM-DD')
 *
 * VARIANT B: Working hours 09:30-18:00 IST (8.5 hours/day)
 */

export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000; // 5h 30m in ms
export const WORKING_DAY_HOURS = 8.5;
export const WORKING_START_HOUR = 9;
export const WORKING_START_MINUTE = 30;
export const WORKING_END_HOUR = 18;
export const WORKING_END_MINUTE = 0;
export const AFTER_HOURS_THRESHOLD_HOUR = 18; // 18:00 IST

/**
 * Convert UTC Date to IST Date (shifted by IST_OFFSET_MS)
 */
export function toIST(utcDate: Date): Date {
  return new Date(utcDate.getTime() + IST_OFFSET_MS);
}

/**
 * Convert IST Date back to UTC Date
 */
export function fromIST(istDate: Date): Date {
  return new Date(istDate.getTime() - IST_OFFSET_MS);
}

/**
 * Get a local date string 'YYYY-MM-DD' from a Date treated as IST
 */
export function toISTDateString(utcDate: Date): string {
  const ist = toIST(utcDate);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Get UTC Date representing start of the given IST date (00:00:00 IST)
 */
export function startOfISTDay(utcDate: Date): Date {
  const ist = toIST(utcDate);
  const startIST = new Date(Date.UTC(
    ist.getUTCFullYear(),
    ist.getUTCMonth(),
    ist.getUTCDate(),
    0, 0, 0, 0
  ));
  return fromIST(startIST);
}

/**
 * Get UTC Date representing end of the given IST date (23:59:59.999 IST)
 */
export function endOfISTDay(utcDate: Date): Date {
  const ist = toIST(utcDate);
  const endIST = new Date(Date.UTC(
    ist.getUTCFullYear(),
    ist.getUTCMonth(),
    ist.getUTCDate(),
    23, 59, 59, 999
  ));
  return fromIST(endIST);
}

/**
 * Returns the Nth Saturday of the given year/month (1-indexed).
 * month: 1-12
 * Returns null if the month doesn't have an Nth Saturday.
 */
export function nthSaturday(year: number, month: number, n: number): Date | null {
  // Find first Saturday of the month
  const firstDay = new Date(Date.UTC(year, month - 1, 1));
  const dayOfWeek = firstDay.getUTCDay(); // 0=Sun, 6=Sat
  const daysUntilSat = (6 - dayOfWeek + 7) % 7;
  const firstSatDate = 1 + daysUntilSat;
  const nthDate = firstSatDate + (n - 1) * 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (nthDate > daysInMonth) return null;
  return new Date(Date.UTC(year, month - 1, nthDate));
}

/**
 * Is the given UTC date a 2nd or 4th Saturday (IST)?
 */
export function isSecondOrFourthSaturday(utcDate: Date): boolean {
  const ist = toIST(utcDate);
  if (ist.getUTCDay() !== 6) return false; // Not Saturday
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const second = nthSaturday(year, month, 2);
  const fourth = nthSaturday(year, month, 4);
  const dateStr = toISTDateString(utcDate);
  if (second && toISTDateString(fromIST(second)) === dateStr) return true;
  if (fourth && toISTDateString(fromIST(fourth)) === dateStr) return true;
  return false;
}

/**
 * Is the given UTC date a working day?
 * @param utcDate - date to check
 * @param holidays - array of 'YYYY-MM-DD' strings (IST dates) that are holidays
 */
export function isWorkingDay(utcDate: Date, holidays: string[]): boolean {
  const ist = toIST(utcDate);
  const dayOfWeek = ist.getUTCDay(); // 0=Sun, 6=Sat

  // Sunday: never working
  if (dayOfWeek === 0) return false;

  // 2nd or 4th Saturday: not working
  if (isSecondOrFourthSaturday(utcDate)) return false;

  // Check holiday list
  const dateStr = toISTDateString(utcDate);
  if (holidays.includes(dateStr)) return false;

  return true;
}

/**
 * Get the next working day after the given UTC date.
 * @param utcDate - starting date (exclusive: starts looking from next day)
 * @param holidays - holiday list
 */
export function nextWorkingDay(utcDate: Date, holidays: string[]): Date {
  let candidate = new Date(utcDate.getTime() + 24 * 60 * 60 * 1000); // next day
  while (!isWorkingDay(candidate, holidays)) {
    candidate = new Date(candidate.getTime() + 24 * 60 * 60 * 1000);
  }
  return candidate;
}

/**
 * Add N working days to a start date.
 * COUNTING CONVENTION: start = day 0, deadline = end of IST day N.
 * @param start - UTC date (effective start of counting)
 * @param n - number of working days to add
 * @param holidays - holiday list
 * @returns UTC Date representing end of IST day N
 */
export function addWorkingDays(start: Date, n: number, holidays: string[]): Date {
  if (n === 0) return endOfISTDay(start);
  let counted = 0;
  let current = startOfISTDay(start);
  while (counted < n) {
    current = new Date(current.getTime() + 24 * 60 * 60 * 1000); // move to next day
    if (isWorkingDay(current, holidays)) {
      counted++;
    }
  }
  return endOfISTDay(current);
}

/**
 * Count working days between two UTC dates.
 * Counts days strictly AFTER start and ON OR BEFORE end.
 */
export function workingDaysBetween(start: Date, end: Date, holidays: string[]): number {
  if (end <= start) return 0;
  let count = 0;
  let current = new Date(startOfISTDay(start).getTime() + 24 * 60 * 60 * 1000);
  const endDay = startOfISTDay(end);
  while (current <= endDay) {
    if (isWorkingDay(current, holidays)) count++;
    current = new Date(current.getTime() + 24 * 60 * 60 * 1000);
  }
  return count;
}

/**
 * Compute effective start for SLA counting.
 * Rule: If submission time is AFTER 18:00 IST, effective start = next working day 09:30 IST.
 * Otherwise, effective start = submission time.
 */
export function effectiveStart(submittedAt: Date, holidays: string[]): Date {
  const ist = toIST(submittedAt);
  const hour = ist.getUTCHours();
  const minute = ist.getUTCMinutes();
  const isAfterHours = hour > AFTER_HOURS_THRESHOLD_HOUR ||
    (hour === AFTER_HOURS_THRESHOLD_HOUR && minute > 0);

  if (isAfterHours) {
    // Find next working day, return 09:30 IST
    const nextWD = nextWorkingDay(submittedAt, holidays);
    const nextWDist = toIST(nextWD);
    const result = new Date(Date.UTC(
      nextWDist.getUTCFullYear(),
      nextWDist.getUTCMonth(),
      nextWDist.getUTCDate(),
      WORKING_START_HOUR,
      WORKING_START_MINUTE,
      0, 0
    ));
    return fromIST(result);
  }

  return submittedAt;
}

// === VARIANT B: Working Hours ===

/**
 * Working minutes in a day's range [09:30, 18:00] = 510 minutes = 8.5 hours
 */
export const WORKING_MINUTES_PER_DAY = (WORKING_END_HOUR * 60 + WORKING_END_MINUTE) -
  (WORKING_START_HOUR * 60 + WORKING_START_MINUTE); // 510

/**
 * Get working minutes available from a given IST time on a working day.
 * Returns 0 if before start or after end.
 */
function workingMinutesRemainingInDay(istDate: Date): number {
  const h = istDate.getUTCHours();
  const m = istDate.getUTCMinutes();
  const currentMinutes = h * 60 + m;
  const startMinutes = WORKING_START_HOUR * 60 + WORKING_START_MINUTE;
  const endMinutes = WORKING_END_HOUR * 60 + WORKING_END_MINUTE;
  if (currentMinutes >= endMinutes) return 0;
  if (currentMinutes < startMinutes) return WORKING_MINUTES_PER_DAY;
  return endMinutes - currentMinutes;
}

/**
 * Add N working hours to a start date (Variant B).
 * Working hours: 09:30-18:00 IST on working days.
 */
export function addWorkingHours(start: Date, hours: number, holidays: string[]): Date {
  let remainingMinutes = Math.round(hours * 60);
  const ist = toIST(start);

  // Snap to working start if before 09:30 on a working day
  let currentIST = new Date(ist);
  const currentMinutes = currentIST.getUTCHours() * 60 + currentIST.getUTCMinutes();
  const startMinutes = WORKING_START_HOUR * 60 + WORKING_START_MINUTE;
  const endMinutes = WORKING_END_HOUR * 60 + WORKING_END_MINUTE;

  if (!isWorkingDay(fromIST(currentIST), holidays)) {
    // Find next working day start
    const nextWD = nextWorkingDay(fromIST(currentIST), holidays);
    const nextIST = toIST(nextWD);
    currentIST = new Date(Date.UTC(nextIST.getUTCFullYear(), nextIST.getUTCMonth(), nextIST.getUTCDate(), WORKING_START_HOUR, WORKING_START_MINUTE, 0, 0));
  } else if (currentMinutes < startMinutes) {
    currentIST = new Date(Date.UTC(currentIST.getUTCFullYear(), currentIST.getUTCMonth(), currentIST.getUTCDate(), WORKING_START_HOUR, WORKING_START_MINUTE, 0, 0));
  } else if (currentMinutes >= endMinutes) {
    // After hours, move to next working day
    const nextWD = nextWorkingDay(fromIST(currentIST), holidays);
    const nextIST = toIST(nextWD);
    currentIST = new Date(Date.UTC(nextIST.getUTCFullYear(), nextIST.getUTCMonth(), nextIST.getUTCDate(), WORKING_START_HOUR, WORKING_START_MINUTE, 0, 0));
  }

  while (remainingMinutes > 0) {
    const available = workingMinutesRemainingInDay(currentIST);
    if (available <= 0) {
      // Move to next working day start
      const nextWD = nextWorkingDay(fromIST(currentIST), holidays);
      const nextIST = toIST(nextWD);
      currentIST = new Date(Date.UTC(nextIST.getUTCFullYear(), nextIST.getUTCMonth(), nextIST.getUTCDate(), WORKING_START_HOUR, WORKING_START_MINUTE, 0, 0));
      continue;
    }
    if (remainingMinutes <= available) {
      currentIST = new Date(currentIST.getTime() + remainingMinutes * 60 * 1000);
      remainingMinutes = 0;
    } else {
      remainingMinutes -= available;
      // Move to next working day start
      const nextWD = nextWorkingDay(fromIST(currentIST), holidays);
      const nextIST = toIST(nextWD);
      currentIST = new Date(Date.UTC(nextIST.getUTCFullYear(), nextIST.getUTCMonth(), nextIST.getUTCDate(), WORKING_START_HOUR, WORKING_START_MINUTE, 0, 0));
    }
  }

  return fromIST(currentIST);
}

/**
 * Count working hours between two UTC dates (Variant B).
 */
export function workingHoursBetween(start: Date, end: Date, holidays: string[]): number {
  if (end <= start) return 0;
  let totalMinutes = 0;
  let currentIST = toIST(start);
  const endIST = toIST(end);

  // For each working day, count the overlap with [09:30, 18:00]
  while (true) {
    if (!isWorkingDay(fromIST(currentIST), holidays)) {
      currentIST = new Date(currentIST.getTime() + 24 * 60 * 60 * 1000);
      currentIST = new Date(Date.UTC(currentIST.getUTCFullYear(), currentIST.getUTCMonth(), currentIST.getUTCDate(), 0, 0, 0, 0));
      continue;
    }

    const dayStart = new Date(Date.UTC(currentIST.getUTCFullYear(), currentIST.getUTCMonth(), currentIST.getUTCDate(), WORKING_START_HOUR, WORKING_START_MINUTE, 0, 0));
    const dayEnd = new Date(Date.UTC(currentIST.getUTCFullYear(), currentIST.getUTCMonth(), currentIST.getUTCDate(), WORKING_END_HOUR, WORKING_END_MINUTE, 0, 0));

    if (dayStart >= endIST) break;

    const rangeStart = currentIST > dayStart ? currentIST : dayStart;
    const rangeEnd = endIST < dayEnd ? endIST : dayEnd;

    if (rangeEnd > rangeStart) {
      totalMinutes += (rangeEnd.getTime() - rangeStart.getTime()) / (60 * 1000);
    }

    if (endIST <= dayEnd) break;

    currentIST = new Date(Date.UTC(currentIST.getUTCFullYear(), currentIST.getUTCMonth(), currentIST.getUTCDate() + 1, 0, 0, 0, 0));
  }

  return totalMinutes / 60;
}

export interface PauseRecord {
  paused_at: Date;
  resumed_at: Date | null;
}

/**
 * Apply pause records to a deadline, moving it forward by total working days paused.
 * @param deadline - original deadline (UTC)
 * @param pauses - array of {paused_at, resumed_at} records
 * @param holidays - holiday list
 * @param currentTime - optional current time for still-active pauses
 * @returns new deadline adjusted for pauses
 */
export function applyPause(deadline: Date, pauses: PauseRecord[], holidays: string[], currentTime?: Date): Date {
  let totalWorkingDaysPaused = 0;
  for (const pause of pauses) {
    if (!pause.resumed_at) {
      // Still paused - count up to current time if provided
      if (currentTime) {
        totalWorkingDaysPaused += workingDaysBetween(pause.paused_at, currentTime, holidays);
      }
      continue;
    }
    totalWorkingDaysPaused += workingDaysBetween(pause.paused_at, pause.resumed_at, holidays);
  }
  if (totalWorkingDaysPaused === 0) return deadline;
  return addWorkingDays(deadline, totalWorkingDaysPaused, holidays);
}

export interface DayExplanation {
  date: string; // 'YYYY-MM-DD' IST
  type: 'start' | 'counted' | 'skipped' | 'paused';
  reason?: string; // 'Sunday', '2nd Saturday', '4th Saturday', 'Holiday: <name>', 'Paused: Awaiting Contractor'
  workingDayNumber?: number; // only for 'counted' days
}

/**
 * Generate a day-by-day breakdown from effectiveStart to deadline (S1 feature).
 */
export function explainDeadline(
  effectiveStartDate: Date,
  targetDeadline: Date,
  holidays: string[],
  holidayNames: Record<string, string>,
  pauses: PauseRecord[]
): DayExplanation[] {
  const days: DayExplanation[] = [];
  const startDay = startOfISTDay(effectiveStartDate);
  const deadlineDay = startOfISTDay(targetDeadline);

  // Day 0: Effective Start (day 0 is not counted towards SLA)
  days.push({
    date: toISTDateString(startDay),
    type: 'start',
    reason: 'Effective Start (Day 0)',
  });

  // Build a set of paused date ranges
  const pausedDates = new Set<string>();
  for (const p of pauses) {
    if (!p.resumed_at) continue;
    let pc = startOfISTDay(p.paused_at);
    const pe = startOfISTDay(p.resumed_at);
    while (pc <= pe) {
      pausedDates.add(toISTDateString(pc));
      pc = new Date(pc.getTime() + 24 * 60 * 60 * 1000);
    }
  }

  let workingCount = 0;
  let current = new Date(startDay.getTime() + 24 * 60 * 60 * 1000); // Start counting strictly from Day 1

  while (current <= deadlineDay) {
    const dateStr = toISTDateString(current);

    if (pausedDates.has(dateStr) && isWorkingDay(current, holidays)) {
      days.push({ date: dateStr, type: 'paused', reason: 'Paused: Awaiting Contractor' });
    } else if (!isWorkingDay(current, holidays)) {
      const ist = toIST(current);
      const dow = ist.getUTCDay();
      let reason = '';
      if (dow === 0) reason = 'Sunday';
      else if (isSecondOrFourthSaturday(current)) {
        const yr = ist.getUTCFullYear();
        const mo = ist.getUTCMonth() + 1;
        const second = nthSaturday(yr, mo, 2);
        const secondStr = second ? toISTDateString(fromIST(second)) : '';
        reason = secondStr === dateStr ? '2nd Saturday' : '4th Saturday';
      } else if (holidays.includes(dateStr)) {
        reason = `Holiday: ${holidayNames[dateStr] || 'Public Holiday'}`;
      }
      days.push({ date: dateStr, type: 'skipped', reason });
    } else {
      workingCount++;
      days.push({ date: dateStr, type: 'counted', workingDayNumber: workingCount });
    }

    current = new Date(current.getTime() + 24 * 60 * 60 * 1000);
  }

  return days;
}
