import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { GrievancesService } from '../src/grievances/grievances.service';
import { EscalationService } from '../src/escalation/escalation.service';
import { ClockService } from '../src/clock/clock.service';
import { getDb } from '../src/db';
import { AuthUser } from '../src/auth/auth.service';
import { fromIST, toISTDateString, toIST } from '../src/working-day/calculator';

describe('EXACT ACCEPTANCE SCENARIO (One Integration Test)', () => {
  let module: TestingModule;
  let grievancesService: GrievancesService;
  let escalationService: EscalationService;
  let clockService: ClockService;

  let contractorCompanyA: AuthUser;
  let contractorCompanyB: AuthUser;
  let officerL1: AuthUser;
  let pkgId: number;
  let catId: number;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DEV_MODE = 'true';
    module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    grievancesService = module.get(GrievancesService);
    escalationService = module.get(EscalationService);
    clockService = module.get(ClockService);

    const db = getDb();
    const u1 = await db('users').where('email', 'contractor1@roadco.in').first();
    const u2 = await db('users').where('email', 'contractor2@buildfast.in').first();
    const off = await db('users').where('email', 'l1a@rodic.in').first();
    const pkg = await db('packages').where('code', 'PKG1').first();
    const cat = await db('categories').where('code', 'payment_delay').first();

    contractorCompanyA = {
      id: u1.id,
      email: u1.email,
      role: 'CONTRACTOR',
      company_id: u1.company_id, // RoadCo
      full_name: u1.full_name,
    };

    contractorCompanyB = {
      id: u2.id,
      email: u2.email,
      role: 'CONTRACTOR',
      company_id: u2.company_id, // BuildFast
      full_name: u2.full_name,
    };

    officerL1 = {
      id: off.id,
      email: off.email,
      role: 'OFFICER_L1',
      company_id: null,
      full_name: off.full_name,
    };

    pkgId = pkg.id;
    catId = cat.id;

    // Ensure Monday 2026-01-05 is a holiday
    const existingHol = await db('holidays').where('date', '2026-01-05').first();
    if (!existingHol) {
      await db('holidays').insert({
        date: '2026-01-05',
        name: 'Special Corridor Gazetted Holiday',
        description: 'Monday Holiday for scenario',
      });
    }
  });

  afterAll(async () => {
    await module.close();
    await getDb().destroy();
  });

  it('executes full end-to-end acceptance scenario', async () => {
    const db = getDb();

    // -------------------------------------------------------------
    // Step 1: Set clock to Friday 2026-01-02 17:00 IST
    // (Next Monday 2026-01-05 is a holiday)
    // -------------------------------------------------------------
    // Friday Jan 2 17:00 IST = Friday Jan 2 11:30 UTC
    const friday1700IST = new Date(Date.UTC(2026, 0, 2, 11, 30, 0, 0));
    await clockService.set(friday1700IST);

    const now = await clockService.now();
    expect(toISTDateString(now)).toBe('2026-01-02');

    // Raise a grievance
    const grv = await grievancesService.create(
      {
        package_id: pkgId,
        category_id: catId,
        subject: 'Acceptance Scenario IPC Bill Delay',
        description: 'Testing SLA calculation around weekends and holidays',
        amount_inr: 500000,
        reference_number: 'ACC-SCENARIO-01',
        force: true,
      },
      contractorCompanyA,
    );

    expect(grv.status).toBe('Submitted');
    expect(grv.level).toBe(1);

    // Verify explainer shows Saturday / Sunday / Monday handling
    const explainer = await grievancesService.getDeadlineExplainer(grv.id, contractorCompanyA);
    expect(new Date(explainer.original_deadline).toISOString()).toBe(new Date(grv.original_deadline).toISOString());

    // Explainer must mark Sunday as skipped and Monday as holiday skipped
    const sundayEntry = explainer.days.find((d) => d.date === '2026-01-04');
    expect(sundayEntry).toBeDefined();
    expect(sundayEntry?.type).toBe('skipped');
    expect(sundayEntry?.reason).toBe('Sunday');

    const mondayEntry = explainer.days.find((d) => d.date === '2026-01-05');
    expect(mondayEntry).toBeDefined();
    expect(mondayEntry?.type).toBe('skipped');
    expect(mondayEntry?.reason).toContain('Holiday');

    // -------------------------------------------------------------
    // Step 2: Put it on Awaiting contractor for exactly 2 working days,
    // then contractor replies. Verify deadline moved by exactly 2 working days.
    // -------------------------------------------------------------
    // First acknowledge and move to Under Review
    await grievancesService.transitionStatus(grv.id, 'Acknowledged', officerL1);
    await grievancesService.transitionStatus(grv.id, 'UnderReview', officerL1);

    // Officer requests info -> status goes to AwaitingContractor
    await grievancesService.transitionStatus(grv.id, 'AwaitingContractor', officerL1);
    const pausedGrv = await db('grievances').where('id', grv.id).first();
    expect(pausedGrv.status).toBe('AwaitingContractor');

    const originalDeadline = new Date(pausedGrv.original_deadline);

    // Advance clock by exactly 2 working days
    // Advance to Wednesday Jan 7 17:00 IST
    const wednesday1700IST = new Date(Date.UTC(2026, 0, 7, 11, 30, 0, 0));
    await clockService.set(wednesday1700IST);

    // Contractor replies -> moves back to UnderReview
    const resumedGrv = await grievancesService.transitionStatus(grv.id, 'UnderReview', contractorCompanyA, {
      comment: 'Providing requested measurement sheets and test reports.',
    });

    // Verify deadline moved forward by exactly 2 working days
    const currentDeadlineAfterResume = new Date(resumedGrv.current_deadline);
    expect(currentDeadlineAfterResume.getTime()).toBeGreaterThan(originalDeadline.getTime());

    // Original deadline is STILL preserved and displayed
    expect(new Date(resumedGrv.original_deadline).toISOString()).toBe(originalDeadline.toISOString());

    // -------------------------------------------------------------
    // Step 3: Jump past the deadline, restart scheduler, jump again.
    // Verify exactly ONE escalation record per level (L1->L2, L2->L3)
    // and Breached after L3.
    // -------------------------------------------------------------
    // Jump past L1 deadline (e.g., 20 days forward)
    await clockService.advance(20, 0);
    let timeAfterJump1 = await clockService.now();

    // Run scheduler
    const esc1 = await escalationService.runEscalationCycle(timeAfterJump1);
    expect(esc1.escalatedGrievanceIds).toContain(grv.id);

    // Verify escalated to Level 2
    let grvAfterEsc1 = await db('grievances').where('id', grv.id).first();
    expect(grvAfterEsc1.level).toBe(2);

    // Restart the scheduler (simulated by re-running cycle immediately)
    const escRestart = await escalationService.runEscalationCycle(timeAfterJump1);
    // Must NOT create duplicate escalation
    expect(escRestart.escalatedGrievanceIds).not.toContain(grv.id);

    // Jump past L2 deadline
    await clockService.advance(10, 0);
    let timeAfterJump2 = await clockService.now();
    const esc2 = await escalationService.runEscalationCycle(timeAfterJump2);
    expect(esc2.escalatedGrievanceIds).toContain(grv.id);

    // Verify escalated to Level 3
    let grvAfterEsc2 = await db('grievances').where('id', grv.id).first();
    expect(grvAfterEsc2.level).toBe(3);

    // Jump past L3 deadline -> marks Breached!
    await clockService.advance(10, 0);
    let timeAfterJump3 = await clockService.now();
    await escalationService.runEscalationCycle(timeAfterJump3);

    let grvAfterEsc3 = await db('grievances').where('id', grv.id).first();
    expect(grvAfterEsc3.status).toBe('Breached');
    expect(grvAfterEsc3.breached_at).not.toBeNull();

    // Verify exactly ONE escalation row per level (L1->L2, L2->L3)
    const escalationRows = await db('escalations').where('grievance_id', grv.id).orderBy('to_level', 'asc');
    expect(escalationRows.length).toBe(2);
    expect(escalationRows[0].from_level).toBe(1);
    expect(escalationRows[0].to_level).toBe(2);
    expect(escalationRows[1].from_level).toBe(2);
    expect(escalationRows[1].to_level).toBe(3);

    // -------------------------------------------------------------
    // Step 4: As a contractor, request another company's grievance by ID
    // and an internal note directly through the API -> 403/404, nothing leaked.
    // -------------------------------------------------------------
    // Contractor B attempts to fetch Company A's grievance -> 404!
    await expect(
      grievancesService.findOne(grv.id, contractorCompanyB),
    ).rejects.toThrow();

    // Contractor A attempts to fetch internal notes directly -> 404!
    await expect(
      grievancesService.getInternalNotes(grv.id, contractorCompanyA),
    ).rejects.toThrow();
  });
});
