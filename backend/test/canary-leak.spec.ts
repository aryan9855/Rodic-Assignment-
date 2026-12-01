import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { GrievancesService } from '../src/grievances/grievances.service';
import { AuditService } from '../src/audit/audit.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { EvidenceService } from '../src/evidence/evidence.service';
import { getDb } from '../src/db';
import { AuthUser } from '../src/auth/auth.service';

describe('S4: Leak-Proof Guard + Canary Scan', () => {
  let module: TestingModule;
  let grievancesService: GrievancesService;
  let auditService: AuditService;
  let evidenceService: EvidenceService;

  const CANARY = 'CANARY-INTERNAL-xyz';

  let contractorRoadCo: AuthUser;
  let contractorBuildFast: AuthUser;
  let testGrievanceId: number;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    grievancesService = module.get(GrievancesService);
    auditService = module.get(AuditService);
    evidenceService = module.get(EvidenceService);

    const db = getDb();

    // Fetch test users
    const roadUser = await db('users').where('email', 'contractor1@roadco.in').first();
    const buildUser = await db('users').where('email', 'contractor2@buildfast.in').first();

    contractorRoadCo = {
      id: roadUser.id,
      email: roadUser.email,
      role: 'CONTRACTOR',
      company_id: roadUser.company_id,
      full_name: roadUser.full_name,
    };

    contractorBuildFast = {
      id: buildUser.id,
      email: buildUser.email,
      role: 'CONTRACTOR',
      company_id: buildUser.company_id,
      full_name: buildUser.full_name,
    };

    const l1Officer = await db('users').where('email', 'l1a@rodic.in').first();

    // Plant canary in internal_notes
    const grv = await db('grievances').where('company_id', contractorRoadCo.company_id).first();
    testGrievanceId = grv.id;

    await db('internal_notes').insert({
      grievance_id: testGrievanceId,
      content: `HIGHLY CONFIDENTIAL INTERNAL MEMO: ${CANARY} containing secret calculations`,
      author_id: l1Officer.id,
    });

    // Plant canary in internal audit log
    await auditService.log({
      entityType: 'grievance',
      entityId: testGrievanceId,
      action: 'internal_investigation',
      oldValue: null,
      newValue: { confidential_note: CANARY },
      performedBy: l1Officer.id,
      isInternal: true,
    });
  });

  afterAll(async () => {
    await module.close();
    await getDb().destroy();
  });

  it('contractor cannot access internal notes endpoint (returns 404)', async () => {
    await expect(
      grievancesService.getInternalNotes(testGrievanceId, contractorRoadCo),
    ).rejects.toThrow();
  });

  it('contractor grievance detail view strictly strips internal notes and data (never contains CANARY)', async () => {
    const details = await grievancesService.findOne(testGrievanceId, contractorRoadCo);
    const jsonStr = JSON.stringify(details);
    expect(jsonStr).not.toContain(CANARY);
    expect(details.internal_notes).toBeUndefined();
  });

  it('contractor grievance list strictly strips internal notes and data', async () => {
    const list = await grievancesService.findAll(contractorRoadCo);
    const jsonStr = JSON.stringify(list);
    expect(jsonStr).not.toContain(CANARY);
  });

  it('contractor audit view strictly excludes internal actions (never contains CANARY)', async () => {
    const logs = await auditService.getForGrievance(testGrievanceId, true);
    const jsonStr = JSON.stringify(logs);
    expect(jsonStr).not.toContain(CANARY);
    const hasInternal = logs.some((l) => l.is_internal === true);
    expect(hasInternal).toBe(false);
  });

  it('evidence pack PDF export for contractor contains ZERO canary data', async () => {
    const pdfBuffer = await evidenceService.generateEvidencePack(testGrievanceId, contractorRoadCo);
    const pdfString = pdfBuffer.toString();
    expect(pdfString).not.toContain(CANARY);
  });

  it('contractor attempting to access another company grievance ID receives 404', async () => {
    // contractorBuildFast attempts to request RoadCo's grievance
    await expect(
      grievancesService.findOne(testGrievanceId, contractorBuildFast),
    ).rejects.toThrow();
  });
});
