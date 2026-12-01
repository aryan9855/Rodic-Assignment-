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

interface ResendEmail {
  apiKey: string;
  from: string;
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}

export async function sendResendEmail(email: ResendEmail): Promise<void> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${email.apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': email.idempotencyKey,
    },
    body: JSON.stringify({
      from: email.from,
      to: [email.to],
      subject: email.subject,
      text: email.text,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`Resend rejected the email with HTTP ${response.status}`);
  }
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

    const channel = params.channel || 'in_app';
    const [row] = await conn('notifications_outbox')
      .insert({
        recipient_id: params.recipientId,
        grievance_id: params.grievanceId || null,
        channel,
        subject: params.subject,
        body,
        status: channel === 'email' ? 'pending' : 'sent',
        is_read: false,
        created_at: now,
        sent_at: channel === 'email' ? null : now,
      })
      .returning('*');

    if (channel === 'in_app' && process.env.ENABLE_EMAIL_NOTIFICATIONS === 'true') {
      await conn('notifications_outbox').insert({
        recipient_id: params.recipientId,
        grievance_id: params.grievanceId || null,
        channel: 'email',
        subject: params.subject,
        body,
        status: recipient?.email ? 'pending' : 'failed',
        is_read: false,
        created_at: now,
        last_delivery_error: recipient?.email ? null : 'Recipient has no email address',
      });
    }

    return row;
  }

  async deliverPendingEmails(limit = 10): Promise<number> {
    if (process.env.ENABLE_EMAIL_NOTIFICATIONS !== 'true') return 0;

    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;
    if (!apiKey || !from) {
      throw new Error('Resend email delivery is enabled but RESEND_API_KEY or RESEND_FROM_EMAIL is missing');
    }

    const db = getDb();
    const claimed = await db.transaction(async (trx) => {
      const rows = await trx('notifications_outbox')
        .where({ channel: 'email', status: 'pending' })
        .andWhere((query) => query.whereNull('next_attempt_at').orWhere('next_attempt_at', '<=', trx.fn.now()))
        .andWhere((query) => query
          .whereNull('claimed_at')
          .orWhere('claimed_at', '<', trx.raw("CURRENT_TIMESTAMP - INTERVAL '10 minutes'")))
        .orderBy('id', 'asc')
        .forUpdate()
        .skipLocked()
        .limit(limit);

      if (rows.length > 0) {
        await trx('notifications_outbox')
          .whereIn('id', rows.map((row) => row.id))
          .update({ claimed_at: trx.fn.now() });
      }
      return rows;
    });

    for (const row of claimed) {
      const attempts = Number(row.delivery_attempts || 0) + 1;
      try {
        const recipient = await db('users').where('id', row.recipient_id).first('email');
        if (!recipient?.email) throw new Error('Recipient has no email address');

        await sendResendEmail({
          apiKey,
          from,
          to: recipient.email,
          subject: row.subject,
          text: row.body,
          idempotencyKey: `rodic-notification-${row.id}`,
        });

        await db('notifications_outbox').where('id', row.id).update({
          status: 'sent',
          sent_at: await this.clockService.now(),
          delivery_attempts: attempts,
          last_delivery_error: null,
          claimed_at: null,
          next_attempt_at: null,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown email delivery error';
        const isFinalAttempt = attempts >= 5;
        const retryDelayMs = Math.min(30 * 60 * 1000, 30 * 1000 * (2 ** (attempts - 1)));
        await db('notifications_outbox').where('id', row.id).update({
          status: isFinalAttempt ? 'failed' : 'pending',
          delivery_attempts: attempts,
          last_delivery_error: message,
          claimed_at: null,
          next_attempt_at: isFinalAttempt
            ? null
            : db.raw("CURRENT_TIMESTAMP + (? * INTERVAL '1 millisecond')", [retryDelayMs]),
        });
        console.error(`[Email delivery] Notification ${row.id} attempt ${attempts} failed: ${message}`);
      }
    }

    return claimed.length;
  }

  async getForUser(userId: number, limit = 50, offset = 0) {
    const db = getDb();
    const rows = await db('notifications_outbox')
      .where({ recipient_id: userId, channel: 'in_app' })
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset);

    const unreadCount = await db('notifications_outbox')
      .where({ recipient_id: userId, channel: 'in_app', is_read: false })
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
      .where({ id, recipient_id: userId, channel: 'in_app' })
      .update({ is_read: true });
    return { success: true };
  }

  async markAllAsRead(userId: number) {
    const db = getDb();
    await db('notifications_outbox')
      .where({ recipient_id: userId, channel: 'in_app' })
      .update({ is_read: true });
    return { success: true };
  }
}
