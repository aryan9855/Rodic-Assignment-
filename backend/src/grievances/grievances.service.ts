import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { getDb } from '../db';
import { ClockService } from '../clock/clock.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AttachmentUpload, deleteAttachment, storeAttachment } from '../storage/attachment-storage';
import {
  addWorkingDays,
  workingDaysBetween,
  workingHoursBetween,
  effectiveStart,
  explainDeadline,
  PauseRecord,
  toISTDateString,
} from '../working-day/calculator';
import { AuthUser } from '../auth/auth.service';

export interface CreateGrievanceDto {
  package_id: number;
  category_id: number;
  subject: string;
  description: string;
  amount_inr?: number | null;
  reference_number?: string;
  force?: boolean; // bypass duplicate warning
  linked_grievance_id?: number | null;
}

// Server-side State Transition Table: from -> allowed target states -> allowed roles
export const ALLOWED_TRANSITIONS: Record<string, Record<string, string[]>> = {
  Submitted: {
    Acknowledged: ['OFFICER_L1', 'OFFICER_L2', 'OFFICER_L3', 'ADMIN'],
  },
  Acknowledged: {
    UnderReview: ['OFFICER_L1', 'OFFICER_L2', 'OFFICER_L3', 'ADMIN'],
  },
  UnderReview: {
    AwaitingContractor: ['OFFICER_L1', 'OFFICER_L2', 'OFFICER_L3', 'ADMIN'],
    Resolved: ['OFFICER_L1', 'OFFICER_L2', 'OFFICER_L3', 'ADMIN'],
  },
  AwaitingContractor: {
    UnderReview: ['CONTRACTOR', 'ADMIN'],
  },
  Resolved: {
    Closed: ['CONTRACTOR', 'ADMIN'],
    Reopened: ['CONTRACTOR', 'ADMIN'],
  },
  Reopened: {
    Acknowledged: ['OFFICER_L1', 'OFFICER_L2', 'OFFICER_L3', 'ADMIN'],
    UnderReview: ['OFFICER_L1', 'OFFICER_L2', 'OFFICER_L3', 'ADMIN'],
  },
};

@Injectable()
export class GrievancesService {
  constructor(
    private readonly clockService: ClockService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Helper: fetch all holiday ISO strings and map of date -> name
   */
  async getHolidays(): Promise<{ list: string[]; map: Record<string, string> }> {
    const db = getDb();
    const rows = await db('holidays').select('date', 'name');
    const list: string[] = [];
    const map: Record<string, string> = {};
    for (const r of rows) {
      const dStr = r.date instanceof Date ? toISTDateString(r.date) : String(r.date).slice(0, 10);
      list.push(dStr);
      map[dStr] = r.name;
    }
    return { list, map };
  }

  /**
   * Variant D: check if an officer is on leave and find acting alternate (with fallback chain)
   */
  async resolveOfficerWithLeave(initialOfficerId: number, dateToCheck: Date): Promise<{ officerId: number; actingOfficerId: number | null }> {
    const db = getDb();
    const dateStr = toISTDateString(dateToCheck);

    let currentOfficerId = initialOfficerId;
    let actingOfficerId: number | null = null;
    const visited = new Set<number>();

    while (!visited.has(currentOfficerId)) {
      visited.add(currentOfficerId);
      const leave = await db('leave_records')
        .where('officer_id', currentOfficerId)
        .where('from_date', '<=', dateStr)
        .where('to_date', '>=', dateStr)
        .first();

      if (leave && leave.alternate_officer_id) {
        actingOfficerId = leave.alternate_officer_id;
        currentOfficerId = leave.alternate_officer_id; // Check if alternate is also on leave (chain)
      } else {
        break;
      }
    }

    return {
      officerId: initialOfficerId,
      actingOfficerId: actingOfficerId !== initialOfficerId ? actingOfficerId : null,
    };
  }

  /**
   * Check for duplicate grievances (Requirement 7)
   * Trigram similarity >= 0.4 within same company, package, category in the last 30 days.
   */
  async findDuplicates(companyId: number, packageId: number, categoryId: number, subject: string, lookbackDays = 30) {
    const db = getDb();
    const now = await this.clockService.now();
    const cutoff = new Date(now.getTime() - lookbackDays * 24 * 60 * 60 * 1000);

    const matches = await db('grievances')
      .where('company_id', companyId)
      .where('package_id', packageId)
      .where('category_id', categoryId)
      .where('submitted_at', '>=', cutoff)
      .select('id', 'grv_number', 'subject', 'status', 'submitted_at', db.raw('similarity(subject, ?) as score', [subject]))
      .whereRaw('similarity(subject, ?) >= ?', [subject, 0.4])
      .orderBy('score', 'desc');

    return matches;
  }

  /**
   * Create a grievance
   */
  async create(dto: CreateGrievanceDto, user: AuthUser) {
    const db = getDb();
    const now = await this.clockService.now();
    const companyId = user.company_id;
    if (!companyId) {
      throw new BadRequestException('Contractor must belong to a company to raise grievances');
    }

    // 1. Duplicate check (unless force is true)
    if (!dto.force) {
      const duplicates = await this.findDuplicates(companyId, dto.package_id, dto.category_id, dto.subject);
      if (duplicates.length > 0) {
        return {
          duplicate_warning: true,
          message: 'Similar grievance(s) found from your company within the last 30 days',
          matches: duplicates,
        };
      }
    }

    // 2. Fetch routing rule (snapshot at creation time)
    const rule = await db('routing_rules')
      .where({ package_id: dto.package_id, category_id: dto.category_id })
      .where('effective_from', '<=', now)
      .where((qb) => qb.whereNull('effective_to').orWhere('effective_to', '>', now))
      .orderBy('effective_from', 'desc')
      .first();

    if (!rule) {
      throw new BadRequestException('No active routing rule found for this package and category');
    }

    const { list: holidays } = await this.getHolidays();
    const effectiveStartDate = effectiveStart(now, holidays);

    // 3. Variant D: Resolve officers considering leave
    const l1Resolution = await this.resolveOfficerWithLeave(rule.l1_officer_id, effectiveStartDate);
    const l2Resolution = await this.resolveOfficerWithLeave(rule.l2_officer_id, effectiveStartDate);
    const l3Resolution = await this.resolveOfficerWithLeave(rule.l3_officer_id, effectiveStartDate);

    // 4. Variant A: Amount > 25 Lakh skips L1 and starts directly at L2
    const amount = dto.amount_inr ? Number(dto.amount_inr) : 0;
    const skipL1 = amount > 2500000; // Exactly 25 Lakh stays at L1
    const skipL1Reason = skipL1 ? 'routed directly to L2: amount over 25 lakh' : null;
    const startingLevel = skipL1 ? 2 : 1;

    // 5. Calculate SLA deadlines
    let l1AckDeadline: Date | null = null;
    let l1ResolveDeadline: Date | null = null;
    let l2Deadline: Date | null = null;
    let l3Deadline: Date | null = null;
    let initialDeadline: Date;

    if (skipL1) {
      l2Deadline = addWorkingDays(effectiveStartDate, 5, holidays);
      initialDeadline = l2Deadline;
    } else {
      l1AckDeadline = addWorkingDays(effectiveStartDate, 2, holidays);
      l1ResolveDeadline = addWorkingDays(effectiveStartDate, 7, holidays);
      initialDeadline = l1ResolveDeadline;
    }

    // 6. Generate Grievance Number: GRV/{PKG}/{YEAR}/{SEQ}
    const pkg = await db('packages').where('id', dto.package_id).first();
    const pkgCode = pkg ? pkg.code : 'PKG';
    const year = now.getUTCFullYear();
    const countRes = await db('grievances').count('* as count').first();
    const seq = String(parseInt(countRes?.count as string || '0', 10) + 1).padStart(4, '0');
    const grvNumber = `GRV/${pkgCode}/${year}/${seq}`;

    // 7. Insert Grievance
    const [grievance] = await db('grievances')
      .insert({
        grv_number: grvNumber,
        company_id: companyId,
        package_id: dto.package_id,
        category_id: dto.category_id,
        subject: dto.subject,
        description: dto.description,
        amount_inr: dto.amount_inr || null,
        reference_number: dto.reference_number || null,
        status: 'Submitted',
        level: startingLevel,
        submitted_by: user.id,
        l1_officer_id: l1Resolution.officerId,
        l2_officer_id: l2Resolution.officerId,
        l3_officer_id: l3Resolution.officerId,
        l1_acting_officer_id: l1Resolution.actingOfficerId,
        l2_acting_officer_id: l2Resolution.actingOfficerId,
        l3_acting_officer_id: l3Resolution.actingOfficerId,
        submitted_at: now,
        effective_start: effectiveStartDate,
        l1_ack_deadline: l1AckDeadline,
        l1_resolve_deadline: l1ResolveDeadline,
        l2_deadline: l2Deadline,
        l3_deadline: l3Deadline,
        original_deadline: initialDeadline,
        current_deadline: initialDeadline,
        skip_l1: skipL1,
        skip_l1_reason: skipL1Reason,
        linked_grievance_id: dto.linked_grievance_id || null,
      })
      .returning('*');

    // 8. Audit log (captures Variant A and Variant D acting officer details)
    await this.auditService.log({
      entityType: 'grievance',
      entityId: grievance.id,
      action: skipL1 ? 'created_fast_tracked_l2' : 'created',
      oldValue: null,
      newValue: {
        grv_number: grvNumber,
        level: startingLevel,
        skip_l1: skipL1,
        skip_l1_reason: skipL1Reason,
        l1_officer_id: l1Resolution.officerId,
        l1_acting_officer_id: l1Resolution.actingOfficerId,
        l2_officer_id: l2Resolution.officerId,
        l2_acting_officer_id: l2Resolution.actingOfficerId,
        current_deadline: initialDeadline.toISOString(),
      },
      performedBy: user.id,
      isInternal: false,
    });

    // 9. Notifications
    await this.notificationsService.create({
      recipientId: user.id,
      grievanceId: grievance.id,
      subject: `Grievance Registered: ${grvNumber}`,
      body: `Your grievance "${dto.subject}" has been registered. Reference: ${grvNumber}. SLA resolution deadline: ${initialDeadline.toISOString()}`,
    });

    const assignedOfficerId = startingLevel === 1
      ? (l1Resolution.actingOfficerId || l1Resolution.officerId)
      : (l2Resolution.actingOfficerId || l2Resolution.officerId);

    if (assignedOfficerId) {
      await this.notificationsService.create({
        recipientId: assignedOfficerId,
        grievanceId: grievance.id,
        subject: `New Grievance Assigned: ${grvNumber}`,
        body: `Grievance ${grvNumber} has been assigned to you. Action deadline: ${initialDeadline.toISOString()}`,
      });
    }

    return this.findOne(grievance.id, user);
  }

  /**
   * Transition Grievance Status
   */
  async transitionStatus(id: number, newStatus: string, user: AuthUser, payload?: { resolution_reply?: string; comment?: string }) {
    const db = getDb();
    const now = await this.clockService.now();
    const grievance = await db('grievances').where('id', id).first();

    if (!grievance) {
      throw new NotFoundException(`Grievance #${id} not found`);
    }

    // Role boundary: Contractor can only update their own company's grievances
    if (user.role === 'CONTRACTOR' && grievance.company_id !== user.company_id) {
      throw new NotFoundException(`Grievance #${id} not found`);
    }

    const currentStatus = grievance.status;
    const allowed = ALLOWED_TRANSITIONS[currentStatus];

    if (!allowed || !allowed[newStatus]) {
      throw new BadRequestException(`Cannot transition grievance from "${currentStatus}" to "${newStatus}"`);
    }

    const allowedRoles = allowed[newStatus];
    if (!allowedRoles.includes(user.role)) {
      throw new ForbiddenException(`Role ${user.role} is not permitted to transition to "${newStatus}"`);
    }

    const { list: holidays } = await this.getHolidays();
    const updates: Record<string, any> = {
      status: newStatus,
      updated_at: now,
    };

    // 1. Acknowledged
    if (newStatus === 'Acknowledged') {
      updates.acknowledged_at = now;
    }

    // 2. AwaitingContractor (Clock Pause - Phase 4)
    if (newStatus === 'AwaitingContractor') {
      await db('pause_ledger').insert({
        grievance_id: grievance.id,
        paused_at: now,
        resumed_at: null,
      });
      if (payload?.comment) {
        await db('grievance_comments').insert({
          grievance_id: grievance.id,
          author_id: user.id,
          content: payload.comment,
          is_internal: false,
          comment_type: 'info_request',
          created_at: now,
        });
      }
    }

    // 3. Resumed by Contractor reply (AwaitingContractor -> UnderReview)
    if (currentStatus === 'AwaitingContractor' && newStatus === 'UnderReview') {
      if (payload?.comment) {
        await db('grievance_comments').insert({
          grievance_id: grievance.id,
          author_id: user.id,
          content: payload.comment,
          is_internal: false,
          comment_type: 'info_reply',
          created_at: now,
        });
      }

      const activePause = await db('pause_ledger')
        .where('grievance_id', grievance.id)
        .whereNull('resumed_at')
        .orderBy('id', 'desc')
        .first();

      if (activePause) {
        const pausedAt = new Date(activePause.paused_at);
        const workingDaysPaused = workingDaysBetween(pausedAt, now, holidays);
        const workingHoursPaused = workingHoursBetween(pausedAt, now, holidays);

        await db('pause_ledger').where('id', activePause.id).update({
          resumed_at: now,
          working_days_paused: workingDaysPaused,
          working_hours_paused: workingHoursPaused,
        });

        const oldDeadline = new Date(grievance.current_deadline);
        const newDeadline = addWorkingDays(oldDeadline, workingDaysPaused, holidays);
        updates.current_deadline = newDeadline;

        await this.auditService.log({
          entityType: 'grievance',
          entityId: grievance.id,
          action: 'clock_resumed',
          oldValue: { current_deadline: oldDeadline.toISOString(), paused_at: pausedAt.toISOString() },
          newValue: { current_deadline: newDeadline.toISOString(), working_days_paused: workingDaysPaused },
          performedBy: user.id,
          isInternal: false,
        });
      }
    }

    // 4. Resolved
    if (newStatus === 'Resolved') {
      if (!payload?.resolution_reply) {
        throw new BadRequestException('A resolution reply is required to resolve a grievance');
      }
      updates.resolved_at = now;
      updates.resolved_by = user.id;
      updates.resolution_reply = payload.resolution_reply;

      await db('grievance_comments').insert({
        grievance_id: grievance.id,
        author_id: user.id,
        content: payload.resolution_reply,
        is_internal: false,
        comment_type: 'resolution_reply',
        created_at: now,
      });
    }

    // 5. Closed
    if (newStatus === 'Closed') {
      updates.closed_at = now;
    }

    // 6. Reopened (Variant C + 10-day reopen window)
    if (newStatus === 'Reopened') {
      if (grievance.resolved_at) {
        const daysSinceResolved = workingDaysBetween(new Date(grievance.resolved_at), now, holidays);
        if (daysSinceResolved > 10) {
          throw new BadRequestException('Reopen window of 10 working days after resolution has expired.');
        }
      }

      const reopenCount = grievance.reopen_count || 0;

      if (reopenCount >= 2) {
        throw new BadRequestException('Reopen limit reached. Grievance has already been disputed twice.');
      } else if (reopenCount === 1) {
        // Variant C: Second dispute goes straight to L3 with 3 working-day deadline!
        updates.level = 3;
        updates.status = 'UnderReview';
        updates.reopen_count = 2;
        const newL3Deadline = addWorkingDays(now, 3, holidays);
        updates.l3_deadline = newL3Deadline;
        updates.current_deadline = newL3Deadline;

        await this.auditService.log({
          entityType: 'grievance',
          entityId: grievance.id,
          action: 'second_dispute_escalated_l3',
          oldValue: { level: grievance.level, reopen_count: 1 },
          newValue: { level: 3, reopen_count: 2, current_deadline: newL3Deadline.toISOString() },
          performedBy: user.id,
          isInternal: false,
        });
      } else {
        updates.reopen_count = 1;
        updates.status = 'UnderReview';
        updates.resolved_at = null;
        updates.resolution_reply = null;
      }

      if (payload?.comment) {
        await db('grievance_comments').insert({
          grievance_id: grievance.id,
          author_id: user.id,
          content: `Dispute reason: ${payload.comment}`,
          is_internal: false,
          comment_type: 'note',
          created_at: now,
        });
      }
    }

    const [updated] = await db('grievances').where('id', id).update(updates).returning('*');

    // Audit log
    await this.auditService.log({
      entityType: 'grievance',
      entityId: grievance.id,
      action: 'status_change',
      oldValue: { status: currentStatus },
      newValue: { status: updated.status, current_deadline: updated.current_deadline },
      performedBy: user.id,
      isInternal: false,
    });

    // Notification
    const recipientId = user.role === 'CONTRACTOR'
      ? (updated.level === 1
          ? (updated.l1_acting_officer_id || updated.l1_officer_id)
          : updated.level === 2
            ? (updated.l2_acting_officer_id || updated.l2_officer_id)
            : (updated.l3_acting_officer_id || updated.l3_officer_id))
      : updated.submitted_by;

    if (recipientId) {
      await this.notificationsService.create({
        recipientId,
        grievanceId: updated.id,
        subject: `Status Update: ${updated.grv_number} -> ${updated.status}`,
        body: `Grievance ${updated.grv_number} transitioned to status "${updated.status}".`,
      });
    }

    return this.findOne(updated.id, user);
  }

  /**
   * Public Attachments (Contractor & Officer)
   */
  async addAttachment(grievanceId: number, file: AttachmentUpload, user: AuthUser) {
    const db = getDb();
    const grievance = await db('grievances').where('id', grievanceId).first();
    if (!grievance) throw new NotFoundException(`Grievance #${grievanceId} not found`);
    if (user.role === 'CONTRACTOR' && grievance.company_id !== user.company_id) {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }

    const now = await this.clockService.now();
    const filename = await storeAttachment(file, false);
    let att: any;
    try {
      [att] = await db('attachments').insert({
        grievance_id: grievanceId,
        filename,
        original_name: file.originalname,
        mime_type: file.mimetype,
        size_bytes: file.size,
        is_internal: false,
        uploaded_by: user.id,
        created_at: now,
      })
      .returning('*');
    } catch (error) {
      await deleteAttachment(filename);
      throw error;
    }

    await this.auditService.log({
      entityType: 'grievance',
      entityId: grievanceId,
      action: 'attachment_added',
      oldValue: null,
      newValue: { attachment_id: att.id, original_name: file.originalname },
      performedBy: user.id,
      isInternal: false,
    });

    return att;
  }

  async getPublicAttachment(grievanceId: number, attachmentId: number, user: AuthUser) {
    const db = getDb();
    const grievance = await db('grievances').where('id', grievanceId).first();
    if (!grievance) throw new NotFoundException(`Grievance #${grievanceId} not found`);
    if (user.role === 'CONTRACTOR' && grievance.company_id !== user.company_id) {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }
    const att = await db('attachments').where({ id: attachmentId, grievance_id: grievanceId, is_internal: false }).first();
    if (!att) throw new NotFoundException(`Attachment #${attachmentId} not found`);
    return att;
  }

  /**
   * Internal Attachments (separate table, strictly 404 for Contractor)
   */
  async addInternalAttachment(grievanceId: number, file: AttachmentUpload, user: AuthUser) {
    if (user.role === 'CONTRACTOR') {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }
    const db = getDb();
    const grievance = await db('grievances').where('id', grievanceId).first();
    if (!grievance) throw new NotFoundException(`Grievance #${grievanceId} not found`);

    const now = await this.clockService.now();
    const filename = await storeAttachment(file, true);
    let att: any;
    try {
      [att] = await db('internal_attachments').insert({
        grievance_id: grievanceId,
        filename,
        original_name: file.originalname,
        mime_type: file.mimetype,
        size_bytes: file.size,
        uploaded_by: user.id,
        created_at: now,
      })
      .returning('*');
    } catch (error) {
      await deleteAttachment(filename);
      throw error;
    }

    await this.auditService.log({
      entityType: 'internal_attachment',
      entityId: grievanceId,
      action: 'internal_attachment_added',
      oldValue: null,
      newValue: { internal_attachment_id: att.id },
      performedBy: user.id,
      isInternal: true,
    });

    return att;
  }

  async getInternalAttachments(grievanceId: number, user: AuthUser) {
    if (user.role === 'CONTRACTOR') {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }
    return getDb()('internal_attachments as ia')
      .leftJoin('users as u', 'ia.uploaded_by', 'u.id')
      .where('ia.grievance_id', grievanceId)
      .select('ia.*', 'u.full_name as uploader_name')
      .orderBy('ia.created_at', 'asc');
  }

  async getInternalAttachmentById(attachmentId: number, user: AuthUser) {
    if (user.role === 'CONTRACTOR') {
      throw new NotFoundException(`Attachment #${attachmentId} not found`);
    }
    const att = await getDb()('internal_attachments').where('id', attachmentId).first();
    if (!att) throw new NotFoundException(`Attachment #${attachmentId} not found`);
    return att;
  }

  /**
   * Internal Notes (OFFICER and ADMIN only, strictly 404 for Contractor)
   */
  async addInternalNote(grievanceId: number, content: string, user: AuthUser) {
    const db = getDb();
    if (user.role === 'CONTRACTOR') {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }

    const grievance = await db('grievances').where('id', grievanceId).first();
    if (!grievance) {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }

    const now = await this.clockService.now();
    const [note] = await db('internal_notes')
      .insert({
        grievance_id: grievanceId,
        content,
        author_id: user.id,
        created_at: now,
      })
      .returning('*');

    await this.auditService.log({
      entityType: 'internal_note',
      entityId: grievanceId,
      action: 'note_added',
      oldValue: null,
      newValue: { note_id: note.id },
      performedBy: user.id,
      isInternal: true,
    });

    return note;
  }

  async getInternalNotes(grievanceId: number, user: AuthUser) {
    if (user.role === 'CONTRACTOR') {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }
    const db = getDb();
    return db('internal_notes as n')
      .leftJoin('users as u', 'n.author_id', 'u.id')
      .where('n.grievance_id', grievanceId)
      .select('n.*', 'u.full_name as author_name', 'u.role as author_role')
      .orderBy('n.created_at', 'asc');
  }

  async getInternalNoteById(noteId: number, user: AuthUser) {
    if (user.role === 'CONTRACTOR') {
      throw new NotFoundException(`Note #${noteId} not found`);
    }
    const note = await getDb()('internal_notes').where('id', noteId).first();
    if (!note) throw new NotFoundException(`Note #${noteId} not found`);
    return note;
  }

  /**
   * S1: Deadline Explainer
   */
  async getDeadlineExplainer(grievanceId: number, user: AuthUser) {
    const db = getDb();
    const grievance = await db('grievances').where('id', grievanceId).first();
    if (!grievance) {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }
    if (user.role === 'CONTRACTOR' && grievance.company_id !== user.company_id) {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }

    const { list: holidays, map: holidayNames } = await this.getHolidays();
    const pauseRows = await db('pause_ledger')
      .where('grievance_id', grievanceId)
      .orderBy('paused_at', 'asc');

    const pauses: PauseRecord[] = pauseRows.map((r) => ({
      paused_at: new Date(r.paused_at),
      resumed_at: r.resumed_at ? new Date(r.resumed_at) : null,
    }));

    const effectiveStartDate = new Date(grievance.effective_start);
    const currentDeadline = new Date(grievance.current_deadline);
    const originalDeadline = new Date(grievance.original_deadline);

    const days = explainDeadline(effectiveStartDate, currentDeadline, holidays, holidayNames, pauses);

    return {
      grievance_id: grievance.id,
      grv_number: grievance.grv_number,
      effective_start: effectiveStartDate.toISOString(),
      original_deadline: originalDeadline.toISOString(),
      current_deadline: currentDeadline.toISOString(),
      pauses,
      days,
    };
  }

  /**
   * S6: Time-machine replay
   */
  async asOnReplay(grievanceId: number, timestampISO: string, user: AuthUser) {
    const db = getDb();
    const grievance = await db('grievances').where('id', grievanceId).first();
    if (!grievance) {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }
    if (user.role === 'CONTRACTOR' && grievance.company_id !== user.company_id) {
      throw new NotFoundException(`Grievance #${grievanceId} not found`);
    }

    const targetTime = new Date(timestampISO);
    const logs = await this.auditService.getForGrievance(grievanceId, user.role === 'CONTRACTOR');
    const logsUpToTarget = logs.filter((l) => new Date(l.performed_at) <= targetTime);

    let state = {
      status: 'Submitted',
      level: grievance.skip_l1 ? 2 : 1,
      current_deadline: grievance.original_deadline,
      officer_in_charge: grievance.skip_l1 ? grievance.l2_officer_id : grievance.l1_officer_id,
    };

    for (const log of logsUpToTarget) {
      const nv = log.new_value ? (typeof log.new_value === 'string' ? JSON.parse(log.new_value) : log.new_value) : null;
      if (log.action === 'status_change' && nv) {
        if (nv.status) state.status = nv.status;
        if (nv.current_deadline) state.current_deadline = nv.current_deadline;
      } else if (log.action === 'clock_resumed' && nv) {
        if (nv.current_deadline) state.current_deadline = nv.current_deadline;
      } else if (log.action === 'escalation' && nv) {
        if (nv.level) state.level = nv.level;
        if (nv.to_level) state.level = nv.to_level;
        if (nv.current_deadline) state.current_deadline = nv.current_deadline;
        state.officer_in_charge = state.level === 2 ? grievance.l2_officer_id : grievance.l3_officer_id;
      } else if (log.action === 'breached' && nv) {
        state.status = 'Breached';
      } else if (log.action === 'auto_closed_10_days') {
        state.status = 'Closed';
      }
    }

    return {
      as_on: targetTime.toISOString(),
      grievance_id: grievanceId,
      grv_number: grievance.grv_number,
      state,
    };
  }

  /**
   * Query layer: List grievances with role-based filtering, public-only search, and urgency sorting
   */
  async findAll(user: AuthUser, query?: { status?: string; package_id?: number; category_id?: number; search?: string; assigned_to_me?: boolean }) {
    const db = getDb();
    let q = db('grievances as g')
      .leftJoin('packages as p', 'g.package_id', 'p.id')
      .leftJoin('categories as c', 'g.category_id', 'c.id')
      .leftJoin('companies as comp', 'g.company_id', 'comp.id')
      .select(
        'g.*',
        'p.name as package_name',
        'p.code as package_code',
        'c.name as category_name',
        'comp.name as company_name',
      );

    if (user.role === 'CONTRACTOR') {
      q = q.where('g.company_id', user.company_id);
    }

    if (query?.assigned_to_me) {
      q = q.where((qb) =>
        qb
          .where('g.l1_officer_id', user.id)
          .orWhere('g.l2_officer_id', user.id)
          .orWhere('g.l3_officer_id', user.id)
          .orWhere('g.l1_acting_officer_id', user.id)
          .orWhere('g.l2_acting_officer_id', user.id)
          .orWhere('g.l3_acting_officer_id', user.id),
      );
    }

    if (query?.status) q = q.where('g.status', query.status);
    if (query?.package_id) q = q.where('g.package_id', query.package_id);
    if (query?.category_id) q = q.where('g.category_id', query.category_id);

    // Search strictly ONLY public columns (never joins internal_notes or internal_attachments)
    if (query?.search && query.search.trim()) {
      const term = `%${query.search.trim()}%`;
      q = q.where((qb) =>
        qb
          .where('g.grv_number', 'ilike', term)
          .orWhere('g.subject', 'ilike', term)
          .orWhere('g.description', 'ilike', term)
          .orWhere('g.reference_number', 'ilike', term),
      );
    }

    const rows = await q.orderBy('g.submitted_at', 'desc');
    const now = await this.clockService.now();
    const { list: holidays } = await this.getHolidays();

    const serialized = rows.map((r) => this.serialize(r, user, now, holidays));

    // For officers, sort inbox by SLA urgency (overdue -> due_within_1_day -> on_track -> paused -> closed)
    if (user.role !== 'CONTRACTOR') {
      const riskWeight: Record<string, number> = {
        overdue: 0,
        due_within_1_day: 1,
        on_track: 2,
        paused: 3,
        resolved: 4,
      };
      serialized.sort((a, b) => (riskWeight[a.sla_risk] ?? 5) - (riskWeight[b.sla_risk] ?? 5));
    }

    return serialized;
  }

  /**
   * Find single grievance by ID with strict role boundary
   */
  async findOne(id: number, user: AuthUser) {
    const db = getDb();
    const row = await db('grievances as g')
      .leftJoin('packages as p', 'g.package_id', 'p.id')
      .leftJoin('categories as c', 'g.category_id', 'c.id')
      .leftJoin('companies as comp', 'g.company_id', 'comp.id')
      .leftJoin('users as l1', 'g.l1_officer_id', 'l1.id')
      .leftJoin('users as l2', 'g.l2_officer_id', 'l2.id')
      .leftJoin('users as l3', 'g.l3_officer_id', 'l3.id')
      .leftJoin('users as l1a', 'g.l1_acting_officer_id', 'l1a.id')
      .leftJoin('users as l2a', 'g.l2_acting_officer_id', 'l2a.id')
      .leftJoin('users as l3a', 'g.l3_acting_officer_id', 'l3a.id')
      .where('g.id', id)
      .select(
        'g.*',
        'p.name as package_name',
        'p.code as package_code',
        'c.name as category_name',
        'comp.name as company_name',
        'l1.full_name as l1_officer_name',
        'l2.full_name as l2_officer_name',
        'l3.full_name as l3_officer_name',
        'l1a.full_name as l1_acting_officer_name',
        'l2a.full_name as l2_acting_officer_name',
        'l3a.full_name as l3_acting_officer_name',
      )
      .first();

    if (!row) {
      throw new NotFoundException(`Grievance #${id} not found`);
    }

    // Role boundary: A contractor sees ONLY their own company's grievances. ID guessing returns 404!
    if (user.role === 'CONTRACTOR' && row.company_id !== user.company_id) {
      throw new NotFoundException(`Grievance #${id} not found`);
    }

    const now = await this.clockService.now();
    const { list: holidays } = await this.getHolidays();
    const serialized = this.serialize(row, user, now, holidays);

    // Public comments only
    serialized.comments = await db('grievance_comments as gc')
      .leftJoin('users as u', 'gc.author_id', 'u.id')
      .where('gc.grievance_id', id)
      .where('gc.is_internal', false)
      .select('gc.*', 'u.full_name as author_name', 'u.role as author_role')
      .orderBy('gc.created_at', 'asc');

    // Public attachments only
    serialized.attachments = await db('attachments')
      .where('grievance_id', id)
      .where('is_internal', false)
      .orderBy('created_at', 'asc');

    // Pause ledger & escalations (public timeline info)
    serialized.pauses = await db('pause_ledger').where('grievance_id', id).orderBy('paused_at', 'asc');
    serialized.escalations = await db('escalations').where('grievance_id', id).orderBy('escalated_at', 'asc');

    return serialized;
  }

  /**
   * Role-aware Whitelist Serializer (Phase 6 & S4 Leak-Proof Guard)
   * Internal notes and internal attachments are never returned to contractors.
   */
  serialize(g: any, user: AuthUser, now?: Date, holidays: string[] = []) {
    const isContractor = user.role === 'CONTRACTOR';

    let slaRisk = 'on_track';
    let workingHoursLeft = 0;

    if (['Closed', 'Resolved'].includes(g.status)) {
      slaRisk = 'resolved';
    } else if (g.status === 'AwaitingContractor') {
      slaRisk = 'paused';
    } else if (g.status === 'Breached') {
      slaRisk = 'overdue';
    } else if (now && g.current_deadline) {
      const deadline = new Date(g.current_deadline);
      if (now > deadline) {
        slaRisk = 'overdue';
      } else {
        const daysLeft = workingDaysBetween(now, deadline, holidays);
        workingHoursLeft = Math.round(workingHoursBetween(now, deadline, holidays) * 100) / 100;
        if (daysLeft <= 1) {
          slaRisk = 'due_within_1_day';
        }
      }
    }

    const base: Record<string, any> = {
      id: g.id,
      grv_number: g.grv_number,
      company_id: g.company_id,
      company_name: g.company_name,
      package_id: g.package_id,
      package_name: g.package_name,
      package_code: g.package_code,
      category_id: g.category_id,
      category_name: g.category_name,
      subject: g.subject,
      description: g.description,
      amount_inr: g.amount_inr,
      reference_number: g.reference_number,
      status: g.status,
      level: g.level,
      submitted_at: g.submitted_at,
      effective_start: g.effective_start,
      l1_ack_deadline: g.l1_ack_deadline,
      l1_resolve_deadline: g.l1_resolve_deadline,
      original_deadline: g.original_deadline,
      current_deadline: g.current_deadline,
      acknowledged_at: g.acknowledged_at,
      resolved_at: g.resolved_at,
      closed_at: g.closed_at,
      breached_at: g.breached_at,
      resolution_reply: g.resolution_reply,
      reopen_count: g.reopen_count,
      skip_l1: g.skip_l1,
      skip_l1_reason: g.skip_l1_reason,
      linked_grievance_id: g.linked_grievance_id,
      sla_risk: slaRisk,
      working_hours_left: workingHoursLeft,
      l1_officer_name: g.l1_officer_name,
      l2_officer_name: g.l2_officer_name,
      l3_officer_name: g.l3_officer_name,
      l1_acting_officer_name: g.l1_acting_officer_name,
      l2_acting_officer_name: g.l2_acting_officer_name,
      l3_acting_officer_name: g.l3_acting_officer_name,
    };

    if (!isContractor) {
      base.l1_officer_id = g.l1_officer_id;
      base.l2_officer_id = g.l2_officer_id;
      base.l3_officer_id = g.l3_officer_id;
      base.l1_acting_officer_id = g.l1_acting_officer_id;
      base.l2_acting_officer_id = g.l2_acting_officer_id;
      base.l3_acting_officer_id = g.l3_acting_officer_id;
      base.l2_deadline = g.l2_deadline;
      base.l3_deadline = g.l3_deadline;
    }

    return base;
  }
}
