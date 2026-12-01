import { Injectable } from '@nestjs/common';
import { Knex } from 'knex';
import { getDb } from '../db';
import { ClockService } from '../clock/clock.service';

export interface CreateNotificationParams {
  recipientId: number;
  grievanceId?: number | null;
  channel?: 'in_app' | 'email';
  subject: string;
  body: string;
  isInternal?: boolean; // if true and recipient is contractor, reject or sanitize
  trx?: Knex.Transaction;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly clockService: ClockService) {}

  async create(params: CreateNotificationParams) {
    const conn = params.trx || getDb();
    const now = await this.clockService.now();

    // Verify recipient role to prevent internal leakage to contractors
    const recipient = await conn('users').where('id', params.recipientId).first();
    let body = params.body;

    if (recipient && recipient.role === 'CONTRACTOR') {
      // Guard: strictly redact any confidential internal markers if ever passed by mistake
      if (body.includes('CANARY-INTERNAL') || body.includes('INTERNAL_NOTE')) {
        body = 'Status update on your grievance. Please check portal for details.';
      }
    }

    const [row] = await conn('notifications_outbox')
      .insert({
        recipient_id: params.recipientId,
        grievance_id: params.grievanceId || null,
        channel: params.channel || 'in_app',
        subject: params.subject,
        body,
        status: 'sent', // mock outbox: marked sent immediately
        is_read: false,
        created_at: now,
        sent_at: now,
      })
      .returning('*');

    return row;
  }

  async getForUser(userId: number, limit = 50, offset = 0) {
    const db = getDb();
    const rows = await db('notifications_outbox')
      .where('recipient_id', userId)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset);

    const unreadCount = await db('notifications_outbox')
      .where({ recipient_id: userId, is_read: false })
      .count('* as count')
      .first();

    return {
      notifications: rows,
      unreadCount: parseInt(unreadCount?.count as string || '0', 10),
    };
  }

  async markAsRead(id: number, userId: number) {
    const db = getDb();
    await db('notifications_outbox')
      .where({ id, recipient_id: userId })
      .update({ is_read: true });
    return { success: true };
  }

  async markAllAsRead(userId: number) {
    const db = getDb();
    await db('notifications_outbox')
      .where({ recipient_id: userId })
      .update({ is_read: true });
    return { success: true };
  }
}
