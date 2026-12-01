import { Injectable } from '@nestjs/common';
import { getDb } from '../db';

export function isTestClockEnabled(): boolean {
  return process.env.DEV_MODE === 'true' || process.env.ENABLE_TEST_CLOCK === 'true';
}

@Injectable()
export class ClockService {
  /**
   * Returns current time. When the test clock is enabled, reads from test_clock table.
   * In production, returns real UTC time.
   *
   * THIS IS THE ONLY PLACE IN THE CODEBASE WHERE SYSTEM TIME IS READ.
   * All other code must inject and use ClockService.now().
   */
  async now(): Promise<Date> {
    if (isTestClockEnabled()) {
      try {
        const db = getDb();
        const rows = await db('test_clock').select('current_time', 'is_active').limit(1);
        if (rows.length > 0 && rows[0].is_active && rows[0].current_time) {
          return new Date(rows[0].current_time);
        }
      } catch {
        // Fall through to real time if DB not available
      }
    }
    return new Date(Date.now()); // Only allowed real Date.now() call in codebase
  }

  async set(time: Date): Promise<void> {
    if (!isTestClockEnabled()) throw new Error('Test clock is not enabled');
    const db = getDb();
    await db('test_clock').update({ current_time: time, is_active: true, updated_at: new Date(Date.now()) });
  }

  async advance(days: number = 0, hours: number = 0): Promise<Date> {
    const current = await this.now();
    const ms = (days * 24 * 60 * 60 + hours * 60 * 60) * 1000;
    const next = new Date(current.getTime() + ms);
    await this.set(next);
    return next;
  }

  async reset(): Promise<void> {
    if (!isTestClockEnabled()) throw new Error('Test clock is not enabled');
    const db = getDb();
    await db('test_clock').update({ current_time: null, is_active: false, updated_at: new Date(Date.now()) });
  }
}
