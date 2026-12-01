import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { AuditService } from '../src/audit/audit.service';
import { getDb } from '../src/db';

describe('S5: Tamper-Evident Audit Chain Integrity', () => {
  let module: TestingModule;
  let auditService: AuditService;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    auditService = module.get(AuditService);
  });

  afterAll(async () => {
    await module.close();
    await getDb().destroy();
  });

  it('validates integrity on un-tampered audit chain', async () => {
    const res = await auditService.verifyChain();
    expect(res.valid).toBe(true);
    expect(res.totalRows).toBeGreaterThan(0);
  });

  it('pinpoints the exact broken row when a row is tampered directly in DB', async () => {
    const db = getDb();
    const rowToTamper = await db('audit_logs').orderBy('id', 'desc').first();
    const originalAction = rowToTamper.action;

    try {
      await db.raw('ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_no_modify');
      await db('audit_logs')
        .where('id', rowToTamper.id)
        .update({ action: 'MALICIOUS_UNAUTHORIZED_OVERWRITE' });

      const verifyRes = await auditService.verifyChain();
      expect(verifyRes.valid).toBe(false);
      expect(verifyRes.brokenRowId).toBe(rowToTamper.id);
      expect(verifyRes.reason).toContain(`Content hash mismatch on row #${rowToTamper.id}`);
    } finally {
      await db('audit_logs').where('id', rowToTamper.id).update({ action: originalAction });
      await db.raw('ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_no_modify');
    }

    const restoredRes = await auditService.verifyChain();
    expect(restoredRes.valid).toBe(true);
  });
});
