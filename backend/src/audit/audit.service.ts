import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import { Knex } from 'knex';
import { getDb } from '../db';
import { ClockService } from '../clock/clock.service';

export interface AuditLogEntry {
  id: number;
  entity_type: string;
  entity_id: number | null;
  action: string;
  old_value: any;
  new_value: any;
  performed_by: number | null;
  performed_at: Date;
  is_internal: boolean;
  prev_hash: string;
  row_hash: string;
  performer_name?: string;
  performer_role?: string;
}

export function canonicalJson(val: any): string {
  if (val === null || val === undefined) return '';
  const obj = typeof val === 'string' ? JSON.parse(val) : val;
  if (obj === null || obj === undefined) return '';
  const sortRecursive = (v: any): any => {
    if (Array.isArray(v)) return v.map(sortRecursive);
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      const sorted: Record<string, any> = {};
      for (const k of Object.keys(v).sort()) {
        if (v[k] !== undefined) sorted[k] = sortRecursive(v[k]);
      }
      return sorted;
    }
    return v;
  };
  return JSON.stringify(sortRecursive(obj));
}

export function computeAuditHash(
  prevHash: string,
  entityType: string,
  entityId: number | null,
  action: string,
  oldVal: any,
  newVal: any,
  performedBy: number | null,
  performedAt: Date,
): string {
  const oldStr = canonicalJson(oldVal);
  const newStr = canonicalJson(newVal);
  const payload = `${prevHash}|${entityType}|${entityId || ''}|${action}|${oldStr}|${newStr}|${performedBy || ''}|${new Date(performedAt).toISOString()}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

@Injectable()
export class AuditService {
  constructor(private readonly clockService: ClockService) {}

  /**
   * Log an action to append-only audit_logs table with SHA-256 hash chaining (S5).
   */
  async log(params: {
    entityType: string;
    entityId: number | null;
    action: string;
    oldValue?: any;
    newValue?: any;
    performedBy?: number | null;
    isInternal?: boolean;
    timestamp?: Date;
    trx?: Knex.Transaction;
  }): Promise<AuditLogEntry> {
    const db = getDb();
    const performedAt = params.timestamp || (await this.clockService.now());

    const execute = async (conn: Knex | Knex.Transaction) => {
      // Serialize hash-chain appends so concurrent transactions never fork prev_hash
      await conn.raw('SELECT pg_advisory_xact_lock(987654321)');

      const lastRow = await conn('audit_logs').orderBy('id', 'desc').first();
      const prevHash = lastRow && lastRow.row_hash
        ? lastRow.row_hash
        : '0000000000000000000000000000000000000000000000000000000000000000';

      const rowHash = computeAuditHash(
        prevHash,
        params.entityType,
        params.entityId,
        params.action,
        params.oldValue,
        params.newValue,
        params.performedBy || null,
        performedAt,
      );

      const oldJson = params.oldValue !== undefined && params.oldValue !== null
        ? (typeof params.oldValue === 'string' ? params.oldValue : JSON.stringify(params.oldValue))
        : null;
      const newJson = params.newValue !== undefined && params.newValue !== null
        ? (typeof params.newValue === 'string' ? params.newValue : JSON.stringify(params.newValue))
        : null;

      const [inserted] = await conn('audit_logs')
        .insert({
          entity_type: params.entityType,
          entity_id: params.entityId,
          action: params.action,
          old_value: oldJson,
          new_value: newJson,
          performed_by: params.performedBy || null,
          performed_at: performedAt,
          is_internal: params.isInternal || false,
          prev_hash: prevHash,
          row_hash: rowHash,
        })
        .returning('*');

      return inserted;
    };

    if (params.trx) {
      return execute(params.trx);
    }
    return db.transaction(execute);
  }

  /**
   * Tamper-evident audit chain integrity verification (S5).
   * Recomputes every row's hash using prev_hash and content.
   * Reports valid: true or pinpoints the exact first broken row id.
   */
  async verifyChain(): Promise<{ valid: boolean; totalRows: number; brokenRowId?: number; reason?: string }> {
    const db = getDb();
    const rows = await db('audit_logs').orderBy('id', 'asc');

    let expectedPrevHash = '0000000000000000000000000000000000000000000000000000000000000000';

    for (const row of rows) {
      if (row.prev_hash !== expectedPrevHash) {
        return {
          valid: false,
          totalRows: rows.length,
          brokenRowId: row.id,
          reason: `Previous hash mismatch on row #${row.id}: expected ${expectedPrevHash}, found ${row.prev_hash}`,
        };
      }

      const performedAt = new Date(row.performed_at);
      const computedHash = computeAuditHash(
        row.prev_hash,
        row.entity_type,
        row.entity_id,
        row.action,
        row.old_value,
        row.new_value,
        row.performed_by,
        performedAt,
      );

      if (computedHash !== row.row_hash) {
        return {
          valid: false,
          totalRows: rows.length,
          brokenRowId: row.id,
          reason: `Content hash mismatch on row #${row.id}: computed ${computedHash}, stored ${row.row_hash}`,
        };
      }

      expectedPrevHash = row.row_hash;
    }

    return { valid: true, totalRows: rows.length };
  }

  /**
   * Get audit records for a specific grievance.
   * Contractors never receive internal actions!
   */
  async getForGrievance(grievanceId: number, isContractor: boolean): Promise<AuditLogEntry[]> {
    const db = getDb();
    let query = db('audit_logs as a')
      .leftJoin('users as u', 'a.performed_by', 'u.id')
      .where('a.entity_type', 'grievance')
      .where('a.entity_id', grievanceId)
      .select('a.*', 'u.full_name as performer_name', 'u.role as performer_role')
      .orderBy('a.id', 'asc');

    if (isContractor) {
      query = query.where('a.is_internal', false);
    }

    return query;
  }

  /**
   * Full system audit trail (Admin only).
   */
  async getAll(limit = 100, offset = 0) {
    const db = getDb();
    const rows = await db('audit_logs as a')
      .leftJoin('users as u', 'a.performed_by', 'u.id')
      .select('a.*', 'u.full_name as performer_name', 'u.role as performer_role')
      .orderBy('a.id', 'desc')
      .limit(limit)
      .offset(offset);

    const countRes = await db('audit_logs').count('* as count').first();
    return {
      data: rows,
      total: parseInt(countRes?.count as string || '0', 10),
    };
  }
}
