import { Injectable } from '@nestjs/common';
import { getDb } from '../db';
import { ClockService } from '../clock/clock.service';
import { workingDaysBetween, toISTDateString } from '../working-day/calculator';
import { AuthUser } from '../auth/auth.service';

@Injectable()
export class DashboardService {
  constructor(private readonly clockService: ClockService) {}

  async getDashboardMetrics(user: AuthUser) {
    const db = getDb();
    const now = await this.clockService.now();

    // Holidays
    const holidaysRows = await db('holidays').select('date');
    const holidays = holidaysRows.map((r) =>
      r.date instanceof Date ? toISTDateString(r.date) : String(r.date).slice(0, 10),
    );

    let baseQuery = db('grievances as g');
    if (user.role === 'CONTRACTOR') {
      baseQuery = baseQuery.where('g.company_id', user.company_id);
    }

    const allGrievances = await baseQuery
      .leftJoin('packages as p', 'g.package_id', 'p.id')
      .leftJoin('categories as c', 'g.category_id', 'c.id')
      .select('g.*', 'p.code as package_code', 'c.name as category_name');

    // 1. Open grievances by level
    const openGrievances = allGrievances.filter((g) => !['Closed', 'Resolved'].includes(g.status));
    const byLevel: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
    openGrievances.forEach((g) => {
      byLevel[g.level] = (byLevel[g.level] || 0) + 1;
    });

    // 2. Open grievances by category
    const byCategory: Record<string, number> = {};
    openGrievances.forEach((g) => {
      const cat = g.category_name || 'Other';
      byCategory[cat] = (byCategory[cat] || 0) + 1;
    });

    // 3. Ageing buckets in working days: 0-7, 8-15, 16-30, 30+
    const ageingBuckets = { '0-7': 0, '8-15': 0, '16-30': 0, '30+': 0 };
    openGrievances.forEach((g) => {
      const submittedAt = new Date(g.submitted_at);
      const ageDays = workingDaysBetween(submittedAt, now, holidays);
      if (ageDays <= 7) ageingBuckets['0-7']++;
      else if (ageDays <= 15) ageingBuckets['8-15']++;
      else if (ageDays <= 30) ageingBuckets['16-30']++;
      else ageingBuckets['30+']++;
    });

    // 4. Officer Performance: Breach rate per officer & At-Risk count (S8)
    const officers = await db('users')
      .whereIn('role', ['OFFICER_L1', 'OFFICER_L2', 'OFFICER_L3'])
      .select('id', 'full_name', 'role');

    const officerStats = officers.map((off) => {
      // Find all grievances assigned to this officer (primary or acting)
      const assigned = allGrievances.filter(
        (g) =>
          g.l1_officer_id === off.id ||
          g.l2_officer_id === off.id ||
          g.l3_officer_id === off.id ||
          g.l1_acting_officer_id === off.id ||
          g.l2_acting_officer_id === off.id ||
          g.l3_acting_officer_id === off.id,
      );

      const breached = assigned.filter((g) => g.status === 'Breached');
      const breachRate = assigned.length > 0 ? (breached.length / assigned.length) * 100 : 0;

      // At risk: open grievances where workingDaysBetween(now, current_deadline) <= 1
      const atRisk = assigned.filter((g) => {
        if (['Closed', 'Resolved', 'Breached'].includes(g.status)) return false;
        const deadline = new Date(g.current_deadline);
        if (now > deadline) return true; // already overdue
        const daysLeft = workingDaysBetween(now, deadline, holidays);
        return daysLeft <= 1;
      });

      return {
        officer_id: off.id,
        officer_name: off.full_name,
        role: off.role,
        total_assigned: assigned.length,
        breached_count: breached.length,
        breach_rate_percent: Math.round(breachRate * 10) / 10,
        at_risk_count: atRisk.length,
      };
    });

    // 5. Average resolution time in working days
    const resolvedGrievances = allGrievances.filter((g) => g.status === 'Resolved' || g.status === 'Closed');
    let totalResolutionDays = 0;
    let resolvedCount = 0;

    resolvedGrievances.forEach((g) => {
      const end = g.resolved_at ? new Date(g.resolved_at) : g.closed_at ? new Date(g.closed_at) : null;
      if (end) {
        const start = new Date(g.effective_start);
        const days = workingDaysBetween(start, end, holidays);
        totalResolutionDays += days;
        resolvedCount++;
      }
    });

    const avgResolutionWorkingDays =
      resolvedCount > 0 ? Math.round((totalResolutionDays / resolvedCount) * 10) / 10 : 0;

    return {
      total_grievances: allGrievances.length,
      open_count: openGrievances.length,
      resolved_count: resolvedCount,
      breached_count: allGrievances.filter((g) => g.status === 'Breached').length,
      open_by_level: byLevel,
      open_by_category: byCategory,
      ageing_buckets: ageingBuckets,
      avg_resolution_working_days: avgResolutionWorkingDays,
      officer_performance: officerStats,
    };
  }
}
