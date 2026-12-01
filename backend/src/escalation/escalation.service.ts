import { Injectable, Logger } from '@nestjs/common';
import { getDb } from '../db';
import { ClockService } from '../clock/clock.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { addWorkingDays, workingDaysBetween, toISTDateString } from '../working-day/calculator';

@Injectable()
export class EscalationService {
  private readonly logger = new Logger(EscalationService.name);

  constructor(
    private readonly clockService: ClockService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Helper: get holiday date strings
   */
  async getHolidays(): Promise<string[]> {
    const db = getDb();
    const rows = await db('holidays').select('date');
    return rows.map((r) =>
      r.date instanceof Date ? toISTDateString(r.date) : String(r.date).slice(0, 10),
    );
  }

  /**
   * Core escalation loop with exact concurrency and restart guarantees:
   * 1. Uses SELECT ... FOR UPDATE SKIP LOCKED to ensure mutually exclusive row acquisition
   * 2. Uses UNIQUE constraint on escalations(grievance_id, to_level)
   * 3. Idempotent across server restarts
   */
  async runEscalationCycle(customNow?: Date): Promise<{
    escalatedCount: number;
    breachedCount: number;
    autoClosedCount: number;
    duplicateRejections: number;
    escalatedGrievanceIds: number[];
  }> {
    const db = getDb();
    const now = customNow || (await this.clockService.now());
    const holidays = await this.getHolidays();

    let escalatedCount = 0;
    let breachedCount = 0;
    let autoClosedCount = 0;
    let duplicateRejections = 0;
    const escalatedGrievanceIds: number[] = [];

    // 1. Check Auto-Close for 'Resolved' grievances with no reply for >= 10 working days
    const resolvedRows = await db('grievances')
      .where('status', 'Resolved')
      .whereNotNull('resolved_at');

    for (const g of resolvedRows) {
      const resolvedAt = new Date(g.resolved_at);
      const daysSinceResolution = workingDaysBetween(resolvedAt, now, holidays);

      if (daysSinceResolution >= 10) {
        await db.transaction(async (trx) => {
          // Lock the row
          const locked = await trx('grievances')
            .where('id', g.id)
            .where('status', 'Resolved')
            .forUpdate()
            .skipLocked()
            .first();

          if (!locked) return; // Picked up by another process

          await trx('grievances').where('id', g.id).update({
            status: 'Closed',
            closed_at: now,
            updated_at: now,
          });

          await this.auditService.log({
            entityType: 'grievance',
            entityId: g.id,
            action: 'auto_closed_10_days',
            oldValue: { status: 'Resolved' },
            newValue: { status: 'Closed', closed_at: now.toISOString() },
            timestamp: now,
            trx,
          });

          autoClosedCount++;
        });
      }
    }

    // 2. Escalation and Breached Check:
    // Status not in Closed, Breached, Resolved, AwaitingContractor (paused!), and current_deadline < now
    const overdueCandidates = await db('grievances')
      .whereNotIn('status', ['Closed', 'Breached', 'Resolved', 'AwaitingContractor'])
      .where('current_deadline', '<', now)
      .select('id');

    for (const candidate of overdueCandidates) {
      await db.transaction(async (trx) => {
        // Exactly-once acquisition using SELECT ... FOR UPDATE SKIP LOCKED
        const grievance = await trx('grievances')
          .where('id', candidate.id)
          .whereNotIn('status', ['Closed', 'Breached', 'Resolved', 'AwaitingContractor'])
          .where('current_deadline', '<', now)
          .forUpdate()
          .skipLocked()
          .first();

        if (!grievance) {
          // Row was already claimed or updated by concurrent scheduler worker
          return;
        }

        const currentLevel = grievance.level;
        const currentDeadline = new Date(grievance.current_deadline);

        if (currentLevel === 1) {
          // Escalating from Level 1 to Level 2
          const nextLevel = 2;
          const newDeadline = addWorkingDays(now, 5, holidays);

          // Try to insert escalation record with UNIQUE(grievance_id, to_level) constraint
          const insertedEsc = await trx('escalations')
            .insert({
              grievance_id: grievance.id,
              from_level: 1,
              to_level: nextLevel,
              escalated_at: now,
              reason: 'L1 resolution deadline passed without closure',
            })
            .onConflict(['grievance_id', 'to_level'])
            .ignore()
            .returning('*');

          if (insertedEsc.length === 0) {
            duplicateRejections++;
            this.logger.warn(`Duplicate escalation rejected by DB constraint for grievance #${grievance.id} to level ${nextLevel}`);
            return;
          }

          await trx('grievances').where('id', grievance.id).update({
            level: nextLevel,
            l2_deadline: newDeadline,
            current_deadline: newDeadline,
            updated_at: now,
          });

          await this.auditService.log({
            entityType: 'grievance',
            entityId: grievance.id,
            action: 'escalation',
            oldValue: { level: 1, current_deadline: currentDeadline.toISOString() },
            newValue: { level: 2, current_deadline: newDeadline.toISOString() },
            timestamp: now,
            trx,
          });

          const recipientL2 = grievance.l2_acting_officer_id || grievance.l2_officer_id;
          if (recipientL2) {
            await this.notificationsService.create({
              recipientId: recipientL2,
              grievanceId: grievance.id,
              subject: `Escalated to Level 2: ${grievance.grv_number}`,
              body: `Grievance ${grievance.grv_number} has missed its Level 1 deadline and escalated to Level 2. Action deadline: ${newDeadline.toISOString()}`,
              trx,
            });
          }

          escalatedCount++;
          escalatedGrievanceIds.push(grievance.id);
        } else if (currentLevel === 2) {
          // Escalating from Level 2 to Level 3
          const nextLevel = 3;
          const newDeadline = addWorkingDays(now, 5, holidays);

          const insertedEsc = await trx('escalations')
            .insert({
              grievance_id: grievance.id,
              from_level: 2,
              to_level: nextLevel,
              escalated_at: now,
              reason: 'L2 deadline passed without resolution',
            })
            .onConflict(['grievance_id', 'to_level'])
            .ignore()
            .returning('*');

          if (insertedEsc.length === 0) {
            duplicateRejections++;
            this.logger.warn(`Duplicate escalation rejected by DB constraint for grievance #${grievance.id} to level ${nextLevel}`);
            return;
          }

          await trx('grievances').where('id', grievance.id).update({
            level: nextLevel,
            l3_deadline: newDeadline,
            current_deadline: newDeadline,
            updated_at: now,
          });

          await this.auditService.log({
            entityType: 'grievance',
            entityId: grievance.id,
            action: 'escalation',
            oldValue: { level: 2, current_deadline: currentDeadline.toISOString() },
            newValue: { level: 3, current_deadline: newDeadline.toISOString() },
            timestamp: now,
            trx,
          });

          const recipientL3 = grievance.l3_acting_officer_id || grievance.l3_officer_id;
          if (recipientL3) {
            await this.notificationsService.create({
              recipientId: recipientL3,
              grievanceId: grievance.id,
              subject: `Escalated to Level 3: ${grievance.grv_number}`,
              body: `Grievance ${grievance.grv_number} has missed its Level 2 deadline and escalated to Chief Engineer (Level 3). Action deadline: ${newDeadline.toISOString()}`,
              trx,
            });
          }

          escalatedCount++;
          escalatedGrievanceIds.push(grievance.id);
        } else if (currentLevel === 3) {
          // After L3 deadline expires -> mark Breached!
          await trx('grievances').where('id', grievance.id).update({
            status: 'Breached',
            breached_at: now,
            updated_at: now,
          });

          await this.auditService.log({
            entityType: 'grievance',
            entityId: grievance.id,
            action: 'breached',
            oldValue: { status: grievance.status, level: 3 },
            newValue: { status: 'Breached', breached_at: now.toISOString() },
            timestamp: now,
            trx,
          });

          await this.notificationsService.create({
            recipientId: grievance.submitted_by,
            grievanceId: grievance.id,
            subject: `SLA Breached: ${grievance.grv_number}`,
            body: `Grievance ${grievance.grv_number} has breached the maximum SLA escalation hierarchy (Level 3 deadline expired). It has been marked Breached and flagged for executive intervention.`,
            trx,
          });

          breachedCount++;
        }
      });
    }

    return {
      escalatedCount,
      breachedCount,
      autoClosedCount,
      duplicateRejections,
      escalatedGrievanceIds,
    };
  }

  /**
   * S2: Escalation Simulator (Dry run - zero side effects!)
   */
  async simulate(targetTimeISO: string, grievanceId?: number | 'all') {
    const db = getDb();
    const targetTime = new Date(targetTimeISO);
    const holidays = await this.getHolidays();

    let query = db('grievances as g')
      .leftJoin('packages as p', 'g.package_id', 'p.id')
      .whereNotIn('g.status', ['Closed', 'Breached', 'Resolved', 'AwaitingContractor'])
      .where('g.current_deadline', '<', targetTime)
      .select('g.*', 'p.code as package_code');

    if (grievanceId && grievanceId !== 'all') {
      query = query.where('g.id', Number(grievanceId));
    }

    const rows = await query;
    const actions: any[] = [];

    for (const g of rows) {
      if (g.level === 1) {
        const nextDeadline = addWorkingDays(targetTime, 5, holidays);
        actions.push({
          grievance_id: g.id,
          grv_number: g.grv_number,
          subject: g.subject,
          current_level: 1,
          simulated_action: 'escalate_to_level_2',
          next_level: 2,
          current_deadline: g.current_deadline,
          simulated_new_deadline: nextDeadline.toISOString(),
          officer_to_notify_id: g.l2_acting_officer_id || g.l2_officer_id,
        });
      } else if (g.level === 2) {
        const nextDeadline = addWorkingDays(targetTime, 5, holidays);
        actions.push({
          grievance_id: g.id,
          grv_number: g.grv_number,
          subject: g.subject,
          current_level: 2,
          simulated_action: 'escalate_to_level_3',
          next_level: 3,
          current_deadline: g.current_deadline,
          simulated_new_deadline: nextDeadline.toISOString(),
          officer_to_notify_id: g.l3_acting_officer_id || g.l3_officer_id,
        });
      } else if (g.level === 3) {
        actions.push({
          grievance_id: g.id,
          grv_number: g.grv_number,
          subject: g.subject,
          current_level: 3,
          simulated_action: 'mark_breached',
          next_level: 3,
          current_deadline: g.current_deadline,
          simulated_new_deadline: null,
          officer_to_notify_id: g.submitted_by,
        });
      }
    }

    return {
      simulation_time: targetTime.toISOString(),
      candidates_count: rows.length,
      simulated_actions: actions,
    };
  }
}
