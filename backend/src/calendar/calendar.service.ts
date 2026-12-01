import { Injectable } from '@nestjs/common';
import { getDb } from '../db';
import {
  isWorkingDay,
  isSecondOrFourthSaturday,
  nthSaturday,
  toISTDateString,
  toIST,
  fromIST,
} from '../working-day/calculator';

@Injectable()
export class CalendarService {
  async getMonthCalendar(year: number, month: number, grievanceId?: number, officerId?: number) {
    const db = getDb();

    // Fetch holidays
    const holidaysRows = await db('holidays').select('date', 'name');
    const holidaysMap: Record<string, string> = {};
    const holidaysList: string[] = [];
    holidaysRows.forEach((r) => {
      const dStr = r.date instanceof Date ? toISTDateString(r.date) : String(r.date).slice(0, 10);
      holidaysList.push(dStr);
      holidaysMap[dStr] = r.name;
    });

    // Deadlines query
    let deadlineQuery = db('grievances').whereNotNull('current_deadline');
    if (grievanceId) {
      deadlineQuery = deadlineQuery.where('id', grievanceId);
    }
    if (officerId) {
      deadlineQuery = deadlineQuery.where((qb) =>
        qb
          .where('l1_officer_id', officerId)
          .orWhere('l2_officer_id', officerId)
          .orWhere('l3_officer_id', officerId)
          .orWhere('l1_acting_officer_id', officerId)
          .orWhere('l2_acting_officer_id', officerId)
          .orWhere('l3_acting_officer_id', officerId),
      );
    }
    const grievancesWithDeadlines = await deadlineQuery.select('id', 'grv_number', 'subject', 'status', 'level', 'current_deadline');

    const deadlineMap: Record<string, any[]> = {};
    for (const g of grievancesWithDeadlines) {
      const dStr = toISTDateString(new Date(g.current_deadline));
      if (!deadlineMap[dStr]) deadlineMap[dStr] = [];
      deadlineMap[dStr].push({
        id: g.id,
        grv_number: g.grv_number,
        subject: g.subject,
        status: g.status,
        level: g.level,
      });
    }

    // Generate days of the month
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days: any[] = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const [y, m, d] = dateStr.split('-').map(Number);
      const istDate = new Date(Date.UTC(y, m - 1, d, 12, 0, 0, 0));
      const utcDate = fromIST(istDate);

      const dayOfWeek = istDate.getUTCDay(); // 0=Sun, 6=Sat
      let dayType = 'working_day';
      let reason = 'Working Day';

      if (dayOfWeek === 0) {
        dayType = 'sunday';
        reason = 'Sunday';
      } else if (isSecondOrFourthSaturday(utcDate)) {
        const sec = nthSaturday(year, month, 2);
        const isSecond = sec && toISTDateString(fromIST(sec)) === dateStr;
        dayType = isSecond ? 'second_saturday' : 'fourth_saturday';
        reason = isSecond ? '2nd Saturday' : '4th Saturday';
      } else if (holidaysMap[dateStr]) {
        dayType = 'holiday';
        reason = `Holiday: ${holidaysMap[dateStr]}`;
      }

      days.push({
        date: dateStr,
        day,
        day_of_week: dayOfWeek,
        day_type: dayType,
        reason,
        is_working_day: isWorkingDay(utcDate, holidaysList),
        deadlines: deadlineMap[dateStr] || [],
      });
    }

    return {
      year,
      month,
      days,
    };
  }
}
