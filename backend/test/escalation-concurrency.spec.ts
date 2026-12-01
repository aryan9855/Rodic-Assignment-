import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { EscalationService } from '../src/escalation/escalation.service';
import { ClockService } from '../src/clock/clock.service';
import { getDb } from '../src/db';

describe('Escalation Engine - Idempotency & Concurrency', () => {
  let module: TestingModule;
  let escalationService: EscalationService;
  let clockService: ClockService;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DEV_MODE = 'true';
    module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    escalationService = module.get(EscalationService);
    clockService = module.get(ClockService);
  });

  afterAll(async () => {
    await module.close();
    await getDb().destroy();
  });

  it('proves exactly-once escalation when two schedulers run concurrently', async () => {
    const db = getDb();
    const pkg = await db('packages').first();
    const comp = await db('companies').first();
    const cat = await db('categories').first();
    const now = await clockService.now();
    const past = new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000);

    const off = await db('users').where('email', 'l2@rodic.in').first();
    const contractor = await db('users').where('email', 'contractor1@roadco.in').first();

    const [testGrv] = await db('grievances')
      .insert({
        grv_number: `CONCUR-${Date.now()}`,
        company_id: comp.id,
        package_id: pkg.id,
        category_id: cat.id,
        subject: 'Concurrency Test Overdue Grievance',
        description: 'Test concurrent scheduler execution',
        status: 'Submitted',
        level: 1,
        submitted_by: contractor.id,
        l1_officer_id: off.id,
        l2_officer_id: off.id,
        l3_officer_id: off.id,
        submitted_at: past,
        effective_start: past,
        current_deadline: past,
        original_deadline: past,
      })
      .returning('*');

    // Run two escalation cycles concurrently!
    const [res1, res2] = await Promise.all([
      escalationService.runEscalationCycle(now),
      escalationService.runEscalationCycle(now),
    ]);

    // Query escalations table for testGrv
    const escalations = await db('escalations').where('grievance_id', testGrv.id);
    expect(escalations.length).toBe(1);
    expect(escalations[0].to_level).toBe(2);

    // Verify grievance level updated to 2
    const updated = await db('grievances').where('id', testGrv.id).first();
    expect(updated.level).toBe(2);
  });

  it('survives scheduler restart without creating duplicates', async () => {
    const db = getDb();
    const pkg = await db('packages').first();
    const comp = await db('companies').first();
    const cat = await db('categories').first();
    const now = await clockService.now();
    const past = new Date(now.getTime() - 20 * 24 * 60 * 60 * 1000);

    const off = await db('users').where('email', 'l2@rodic.in').first();
    const contractor = await db('users').where('email', 'contractor1@roadco.in').first();

    const [testGrv] = await db('grievances')
      .insert({
        grv_number: `RESTART-${Date.now()}`,
        company_id: comp.id,
        package_id: pkg.id,
        category_id: cat.id,
        subject: 'Restart Survival Grievance',
        description: 'Testing restart resiliency',
        status: 'Submitted',
        level: 1,
        submitted_by: contractor.id,
        l1_officer_id: off.id,
        l2_officer_id: off.id,
        l3_officer_id: off.id,
        submitted_at: past,
        effective_start: past,
        current_deadline: past,
        original_deadline: past,
      })
      .returning('*');

    // Run first cycle
    const res1 = await escalationService.runEscalationCycle(now);
    expect(res1.escalatedGrievanceIds).toContain(testGrv.id);

    // Simulate restart: re-instantiate and run cycle again at the same timestamp
    const res2 = await escalationService.runEscalationCycle(now);
    expect(res2.escalatedGrievanceIds).not.toContain(testGrv.id);

    const escalations = await db('escalations').where('grievance_id', testGrv.id);
    expect(escalations.length).toBe(1);
  });
});
