/**
 * Comprehensive test suite for Working-Day Calculator
 * Covers all edge cases: 50+ test cases
 */

import {
  toIST,
  fromIST,
  toISTDateString,
  startOfISTDay,
  endOfISTDay,
  nthSaturday,
  isSecondOrFourthSaturday,
  isWorkingDay,
  nextWorkingDay,
  addWorkingDays,
  workingDaysBetween,
  effectiveStart,
  addWorkingHours,
  workingHoursBetween,
  applyPause,
  explainDeadline,
  IST_OFFSET_MS,
  WORKING_MINUTES_PER_DAY,
  PauseRecord,
} from './calculator';

// Helper: create a UTC Date from an IST date+time string
// e.g. istDateTime('2026-01-05 10:00') = UTC Date representing 10:00 IST
function ist(dateStr: string, timeStr = '10:00'): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);
  // IST time as UTC components:
  const istDate = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));
  return fromIST(istDate);
}

// Helper: get IST date string from a UTC date
function istStr(utcDate: Date): string {
  return toISTDateString(utcDate);
}

// Known 2026 Indian holidays (for tests)
const HOLIDAYS_2026 = ['2026-01-26', '2026-08-15', '2026-10-02'];

describe('IST Conversion', () => {
  it('toIST adds 5h30m to UTC', () => {
    const utc = new Date('2026-01-01T00:00:00Z');
    const ist_date = toIST(utc);
    expect(ist_date.getUTCHours()).toBe(5);
    expect(ist_date.getUTCMinutes()).toBe(30);
  });

  it('fromIST subtracts 5h30m', () => {
    const istDate = new Date(Date.UTC(2026, 0, 1, 5, 30, 0));
    const utc = fromIST(istDate);
    expect(utc.getTime()).toBe(new Date('2026-01-01T00:00:00Z').getTime());
  });

  it('round-trip: fromIST(toIST(d)) = d', () => {
    const d = new Date('2026-06-15T10:30:00Z');
    expect(fromIST(toIST(d)).getTime()).toBe(d.getTime());
  });

  it('toISTDateString - UTC midnight is previous IST date', () => {
    // 2026-01-05 00:00 UTC = 2026-01-05 05:30 IST => same date
    const utcMidnight = new Date('2026-01-05T00:00:00Z');
    expect(toISTDateString(utcMidnight)).toBe('2026-01-05');
  });

  it('toISTDateString - 2026-01-04 18:31 UTC = 2026-01-05 00:01 IST', () => {
    const utc = new Date('2026-01-04T18:31:00Z');
    expect(toISTDateString(utc)).toBe('2026-01-05');
  });

  it('toISTDateString - 2026-01-04 18:29 UTC = 2026-01-04 23:59 IST', () => {
    const utc = new Date('2026-01-04T18:29:00Z');
    expect(toISTDateString(utc)).toBe('2026-01-04');
  });
});

describe('startOfISTDay / endOfISTDay', () => {
  it('startOfISTDay is 00:00:00 IST = 18:30 previous UTC day', () => {
    // 2026-01-05 00:00 IST = 2026-01-04 18:30 UTC
    const result = startOfISTDay(ist('2026-01-05', '10:00'));
    expect(result.toISOString()).toBe('2026-01-04T18:30:00.000Z');
  });

  it('endOfISTDay is 23:59:59.999 IST', () => {
    const result = endOfISTDay(ist('2026-01-05', '10:00'));
    // 23:59:59.999 IST = 18:29:59.999 UTC same day
    expect(result.toISOString()).toBe('2026-01-05T18:29:59.999Z');
  });

  it('endOfISTDay is after startOfISTDay by 24h-1ms', () => {
    const d = ist('2026-03-15', '10:00');
    const diff = endOfISTDay(d).getTime() - startOfISTDay(d).getTime();
    expect(diff).toBe(24 * 60 * 60 * 1000 - 1);
  });
});

describe('nthSaturday', () => {
  // January 2026: Jan 1 is Thursday
  // Saturdays: Jan 3, 10, 17, 24, 31
  it('1st Saturday of Jan 2026 = Jan 3', () => {
    const result = nthSaturday(2026, 1, 1);
    expect(result?.getUTCDate()).toBe(3);
  });

  it('2nd Saturday of Jan 2026 = Jan 10', () => {
    const result = nthSaturday(2026, 1, 2);
    expect(result?.getUTCDate()).toBe(10);
  });

  it('4th Saturday of Jan 2026 = Jan 24', () => {
    const result = nthSaturday(2026, 1, 4);
    expect(result?.getUTCDate()).toBe(24);
  });

  it('5th Saturday of Jan 2026 = Jan 31', () => {
    const result = nthSaturday(2026, 1, 5);
    expect(result?.getUTCDate()).toBe(31);
  });

  it('5th Saturday of February 2026 = null (Feb has 4 Saturdays at most usually)', () => {
    // Feb 2026: Feb 7, 14, 21, 28 -> 4 Saturdays. 5th would be Mar 7.
    const result = nthSaturday(2026, 2, 5);
    expect(result).toBeNull();
  });

  it('2nd Saturday of February 2026 = Feb 14', () => {
    const result = nthSaturday(2026, 2, 2);
    expect(result?.getUTCDate()).toBe(14);
  });

  it('4th Saturday of November 2026', () => {
    // Nov 2026: Nov 7, 14, 21, 28
    const result = nthSaturday(2026, 11, 4);
    expect(result?.getUTCDate()).toBe(28);
  });
});

describe('isSecondOrFourthSaturday', () => {
  it('Jan 10 2026 (2nd Saturday) = true', () => {
    expect(isSecondOrFourthSaturday(ist('2026-01-10', '10:00'))).toBe(true);
  });

  it('Jan 24 2026 (4th Saturday) = true', () => {
    expect(isSecondOrFourthSaturday(ist('2026-01-24', '10:00'))).toBe(true);
  });

  it('Jan 3 2026 (1st Saturday) = false', () => {
    expect(isSecondOrFourthSaturday(ist('2026-01-03', '10:00'))).toBe(false);
  });

  it('Jan 17 2026 (3rd Saturday) = false', () => {
    expect(isSecondOrFourthSaturday(ist('2026-01-17', '10:00'))).toBe(false);
  });

  it('Jan 31 2026 (5th Saturday) = false', () => {
    expect(isSecondOrFourthSaturday(ist('2026-01-31', '10:00'))).toBe(false);
  });

  it('Monday is not 2nd/4th Saturday', () => {
    expect(isSecondOrFourthSaturday(ist('2026-01-05', '10:00'))).toBe(false);
  });

  it('Feb 14 2026 (2nd Saturday) = true', () => {
    expect(isSecondOrFourthSaturday(ist('2026-02-14', '10:00'))).toBe(true);
  });

  it('Feb 28 2026 (4th Saturday) = true', () => {
    expect(isSecondOrFourthSaturday(ist('2026-02-28', '10:00'))).toBe(true);
  });
});

describe('isWorkingDay', () => {
  const holidays = ['2026-01-26', '2026-08-15'];

  it('Monday is a working day', () => {
    expect(isWorkingDay(ist('2026-01-05', '10:00'), holidays)).toBe(true);
  });

  it('Friday is a working day', () => {
    expect(isWorkingDay(ist('2026-01-09', '10:00'), holidays)).toBe(true);
  });

  it('1st Saturday is working', () => {
    expect(isWorkingDay(ist('2026-01-03', '10:00'), holidays)).toBe(true);
  });

  it('3rd Saturday is working', () => {
    expect(isWorkingDay(ist('2026-01-17', '10:00'), holidays)).toBe(true);
  });

  it('5th Saturday is working', () => {
    expect(isWorkingDay(ist('2026-01-31', '10:00'), holidays)).toBe(true);
  });

  it('2nd Saturday is NOT working', () => {
    expect(isWorkingDay(ist('2026-01-10', '10:00'), holidays)).toBe(false);
  });

  it('4th Saturday is NOT working', () => {
    expect(isWorkingDay(ist('2026-01-24', '10:00'), holidays)).toBe(false);
  });

  it('Sunday is NOT working', () => {
    expect(isWorkingDay(ist('2026-01-04', '10:00'), holidays)).toBe(false);
  });

  it('Republic Day (Jan 26) is NOT working', () => {
    // Jan 26 2026 is a Monday
    expect(isWorkingDay(ist('2026-01-26', '10:00'), holidays)).toBe(false);
  });

  it('Independence Day (Aug 15) is NOT working', () => {
    expect(isWorkingDay(ist('2026-08-15', '10:00'), holidays)).toBe(false);
  });

  it('Holiday on a Sunday: Sunday is still not working', () => {
    // 2026-01-11 is Sunday, add it as holiday
    expect(isWorkingDay(ist('2026-01-11', '10:00'), ['2026-01-11'])).toBe(false);
  });

  it('No holidays = Saturday (3rd) is working', () => {
    expect(isWorkingDay(ist('2026-01-17', '10:00'), [])).toBe(true);
  });
});

describe('nextWorkingDay', () => {
  const holidays = ['2026-01-26'];

  it('Friday -> Monday (skipping weekend)', () => {
    const friday = ist('2026-01-09', '10:00'); // Friday Jan 9 2026
    const result = nextWorkingDay(friday, []);
    // Jan 10 2026 is 2nd Saturday -> not working
    // Jan 11 is Sunday -> not working
    // Jan 12 is Monday -> working
    expect(istStr(result)).toBe('2026-01-12');
  });

  it('Thursday -> Friday', () => {
    const thursday = ist('2026-01-08', '10:00');
    const result = nextWorkingDay(thursday, []);
    expect(istStr(result)).toBe('2026-01-09');
  });

  it('Friday Jan 16 -> Saturday Jan 17 (3rd Sat = working)', () => {
    const friday = ist('2026-01-16', '10:00'); // Friday
    const result = nextWorkingDay(friday, []);
    expect(istStr(result)).toBe('2026-01-17'); // 3rd Saturday = working
  });

  it('Skip holiday: Friday before holiday Monday', () => {
    // Jan 23 (Friday) -> Jan 24 (4th Sat, non-working) -> Jan 25 (Sunday) -> Jan 26 (holiday) -> Jan 27 (Tuesday)
    const friday = ist('2026-01-23', '10:00');
    const result = nextWorkingDay(friday, holidays);
    expect(istStr(result)).toBe('2026-01-27');
  });

  it('Saturday (non-working, 2nd) -> Monday', () => {
    const sat = ist('2026-01-10', '10:00'); // 2nd Saturday
    const result = nextWorkingDay(sat, []);
    // Jan 11 = Sunday, Jan 12 = Monday
    expect(istStr(result)).toBe('2026-01-12');
  });
});

describe('addWorkingDays', () => {
  const holidays: string[] = [];
  const holidaysWithRepublic = ['2026-01-26'];

  it('0 working days = end of same day', () => {
    const start = ist('2026-01-05', '10:00'); // Monday
    const result = addWorkingDays(start, 0, holidays);
    expect(istStr(result)).toBe('2026-01-05');
    // Should be end of IST day (23:59:59.999)
    const endIst = toIST(result);
    expect(endIst.getUTCHours()).toBe(23);
    expect(endIst.getUTCMinutes()).toBe(59);
  });

  it('Monday + 2 working days = end of Wednesday', () => {
    // 2026-01-05 (Mon) + 2 = Jan 6 (Tue), Jan 7 (Wed)
    const start = ist('2026-01-05', '10:00');
    const result = addWorkingDays(start, 2, holidays);
    expect(istStr(result)).toBe('2026-01-07');
  });

  it('Monday + 7 working days (skipping weekend)', () => {
    // 2026-01-05 (Mon) + 7:
    // Jan 6 (Tue)=1, Jan 7 (Wed)=2, Jan 8 (Thu)=3, Jan 9 (Fri)=4,
    // Jan 10 (2nd Sat)=skip, Jan 11 (Sun)=skip, Jan 12 (Mon)=5,
    // Jan 13 (Tue)=6, Jan 14 (Wed)=7
    const start = ist('2026-01-05', '10:00');
    const result = addWorkingDays(start, 7, holidays);
    expect(istStr(result)).toBe('2026-01-14');
  });

  it('Skips holidays', () => {
    // Start: Jan 23 (Fri) + 2:
    // Jan 24 (4th Sat)=skip, Jan 25 (Sun)=skip, Jan 26 (holiday Mon)=skip, Jan 27 (Tue)=1, Jan 28 (Wed)=2
    const start = ist('2026-01-23', '10:00');
    const result = addWorkingDays(start, 2, holidaysWithRepublic);
    expect(istStr(result)).toBe('2026-01-28');
  });

  it('Friday + 1 working day (next working day = Saturday if 1st/3rd/5th, else Monday)', () => {
    // Jan 16 (Fri) + 1 = Jan 17 (3rd Sat = working)
    const start = ist('2026-01-16', '10:00');
    const result = addWorkingDays(start, 1, holidays);
    expect(istStr(result)).toBe('2026-01-17');
  });

  it('Friday Jan 9 + 1 = Monday Jan 12 (Jan 10=2nd Sat, Jan 11=Sun)', () => {
    const start = ist('2026-01-09', '10:00');
    const result = addWorkingDays(start, 1, holidays);
    expect(istStr(result)).toBe('2026-01-12');
  });

  it('Year boundary: Dec 31 + 2 days', () => {
    // Dec 31 2025 is Wednesday
    // Jan 1 2026 is Thursday = 1
    // Jan 2 2026 is Friday = 2
    const start = ist('2025-12-31', '10:00');
    const result = addWorkingDays(start, 2, []);
    expect(istStr(result)).toBe('2026-01-02');
  });

  it('Month boundary: Jan 30 (Fri) + 1 = Feb 2 (Mon, skipping 1st Sat Jan 31? No)', () => {
    // Jan 30 2026 is Friday
    // Jan 31 is 5th Saturday = working!
    const start = ist('2026-01-30', '10:00');
    const result = addWorkingDays(start, 1, holidays);
    expect(istStr(result)).toBe('2026-01-31'); // 5th Sat is working
  });
});

describe('workingDaysBetween', () => {
  const holidays: string[] = [];

  it('same day = 0', () => {
    const d = ist('2026-01-05', '10:00');
    expect(workingDaysBetween(d, d, holidays)).toBe(0);
  });

  it('end before start = 0', () => {
    const a = ist('2026-01-07', '10:00');
    const b = ist('2026-01-05', '10:00');
    expect(workingDaysBetween(a, b, holidays)).toBe(0);
  });

  it('Mon to Wed = 2 working days (Tue, Wed counted)', () => {
    const start = ist('2026-01-05', '10:00'); // Mon
    const end = ist('2026-01-07', '10:00');   // Wed
    expect(workingDaysBetween(start, end, holidays)).toBe(2);
  });

  it('Mon to Mon (next week) = 5 days (skipping 2nd Sat and Sun)', () => {
    // Jan 5 (Mon) to Jan 12 (Mon)
    // Counted: Jan 6 (Tue), Jan 7 (Wed), Jan 8 (Thu), Jan 9 (Fri), Jan 10 (2nd Sat=skip), Jan 11 (Sun=skip), Jan 12 (Mon)
    // = 5 days
    const start = ist('2026-01-05', '10:00');
    const end = ist('2026-01-12', '10:00');
    expect(workingDaysBetween(start, end, holidays)).toBe(5);
  });

  it('Counts 1st/3rd Saturday', () => {
    // Jan 16 (Fri) to Jan 19 (Mon)
    // Jan 17 (3rd Sat = working), Jan 18 (Sun = skip), Jan 19 (Mon = working) = 2
    const start = ist('2026-01-16', '10:00');
    const end = ist('2026-01-19', '10:00');
    expect(workingDaysBetween(start, end, holidays)).toBe(2);
  });

  it('Excludes holidays', () => {
    // Jan 23 (Fri) to Jan 28 (Wed)
    // Jan 24 (4th Sat=skip), Jan 25 (Sun=skip), Jan 26 (holiday=skip), Jan 27 (Tue=1), Jan 28 (Wed=2)
    const start = ist('2026-01-23', '10:00');
    const end = ist('2026-01-28', '10:00');
    expect(workingDaysBetween(start, end, ['2026-01-26'])).toBe(2);
  });

  it('addWorkingDays and workingDaysBetween are consistent', () => {
    const start = ist('2026-01-05', '10:00');
    const n = 7;
    const deadline = addWorkingDays(start, n, holidays);
    expect(workingDaysBetween(start, deadline, holidays)).toBe(n);
  });
});

describe('effectiveStart', () => {
  const holidays: string[] = [];

  it('Before 18:00 IST -> same time returned', () => {
    const submitted = ist('2026-01-05', '10:00'); // 10:00 IST Monday
    const result = effectiveStart(submitted, holidays);
    expect(result.getTime()).toBe(submitted.getTime());
  });

  it('Exactly 17:00 IST -> same time returned (before threshold)', () => {
    const submitted = ist('2026-01-05', '17:00');
    const result = effectiveStart(submitted, holidays);
    expect(result.getTime()).toBe(submitted.getTime());
  });

  it('Exactly 18:00 IST -> same time returned (threshold is exclusive)', () => {
    // The check is hour > 18 OR (hour == 18 AND minute > 0)
    // So 18:00 exact is NOT after hours
    const submitted = ist('2026-01-05', '18:00');
    const result = effectiveStart(submitted, holidays);
    expect(result.getTime()).toBe(submitted.getTime());
  });

  it('18:01 IST -> next working day 09:30 IST', () => {
    const submitted = ist('2026-01-05', '18:01'); // Monday 18:01 IST
    const result = effectiveStart(submitted, holidays);
    // Next working day = Tuesday Jan 6, 09:30 IST
    expect(istStr(result)).toBe('2026-01-06');
    const ist_result = toIST(result);
    expect(ist_result.getUTCHours()).toBe(9);
    expect(ist_result.getUTCMinutes()).toBe(30);
  });

  it('Midnight IST (00:00) -> same time (before threshold)', () => {
    // 00:00 IST is well before 18:00
    const submitted = ist('2026-01-05', '00:00');
    const result = effectiveStart(submitted, holidays);
    expect(result.getTime()).toBe(submitted.getTime());
  });

  it('Friday 18:01 IST -> next Monday 09:30 IST (skipping weekend with 2nd Sat)', () => {
    // Jan 9 (Fri) 18:01 -> next working = Jan 10 (2nd Sat, skip) -> Jan 11 (Sun, skip) -> Jan 12 (Mon)
    const submitted = ist('2026-01-09', '18:01');
    const result = effectiveStart(submitted, holidays);
    expect(istStr(result)).toBe('2026-01-12');
    const ist_result = toIST(result);
    expect(ist_result.getUTCHours()).toBe(9);
    expect(ist_result.getUTCMinutes()).toBe(30);
  });

  it('Friday 17:00 IST -> same time', () => {
    const submitted = ist('2026-01-09', '17:00');
    const result = effectiveStart(submitted, holidays);
    expect(result.getTime()).toBe(submitted.getTime());
  });

  it('Friday 18:01, holiday on Monday -> next Tuesday 09:30', () => {
    // Jan 23 (Fri) 18:01 -> Jan 24 (4th Sat, skip) -> Jan 25 (Sun, skip) -> Jan 26 (holiday Mon) -> Jan 27 (Tue)
    const submitted = ist('2026-01-23', '18:01');
    const result = effectiveStart(submitted, ['2026-01-26']);
    expect(istStr(result)).toBe('2026-01-27');
  });

  it('Friday 18:01, next working = Saturday (3rd)', () => {
    // Jan 16 (Fri) 18:01 -> next = Jan 17 (3rd Sat = working)
    const submitted = ist('2026-01-16', '18:01');
    const result = effectiveStart(submitted, holidays);
    expect(istStr(result)).toBe('2026-01-17');
    const ist_result = toIST(result);
    expect(ist_result.getUTCHours()).toBe(9);
    expect(ist_result.getUTCMinutes()).toBe(30);
  });
});

describe('addWorkingHours (Variant B)', () => {
  const holidays: string[] = [];

  it('WORKING_MINUTES_PER_DAY = 510', () => {
    expect(WORKING_MINUTES_PER_DAY).toBe(510);
  });

  it('Start at 09:30 + 8.5h = 18:00 same day', () => {
    const start = ist('2026-01-05', '09:30');
    const result = addWorkingHours(start, 8.5, holidays);
    const ist_result = toIST(result);
    expect(ist_result.getUTCHours()).toBe(18);
    expect(ist_result.getUTCMinutes()).toBe(0);
    expect(istStr(result)).toBe('2026-01-05');
  });

  it('Start at 09:30 + 4h = 13:30 same day', () => {
    const start = ist('2026-01-05', '09:30');
    const result = addWorkingHours(start, 4, holidays);
    const ist_result = toIST(result);
    expect(ist_result.getUTCHours()).toBe(13);
    expect(ist_result.getUTCMinutes()).toBe(30);
  });

  it('Start at 15:00 + 4h crosses into next working day', () => {
    // 15:00 IST + 4h: 15:00->18:00 = 3h, then 1h on next day = 10:30
    const start = ist('2026-01-05', '15:00'); // Monday
    const result = addWorkingHours(start, 4, holidays);
    // 3h remaining on Monday (15:00->18:00), 1h on Tuesday (09:30->10:30)
    const ist_result = toIST(result);
    expect(istStr(result)).toBe('2026-01-06');
    expect(ist_result.getUTCHours()).toBe(10);
    expect(ist_result.getUTCMinutes()).toBe(30);
  });

  it('Start after hours (18:01) snaps to next working day 09:30', () => {
    const start = ist('2026-01-05', '18:01');
    const result = addWorkingHours(start, 1, holidays);
    // Next working day = Jan 6, 09:30 + 1h = 10:30
    const ist_result = toIST(result);
    expect(istStr(result)).toBe('2026-01-06');
    expect(ist_result.getUTCHours()).toBe(10);
    expect(ist_result.getUTCMinutes()).toBe(30);
  });

  it('Start on Sunday snaps to Monday 09:30', () => {
    const start = ist('2026-01-04', '10:00'); // Sunday
    const result = addWorkingHours(start, 2, holidays);
    // Monday 09:30 + 2h = 11:30
    const ist_result = toIST(result);
    expect(istStr(result)).toBe('2026-01-05');
    expect(ist_result.getUTCHours()).toBe(11);
    expect(ist_result.getUTCMinutes()).toBe(30);
  });

  it('Full 8.5h + 8.5h = end of next working day', () => {
    const start = ist('2026-01-05', '09:30'); // Monday
    const result = addWorkingHours(start, 17, holidays); // 2 full days
    // Day 1: Mon Jan 5 09:30 to 18:00 = 8.5h
    // Day 2: Tue Jan 6 09:30 to 18:00 = 8.5h -> total 17h = Jan 6 18:00
    const ist_result = toIST(result);
    expect(istStr(result)).toBe('2026-01-06');
    expect(ist_result.getUTCHours()).toBe(18);
    expect(ist_result.getUTCMinutes()).toBe(0);
  });
});

describe('workingHoursBetween (Variant B)', () => {
  const holidays: string[] = [];

  it('same time = 0', () => {
    const d = ist('2026-01-05', '10:00');
    expect(workingHoursBetween(d, d, holidays)).toBe(0);
  });

  it('end before start = 0', () => {
    expect(workingHoursBetween(ist('2026-01-07', '10:00'), ist('2026-01-05', '10:00'), holidays)).toBe(0);
  });

  it('09:30 to 18:00 same day = 8.5h', () => {
    const start = ist('2026-01-05', '09:30');
    const end = ist('2026-01-05', '18:00');
    expect(workingHoursBetween(start, end, holidays)).toBeCloseTo(8.5);
  });

  it('09:30 Mon to 18:00 Tue = 17h (2 full days)', () => {
    const start = ist('2026-01-05', '09:30');
    const end = ist('2026-01-06', '18:00');
    expect(workingHoursBetween(start, end, holidays)).toBeCloseTo(17);
  });

  it('Non-working hours are not counted', () => {
    // Start at 20:00, end at 08:00 next day -> 0 working hours
    const start = ist('2026-01-05', '20:00');
    const end = ist('2026-01-06', '08:00');
    expect(workingHoursBetween(start, end, holidays)).toBe(0);
  });

  it('Weekend hours not counted', () => {
    // Friday 15:00 to Monday 12:00
    // Friday: 15:00-18:00 = 3h, Sat(2nd)=0, Sun=0, Mon: 09:30-12:00 = 2.5h => 5.5h
    const start = ist('2026-01-09', '15:00'); // Friday
    const end = ist('2026-01-12', '12:00');   // Monday
    expect(workingHoursBetween(start, end, holidays)).toBeCloseTo(5.5);
  });

  it('addWorkingHours and workingHoursBetween are approximately inverse', () => {
    const start = ist('2026-01-05', '09:30');
    const hours = 12.5;
    const end = addWorkingHours(start, hours, holidays);
    expect(workingHoursBetween(start, end, holidays)).toBeCloseTo(hours, 1);
  });
});

describe('applyPause', () => {
  const holidays: string[] = [];

  it('No pauses -> deadline unchanged', () => {
    const deadline = ist('2026-01-15', '23:59');
    const result = applyPause(deadline, [], holidays);
    expect(result.getTime()).toBe(deadline.getTime());
  });

  it('Zero-day pause (paused and resumed same day) -> deadline unchanged or +0', () => {
    const deadline = ist('2026-01-15', '23:59');
    const pauses: PauseRecord[] = [
      { paused_at: ist('2026-01-07', '10:00'), resumed_at: ist('2026-01-07', '14:00') },
    ];
    // paused_at and resumed_at on same day -> workingDaysBetween = 0
    const result = applyPause(deadline, pauses, holidays);
    expect(result.getTime()).toBe(deadline.getTime());
  });

  it('1 working day pause -> deadline moves 1 working day', () => {
    const deadline = endOfISTDay(ist('2026-01-14', '23:59'));
    const pauses: PauseRecord[] = [
      { paused_at: ist('2026-01-07', '10:00'), resumed_at: ist('2026-01-08', '10:00') },
    ];
    // 1 working day paused (Jan 8 counted)
    const result = applyPause(deadline, pauses, holidays);
    expect(istStr(result)).toBe('2026-01-15');
  });

  it('Multiple pauses accumulate', () => {
    const deadline = endOfISTDay(ist('2026-01-14', '23:59'));
    const pauses: PauseRecord[] = [
      { paused_at: ist('2026-01-06', '10:00'), resumed_at: ist('2026-01-07', '10:00') }, // 1 day
      { paused_at: ist('2026-01-08', '10:00'), resumed_at: ist('2026-01-09', '10:00') }, // 1 day
    ];
    // 2 total working days -> deadline moves 2 days
    const result = applyPause(deadline, pauses, holidays);
    expect(istStr(result)).toBe('2026-01-16');
  });

  it('Pause on non-working days counts 0', () => {
    const deadline = endOfISTDay(ist('2026-01-14', '23:59'));
    // Pause covers only the weekend (Jan 10 Sat 2nd, Jan 11 Sun)
    const pauses: PauseRecord[] = [
      { paused_at: ist('2026-01-09', '18:00'), resumed_at: ist('2026-01-12', '09:30') },
    ];
    // workingDaysBetween: Jan 10 (2nd Sat), Jan 11 (Sun), Jan 12 (Mon=1)
    // = 1 working day
    const result = applyPause(deadline, pauses, holidays);
    expect(istStr(result)).toBe('2026-01-15');
  });

  it('Still-paused (resumed_at = null) with currentTime -> counts working days', () => {
    const deadline = endOfISTDay(ist('2026-01-14', '23:59'));
    const pauses: PauseRecord[] = [
      { paused_at: ist('2026-01-05', '10:00'), resumed_at: null },
    ];
    const currentTime = ist('2026-01-07', '10:00'); // 2 working days after pause
    const result = applyPause(deadline, pauses, holidays, currentTime);
    expect(istStr(result)).toBe('2026-01-16'); // deadline + 2 days
  });

  it('Still-paused (resumed_at = null) without currentTime -> 0 extra days', () => {
    const deadline = endOfISTDay(ist('2026-01-14', '23:59'));
    const pauses: PauseRecord[] = [
      { paused_at: ist('2026-01-05', '10:00'), resumed_at: null },
    ];
    const result = applyPause(deadline, pauses, holidays); // no currentTime
    expect(result.getTime()).toBe(deadline.getTime());
  });
});

describe('explainDeadline', () => {
  const holidays = ['2026-01-26'];
  const holidayNames: Record<string, string> = { '2026-01-26': 'Republic Day' };

  it('Counts correct number of working days', () => {
    // Jan 5 (Mon) + 2 working days = Jan 7 (Wed)
    const start = ist('2026-01-05', '10:00');
    const deadline = addWorkingDays(start, 2, []);
    const days = explainDeadline(start, deadline, [], {}, []);
    const counted = days.filter(d => d.type === 'counted');
    expect(counted.length).toBe(2);
    expect(counted[0].workingDayNumber).toBe(1);
    expect(counted[1].workingDayNumber).toBe(2);
  });

  it('Marks Sunday as skipped with reason "Sunday"', () => {
    // Jan 5 (Mon) to Jan 12 (Mon) includes Jan 11 (Sun)
    const start = ist('2026-01-05', '10:00');
    const deadline = addWorkingDays(start, 5, []);
    const days = explainDeadline(start, deadline, [], {}, []);
    const sunday = days.find(d => d.date === '2026-01-11');
    expect(sunday?.type).toBe('skipped');
    expect(sunday?.reason).toBe('Sunday');
  });

  it('Marks 2nd Saturday as skipped', () => {
    // Jan 5 (Mon) to Jan 12: includes Jan 10 (2nd Sat)
    const start = ist('2026-01-05', '10:00');
    const deadline = addWorkingDays(start, 5, []);
    const days = explainDeadline(start, deadline, [], {}, []);
    const sat = days.find(d => d.date === '2026-01-10');
    expect(sat?.type).toBe('skipped');
    expect(sat?.reason).toBe('2nd Saturday');
  });

  it('Marks holiday as skipped with name', () => {
    // Jan 23 (Fri) + 5 days with Republic Day on Jan 26
    const start = ist('2026-01-23', '10:00');
    const deadline = addWorkingDays(start, 5, holidays);
    const days = explainDeadline(start, deadline, holidays, holidayNames, []);
    const holiday = days.find(d => d.date === '2026-01-26');
    expect(holiday?.type).toBe('skipped');
    expect(holiday?.reason).toContain('Republic Day');
  });

  it('Marks paused days', () => {
    const start = ist('2026-01-05', '10:00');
    const deadline = addWorkingDays(start, 5, []);
    const pauses: PauseRecord[] = [
      { paused_at: ist('2026-01-06', '10:00'), resumed_at: ist('2026-01-07', '10:00') },
    ];
    const adjustedDeadline = applyPause(deadline, pauses, []);
    const days = explainDeadline(start, adjustedDeadline, [], {}, pauses);
    const paused = days.filter(d => d.type === 'paused');
    expect(paused.length).toBeGreaterThan(0);
    expect(paused[0].reason).toContain('Paused');
  });

  it('Total counted days = SLA days', () => {
    const start = ist('2026-01-05', '10:00');
    const sla = 7;
    const deadline = addWorkingDays(start, sla, []);
    const days = explainDeadline(start, deadline, [], {}, []);
    const counted = days.filter(d => d.type === 'counted');
    expect(counted.length).toBe(sla);
  });
});

describe('Edge cases', () => {
  it('IST_OFFSET_MS is 5h30m', () => {
    expect(IST_OFFSET_MS).toBe(19800000);
  });

  it('Date near IST-midnight (UTC 18:29): same IST date', () => {
    // 18:29 UTC = 23:59 IST => still Jan 5
    const utc = new Date('2026-01-05T18:29:00Z');
    expect(toISTDateString(utc)).toBe('2026-01-05');
  });

  it('Date at UTC 18:30 = IST midnight (next day)', () => {
    // 18:30 UTC = 00:00 IST next day
    const utc = new Date('2026-01-05T18:30:00Z');
    expect(toISTDateString(utc)).toBe('2026-01-06');
  });

  it('addWorkingDays with large N = 30', () => {
    const start = ist('2026-01-01', '10:00'); // Thursday
    // Just verify it completes without error
    const result = addWorkingDays(start, 30, []);
    expect(result).toBeInstanceOf(Date);
    expect(result > start).toBe(true);
  });

  it('workingDaysBetween across month boundary', () => {
    // Jan 29 (Thu) to Feb 3 (Tue)
    // Jan 30 (Fri)=1, Jan 31 (5th Sat=working)=2, Feb 1 (Sun=skip), Feb 2 (Mon)=3, Feb 3 (Tue)=4
    const start = ist('2026-01-29', '10:00');
    const end = ist('2026-02-03', '10:00');
    expect(workingDaysBetween(start, end, [])).toBe(4);
  });

  it('effectiveStart at exactly 18:00 IST is NOT after hours', () => {
    // 18:00 exactly: hour=18, minute=0 → NOT after hours per the condition
    const submitted = ist('2026-01-05', '18:00');
    const result = effectiveStart(submitted, []);
    expect(result.getTime()).toBe(submitted.getTime());
  });

  it('effectiveStart at 23:59 IST moves to next working day 09:30', () => {
    const submitted = ist('2026-01-05', '23:59'); // Mon 23:59 IST
    const result = effectiveStart(submitted, []);
    expect(istStr(result)).toBe('2026-01-06'); // Tue
    const ist_result = toIST(result);
    expect(ist_result.getUTCHours()).toBe(9);
    expect(ist_result.getUTCMinutes()).toBe(30);
  });
});
