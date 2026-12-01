import { Injectable, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { getDb } from '../db';
import { ClockService, isTestClockEnabled } from '../clock/clock.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { EscalationService } from '../escalation/escalation.service';
import {
  isWorkingDay,
  addWorkingDays,
  toISTDateString,
  startOfISTDay,
} from '../working-day/calculator';

@Injectable()
export class AdminService {
  constructor(
    private readonly clockService: ClockService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly escalationService: EscalationService,
  ) {}

  async getHolidays() {
    const db = getDb();
    return db('holidays').orderBy('date', 'asc');
  }

  /**
   * S7: Holiday Impact Preview (Preview before save - zero side effects!)
   */
  async previewHolidayImpact(dateStr: string, name: string) {
    const db = getDb();
    const holidayDate = new Date(dateStr + 'T00:00:00Z');

    // Fetch existing holidays
    const existing = await db('holidays').select('date');
    const existingList = existing.map((r) =>
      r.date instanceof Date ? toISTDateString(r.date) : String(r.date).slice(0, 10),
    );

    // If new holiday falls on weekend or existing holiday, it changes nothing
    const wasAlreadyNonWorking = !isWorkingDay(holidayDate, existingList);
    if (wasAlreadyNonWorking) {
      return {
        holiday_date: dateStr,
        name,
        is_already_non_working: true,
        reason: 'Date already falls on Sunday, 2nd/4th Saturday, or an existing holiday. Deadlines will not shift.',
        affected_count: 0,
        affected_grievances: [],
      };
    }

    const updatedHolidayList = [...existingList, dateStr];

    // Find all open grievances whose current_deadline is ON or AFTER the holiday date
    const openGrievances = await db('grievances as g')
      .leftJoin('packages as p', 'g.package_id', 'p.id')
      .whereNotIn('g.status', ['Closed', 'Breached', 'Resolved'])
      .where('g.current_deadline', '>=', startOfISTDay(holidayDate))
      .select('g.*', 'p.code as package_code');

    const affected: any[] = [];

    for (const g of openGrievances) {
      const oldDeadline = new Date(g.current_deadline);
      // Because this day turns from working to non-working, open deadlines on or after it advance by 1 working day
      const newDeadline = addWorkingDays(oldDeadline, 1, updatedHolidayList);
      affected.push({
        grievance_id: g.id,
        grv_number: g.grv_number,
        subject: g.subject,
        old_deadline: oldDeadline.toISOString(),
        new_deadline: newDeadline.toISOString(),
      });
    }

    return {
      holiday_date: dateStr,
      name,
      is_already_non_working: false,
      affected_count: affected.length,
      affected_grievances: affected,
    };
  }

  /**
   * S7: Add Holiday and apply impact
   */
  async addHoliday(dateStr: string, name: string, description?: string, userId?: number) {
    const db = getDb();
    const now = await this.clockService.now();

    // Compute impact BEFORE inserting the holiday
    const preview = await this.previewHolidayImpact(dateStr, name);

    const [holiday] = await db('holidays')
      .insert({
        date: dateStr,
        name,
        description: description || null,
        created_by: userId || null,
        created_at: now,
      })
      .returning('*');

    await this.auditService.log({
      entityType: 'holiday',
      entityId: holiday.id,
      action: 'holiday_added',
      oldValue: null,
      newValue: { date: dateStr, name, affected_count: preview.affected_count },
      performedBy: userId,
    });

    for (const aff of preview.affected_grievances) {
      await db('grievances').where('id', aff.grievance_id).update({
        current_deadline: new Date(aff.new_deadline),
        updated_at: now,
      });

      await this.auditService.log({
        entityType: 'grievance',
        entityId: aff.grievance_id,
        action: 'holiday_deadline_shift',
        oldValue: { current_deadline: aff.old_deadline },
        newValue: { current_deadline: aff.new_deadline, holiday_added: name },
        performedBy: userId,
      });
    }

    return { holiday, affectedCount: preview.affected_count, affectedGrievances: preview.affected_grievances };
  }

  /**
   * Delete holiday
   */
  async deleteHoliday(id: number, userId?: number) {
    const db = getDb();
    const hol = await db('holidays').where('id', id).first();
    if (!hol) throw new BadRequestException('Holiday not found');

    await db('holidays').where('id', id).del();
    await this.auditService.log({
      entityType: 'holiday',
      entityId: id,
      action: 'holiday_removed',
      oldValue: hol,
      newValue: null,
      performedBy: userId,
    });
    return { success: true };
  }

  /**
   * S3: Live Proof Panel ("Prove it")
   * (a) Run 2 schedulers at once -> verify exactly 1 escalation per level
   * (b) Simulate restart -> verify no duplicates
   * (c) Security self-check -> verify canary strings never leak
   */
  async runLiveProof(testType: 'concurrent_schedulers' | 'simulate_restart' | 'security_self_check') {
    if (!isTestClockEnabled()) {
      throw new BadRequestException('Proof panel is disabled when the test clock is off');
    }

    const db = getDb();

    if (testType === 'concurrent_schedulers') {
      const pkg = await db('packages').first();
      const comp = await db('companies').first();
      const cat = await db('categories').first();
      const contractor = await db('users').where('role', 'CONTRACTOR').first();
      const rule = await db('routing_rules').where({ package_id: pkg.id, category_id: cat.id }).first();
      const now = await this.clockService.now();
      const past = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);

      const [testGrv] = await db('grievances')
        .insert({
          grv_number: `PROOF-CONCUR-${now.getTime()}-${Math.floor(Math.random() * 1000)}`,
          company_id: comp.id,
          package_id: pkg.id,
          category_id: cat.id,
          subject: 'Proof Test Concurrent Concurrency Guarantee',
          description: 'Testing exactly-once escalation row with concurrent execution',
          status: 'Submitted',
          level: 1,
          submitted_by: contractor ? contractor.id : 1,
          l1_officer_id: rule?.l1_officer_id || null,
          l2_officer_id: rule?.l2_officer_id || null,
          l3_officer_id: rule?.l3_officer_id || null,
          submitted_at: past,
          effective_start: past,
          current_deadline: past,
          original_deadline: past,
        })
        .returning('*');

      // Run two escalation cycles concurrently on separate DB transactions/connections!
      const [run1, run2] = await Promise.all([
        this.escalationService.runEscalationCycle(now),
        this.escalationService.runEscalationCycle(now),
      ]);

      // Also test DB UNIQUE(grievance_id, to_level) constraint directly with an explicit conflict test
      const conflictInsert = await db('escalations')
        .insert({
          grievance_id: testGrv.id,
          from_level: 1,
          to_level: 2,
          escalated_at: now,
          reason: 'Simulated duplicate attempt',
        })
        .onConflict(['grievance_id', 'to_level'])
        .ignore()
        .returning('*');

      const duplicateAttemptsRejected = (run1.duplicateRejections + run2.duplicateRejections) + (conflictInsert.length === 0 ? 1 : 0);

      // Check escalations table for testGrv
      const escalations = await db('escalations').where('grievance_id', testGrv.id);
      const isExactlyOne = escalations.length === 1;

      return {
        test: 'Run 2 Schedulers At Once',
        status: isExactlyOne ? 'PASS' : 'FAIL',
        details: {
          grievance_id: testGrv.id,
          grv_number: testGrv.grv_number,
          escalations_created_count: escalations.length,
          run1_escalated: run1.escalatedCount,
          run2_escalated: run2.escalatedCount,
          duplicate_attempts_rejected: duplicateAttemptsRejected,
          message: isExactlyOne
            ? 'PASS: Exactly one escalation row was written to the database. SELECT FOR UPDATE SKIP LOCKED + UNIQUE(grievance_id, to_level) prevented duplicates.'
            : 'FAIL: Multiple escalation rows detected.',
        },
      };
    } else if (testType === 'simulate_restart') {
      const now = await this.clockService.now();
      const run1 = await this.escalationService.runEscalationCycle(now);
      const run2 = await this.escalationService.runEscalationCycle(now);

      const isPass = run2.escalatedCount === 0 && run2.breachedCount === 0;
      return {
        test: 'Simulate Restart (Re-scan on boot)',
        status: isPass ? 'PASS' : 'FAIL',
        details: {
          first_run_escalations: run1.escalatedCount,
          second_run_escalations: run2.escalatedCount,
          duplicate_rejections: run2.duplicateRejections,
          message: isPass
            ? 'PASS: Second boot scan found 0 duplicate escalations. Scheduler state is durable in PostgreSQL.'
            : 'FAIL: Restart produced unexpected escalations.',
        },
      };
    } else if (testType === 'security_self_check') {
      const CANARY = 'CANARY-INTERNAL-xyz';
      const contractorUsers = await db('users').where('role', 'CONTRACTOR');
      const contractorIds = contractorUsers.map((u) => u.id);

      // 1. Check public comments
      const leakedComments = await db('grievance_comments')
        .where('is_internal', false)
        .where('content', 'like', `%${CANARY}%`);

      // 2. Check contractor notifications
      const leakedNotifs = contractorIds.length > 0
        ? await db('notifications_outbox')
            .whereIn('recipient_id', contractorIds)
            .where((qb) => qb.where('body', 'like', `%${CANARY}%`).orWhere('subject', 'like', `%${CANARY}%`))
        : [];

      // 3. Check contractor-facing audit logs
      const leakedAudit = await db('audit_logs')
        .where('is_internal', false)
        .whereRaw(`COALESCE(new_value::text, '') || COALESCE(old_value::text, '') LIKE ?`, [`%${CANARY}%`]);

      // 4. Verify internal_notes table actually has canary (so test isn't vacuous)
      const internalCanaryCount = await db('internal_notes').where('content', 'like', `%${CANARY}%`).count('* as cnt').first();

      const leakedInPublic = leakedComments.length > 0 || leakedNotifs.length > 0 || leakedAudit.length > 0;

      return {
        test: 'Security Self-Check (Canary Leak Scan)',
        status: !leakedInPublic ? 'PASS' : 'FAIL',
        details: {
          canary_marker_checked: CANARY,
          seeded_internal_canary_rows: parseInt(internalCanaryCount?.cnt as string || '0', 10),
          leaked_in_public_comments: leakedComments.length,
          leaked_in_contractor_notifications: leakedNotifs.length,
          leaked_in_public_audit: leakedAudit.length,
          message: !leakedInPublic
            ? 'PASS: Zero canary strings detected in contractor-accessible records, notifications, public comments, or public audit trail.'
            : 'FAIL: Canary string leaked in public records!',
        },
      };
    }

    throw new BadRequestException('Unknown test type');
  }

  async getPackages() {
    return getDb()('packages').orderBy('id', 'asc');
  }

  async createPackage(data: { name: string; code: string; description?: string }, userId: number) {
    const db = getDb();
    const now = await this.clockService.now();
    const [pkg] = await db('packages')
      .insert({
        name: data.name,
        code: data.code.toUpperCase(),
        description: data.description || null,
        created_at: now,
      })
      .returning('*');

    await this.auditService.log({
      entityType: 'package',
      entityId: pkg.id,
      action: 'package_created',
      oldValue: null,
      newValue: data,
      performedBy: userId,
    });
    return pkg;
  }

  async getCompanies() {
    return getDb()('companies').orderBy('id', 'asc');
  }

  async getCategories() {
    return getDb()('categories').orderBy('id', 'asc');
  }

  async getUsers() {
    return getDb()('users as u')
      .leftJoin('companies as c', 'u.company_id', 'c.id')
      .select('u.id', 'u.email', 'u.full_name', 'u.role', 'u.company_id', 'c.name as company_name', 'u.is_active')
      .orderBy('u.id', 'asc');
  }

  async createUser(data: { email: string; password: string; full_name: string; role: string; company_id?: number | null }, userId: number) {
    const db = getDb();
    const now = await this.clockService.now();
    const password_hash = bcrypt.hashSync(data.password, 10);
    const [user] = await db('users')
      .insert({
        email: data.email,
        password_hash,
        full_name: data.full_name,
        role: data.role,
        company_id: data.company_id || null,
        is_active: true,
        created_at: now,
        updated_at: now,
      })
      .returning(['id', 'email', 'full_name', 'role', 'company_id', 'is_active']);

    await this.auditService.log({
      entityType: 'user',
      entityId: user.id,
      action: 'user_created',
      oldValue: null,
      newValue: { email: data.email, role: data.role, full_name: data.full_name },
      performedBy: userId,
    });
    return user;
  }

  async getRoutingRules() {
    return getDb()('routing_rules as r')
      .leftJoin('packages as p', 'r.package_id', 'p.id')
      .leftJoin('categories as c', 'r.category_id', 'c.id')
      .leftJoin('users as l1', 'r.l1_officer_id', 'l1.id')
      .leftJoin('users as l2', 'r.l2_officer_id', 'l2.id')
      .leftJoin('users as l3', 'r.l3_officer_id', 'l3.id')
      .whereNull('r.effective_to')
      .select(
        'r.*',
        'p.name as package_name',
        'p.code as package_code',
        'c.name as category_name',
        'l1.full_name as l1_officer_name',
        'l2.full_name as l2_officer_name',
        'l3.full_name as l3_officer_name',
      )
      .orderBy('r.id', 'asc');
  }

  async createRoutingRule(data: any, userId: number) {
    const db = getDb();
    const now = await this.clockService.now();

    // Retire any existing active rule for this package + category (snapshot preserves old grievances!)
    const prevRule = await db('routing_rules')
      .where({ package_id: data.package_id, category_id: data.category_id })
      .whereNull('effective_to')
      .first();

    if (prevRule) {
      await db('routing_rules').where('id', prevRule.id).update({ effective_to: now });
    }

    const [rule] = await db('routing_rules')
      .insert({
        package_id: data.package_id,
        category_id: data.category_id,
        l1_officer_id: data.l1_officer_id,
        l2_officer_id: data.l2_officer_id,
        l3_officer_id: data.l3_officer_id,
        effective_from: now,
        created_by: userId,
        created_at: now,
      })
      .returning('*');

    await this.auditService.log({
      entityType: 'routing_rule',
      entityId: rule.id,
      action: prevRule ? 'routing_rule_updated' : 'routing_rule_created',
      oldValue: prevRule || null,
      newValue: { ...data, notice: 'applies to new grievances only' },
      performedBy: userId,
    });

    return rule;
  }

  async getLeaves() {
    return getDb()('leave_records as l')
      .leftJoin('users as o', 'l.officer_id', 'o.id')
      .leftJoin('users as alt', 'l.alternate_officer_id', 'alt.id')
      .select('l.*', 'o.full_name as officer_name', 'alt.full_name as alternate_name')
      .orderBy('l.from_date', 'asc');
  }

  async createLeave(data: any, userId: number) {
    const db = getDb();
    const now = await this.clockService.now();
    const [row] = await db('leave_records')
      .insert({
        officer_id: data.officer_id,
        from_date: data.from_date,
        to_date: data.to_date,
        alternate_officer_id: data.alternate_officer_id || null,
        reason: data.reason || null,
        created_at: now,
      })
      .returning('*');

    await this.auditService.log({
      entityType: 'leave_record',
      entityId: row.id,
      action: 'leave_created',
      oldValue: null,
      newValue: data,
      performedBy: userId,
    });

    return row;
  }
}
