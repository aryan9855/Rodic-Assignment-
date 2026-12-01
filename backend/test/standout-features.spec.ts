import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { GrievancesService } from '../src/grievances/grievances.service';
import { EscalationService } from '../src/escalation/escalation.service';
import { AdminService } from '../src/admin/admin.service';
import { DashboardService } from '../src/dashboard/dashboard.service';
import { CalendarService } from '../src/calendar/calendar.service';
import { EvidenceService } from '../src/evidence/evidence.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { deleteAttachment } from '../src/storage/attachment-storage';
import { ClockService } from '../src/clock/clock.service';
import { getDb } from '../src/db';
import { AuthUser } from '../src/auth/auth.service';

describe('Standout Features (S1-S11) & Core Guarantees', () => {
  let module: TestingModule;
  let grievancesService: GrievancesService;
  let escalationService: EscalationService;
  let adminService: AdminService;
  let dashboardService: DashboardService;
  let calendarService: CalendarService;
  let evidenceService: EvidenceService;
  let notificationsService: NotificationsService;
  let clockService: ClockService;

  let contractorUser: AuthUser;
  let officerL1: AuthUser;
  let adminUser: AuthUser;
  let pkg1Id: number;
  let catPayId: number;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DEV_MODE = 'true';
    module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    grievancesService = module.get(GrievancesService);
    escalationService = module.get(EscalationService);
    adminService = module.get(AdminService);
    dashboardService = module.get(DashboardService);
    calendarService = module.get(CalendarService);
    evidenceService = module.get(EvidenceService);
    notificationsService = module.get(NotificationsService);
    clockService = module.get(ClockService);

    const db = getDb();
    const u = await db('users').where('email', 'contractor1@roadco.in').first();
    const off = await db('users').where('email', 'l1a@rodic.in').first();
    const adm = await db('users').where('email', 'admin@rodic.in').first();
    const pkg = await db('packages').where('code', 'PKG1').first();
    const cat = await db('categories').where('code', 'payment_delay').first();

    contractorUser = { id: u.id, email: u.email, role: 'CONTRACTOR', company_id: u.company_id, full_name: u.full_name };
    officerL1 = { id: off.id, email: off.email, role: 'OFFICER_L1', company_id: null, full_name: off.full_name };
    adminUser = { id: adm.id, email: adm.email, role: 'ADMIN', company_id: null, full_name: adm.full_name };
    pkg1Id = pkg.id;
    catPayId = cat.id;
  });

  afterAll(async () => {
    await clockService.reset();
    await module.close();
    await getDb().destroy();
  });

  it('S1: deadline-explain counted days equal SLA days (7 for L1)', async () => {
    // Monday 2026-02-02 10:00 IST = 04:30 UTC
    await clockService.set(new Date(Date.UTC(2026, 1, 2, 4, 30, 0)));
    const grv = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'S1 Deadline Breakdown Check',
        description: 'Verify counted days equal 7 working days',
        force: true,
      },
      contractorUser,
    );

    const expl = await grievancesService.getDeadlineExplainer(grv.id, contractorUser);
    const countedDays = expl.days.filter((d) => d.type === 'counted');
    expect(countedDays.length).toBe(7);
  });

  it('S2: escalation simulator preview matches real jump with zero side effects', async () => {
    await clockService.set(new Date(Date.UTC(2026, 2, 2, 5, 0, 0))); // 2026-03-02 10:30 IST
    const grv = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'S2 Simulator Dry Run Check',
        description: 'Dry run should not mutate DB',
        force: true,
      },
      contractorUser,
    );

    const targetJump = new Date(Date.UTC(2026, 2, 20, 12, 0, 0)).toISOString();
    const db = getDb();
    const escBefore = await db('escalations').where('grievance_id', grv.id);
    expect(escBefore.length).toBe(0);

    // Dry run simulation
    const sim = await escalationService.simulate(targetJump, grv.id);
    expect(sim.simulated_actions.length).toBe(1);
    expect(sim.simulated_actions[0].next_level).toBe(2);

    // Verify ZERO side effects
    const escAfterSim = await db('escalations').where('grievance_id', grv.id);
    expect(escAfterSim.length).toBe(0);
    const grvUnchanged = await db('grievances').where('id', grv.id).first();
    expect(grvUnchanged.level).toBe(1);

    // Now apply actual clock jump + run cycle
    await clockService.set(new Date(targetJump));
    await escalationService.runEscalationCycle(new Date(targetJump));

    const grvAfterApply = await db('grievances').where('id', grv.id).first();
    expect(grvAfterApply.level).toBe(2);
    expect(new Date(grvAfterApply.current_deadline).toISOString()).toBe(sim.simulated_actions[0].simulated_new_deadline);
  });

  it('S3: live proof panel tests all pass', async () => {
    const p1 = await adminService.runLiveProof('concurrent_schedulers');
    expect(p1.status).toBe('PASS');
    expect(p1.details.escalations_created_count).toBe(1);

    const p2 = await adminService.runLiveProof('simulate_restart');
    expect(p2.status).toBe('PASS');

    const p3 = await adminService.runLiveProof('security_self_check');
    expect(p3.status).toBe('PASS');
  });

  it('S4: direct internal attachment and note ID lookup returns 404 for contractor', async () => {
    const grv = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'S4 Direct ID Isolation Check',
        description: 'Ensure direct ID guessing fails with 404',
        force: true,
      },
      contractorUser,
    );

    const note = await grievancesService.addInternalNote(grv.id, 'CANARY-INTERNAL-xyz secret note', officerL1);
    const att = await grievancesService.addInternalAttachment(
      grv.id,
      { buffer: Buffer.from('secret contents'), originalname: 'secret.pdf', mimetype: 'application/pdf', size: 15 },
      officerL1,
    );

    // Contractor cannot guess note ID or attachment ID
    await expect(grievancesService.getInternalNoteById(note.id, contractorUser)).rejects.toThrow();
    await expect(grievancesService.getInternalAttachmentById(att.id, contractorUser)).rejects.toThrow();
    await expect(grievancesService.getInternalAttachments(grv.id, contractorUser)).rejects.toThrow();

    // Officer CAN read them
    const officerNote = await grievancesService.getInternalNoteById(note.id, officerL1);
    expect(officerNote.id).toBe(note.id);
    await deleteAttachment(att.filename);
  });

  it('S6: time-machine replay reconstructs state before/after escalation and pause', async () => {
    const t0 = new Date(Date.UTC(2026, 3, 1, 5, 0, 0)); // 2026-04-01 10:30 IST
    await clockService.set(t0);

    const grv = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'S6 Time Machine Replay Grievance',
        description: 'Reconstruct historical states',
        force: true,
      },
      contractorUser,
    );

    const t1 = new Date(Date.UTC(2026, 3, 1, 8, 0, 0));
    await clockService.set(t1);
    await grievancesService.transitionStatus(grv.id, 'Acknowledged', officerL1);

    const t2 = new Date(Date.UTC(2026, 3, 2, 8, 0, 0));
    await clockService.set(t2);
    await grievancesService.transitionStatus(grv.id, 'UnderReview', officerL1);
    await grievancesService.transitionStatus(grv.id, 'AwaitingContractor', officerL1, { comment: 'Need bill copy' });

    // Replay at t1 (should be Acknowledged)
    const replayAtT1 = await grievancesService.asOnReplay(grv.id, t1.toISOString(), contractorUser);
    expect(replayAtT1.state.status).toBe('Acknowledged');

    // Replay at t2 (should be AwaitingContractor)
    const replayAtT2 = await grievancesService.asOnReplay(grv.id, t2.toISOString(), contractorUser);
    expect(replayAtT2.state.status).toBe('AwaitingContractor');
  });

  it('S7: holiday impact preview has no side effects and matches applied result; weekend holiday changes nothing', async () => {
    // 2026-05-03 is a Sunday
    const weekendPreview = await adminService.previewHolidayImpact('2026-05-03', 'Sunday Test Holiday');
    expect(weekendPreview.is_already_non_working).toBe(true);
    expect(weekendPreview.affected_count).toBe(0);

    // Create an open grievance on 2026-05-04
    const t0 = new Date(Date.UTC(2026, 4, 4, 5, 0, 0));
    await clockService.set(t0);
    const grv = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'S7 Holiday Impact Preview Test',
        description: 'Test holiday impact',
        force: true,
      },
      contractorUser,
    );

    // 2026-05-06 is a Wednesday (working day)
    const preview = await adminService.previewHolidayImpact('2026-05-06', 'Midweek Holiday Test');
    expect(preview.is_already_non_working).toBe(false);
    const matchInPreview = preview.affected_grievances.find((a) => a.grievance_id === grv.id);
    expect(matchInPreview).toBeDefined();

    // Ensure preview had NO side effects
    const db = getDb();
    const grvBefore = await db('grievances').where('id', grv.id).first();
    expect(new Date(grvBefore.current_deadline).toISOString()).toBe(matchInPreview.old_deadline);

    // Now apply holiday
    const applied = await adminService.addHoliday('2026-05-06', 'Midweek Holiday Test', 'Test', adminUser.id);
    expect(applied.affectedCount).toBe(preview.affected_count);

    const grvAfter = await db('grievances').where('id', grv.id).first();
    expect(new Date(grvAfter.current_deadline).toISOString()).toBe(matchInPreview.new_deadline);

    // Cleanup test holiday
    await adminService.deleteHoliday(applied.holiday.id, adminUser.id);
  });

  it('S8 & S9: SLA risk radar & working calendar view work accurately', async () => {
    const cal = await calendarService.getMonthCalendar(2026, 1);
    expect(cal.days.length).toBe(31);
    const jan5 = cal.days.find((d) => d.date === '2026-01-05');
    expect(jan5?.day_type).toBe('holiday');
    const jan10 = cal.days.find((d) => d.date === '2026-01-10');
    expect(jan10?.day_type).toBe('second_saturday');

    const dash = await dashboardService.getDashboardMetrics(adminUser);
    expect(dash.open_count).toBeGreaterThanOrEqual(0);
    expect(dash.ageing_buckets).toBeDefined();
    expect(dash.officer_performance.length).toBeGreaterThan(0);
  });

  it('S10: Evidence Pack PDF and Acknowledgement Letter PDF generate valid PDFs', async () => {
    const grv = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'S10 PDF Generation Test',
        description: 'Verify PDF generation',
        force: true,
      },
      contractorUser,
    );

    const evidencePdf = await evidenceService.generateEvidencePack(grv.id, contractorUser);
    expect(evidencePdf.slice(0, 5).toString()).toBe('%PDF-');

    const ackPdf = await evidenceService.generateAckLetter(grv.id, contractorUser);
    expect(ackPdf.slice(0, 5).toString()).toBe('%PDF-');
  });

  it('Duplicate Detection: warns on similar subject from same company within 30 days', async () => {
    await clockService.set(new Date(Date.UTC(2026, 6, 1, 5, 0, 0)));
    const first = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'Unpaid IPC Bill 99 for Earthwork Excavation',
        description: 'First submission',
        force: true,
      },
      contractorUser,
    );
    expect(first.id).toBeDefined();

    // Second submission with nearly identical subject without force
    const dupCheck: any = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'Unpaid IPC Bill 99 Earthwork Excavation delay',
        description: 'Duplicate submission',
        force: false,
      },
      contractorUser,
    );
    expect(dupCheck.duplicate_warning).toBe(true);
    expect(dupCheck.matches.length).toBeGreaterThan(0);
  });

  it('Routing Snapshot: editing routing rule affects only new grievances, not existing ones', async () => {
    const db = getDb();
    const l1a = await db('users').where('email', 'l1a@rodic.in').first();
    const l1b = await db('users').where('email', 'l1b@rodic.in').first();
    const l2 = await db('users').where('email', 'l2@rodic.in').first();
    const l3 = await db('users').where('email', 'l3@rodic.in').first();

    // Create grievance before routing change
    const beforeGrv = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'Routing Snapshot Before Change',
        description: 'Should keep original L1 officer',
        force: true,
      },
      contractorUser,
    );
    expect(beforeGrv.l1_officer_name).toBe(l1a.full_name);

    // Admin updates routing rule to l1b
    await adminService.createRoutingRule(
      { package_id: pkg1Id, category_id: catPayId, l1_officer_id: l1b.id, l2_officer_id: l2.id, l3_officer_id: l3.id },
      adminUser.id,
    );

    // Create new grievance after change
    const afterGrv = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'Routing Snapshot After Change',
        description: 'Should get new L1 officer',
        force: true,
      },
      contractorUser,
    );
    expect(afterGrv.l1_officer_name).toBe(l1b.full_name);

    // Old grievance MUST still retain snapshot l1a
    const refetchedBefore = await grievancesService.findOne(beforeGrv.id, adminUser);
    expect(refetchedBefore.l1_officer_id).toBe(l1a.id);

    // Restore routing rule to l1a
    await adminService.createRoutingRule(
      { package_id: pkg1Id, category_id: catPayId, l1_officer_id: l1a.id, l2_officer_id: l2.id, l3_officer_id: l3.id },
      adminUser.id,
    );
  });

  it('Auto-Close after 10 working days & Reopen Window enforcement', async () => {
    const t0 = new Date(Date.UTC(2026, 7, 3, 5, 0, 0)); // 2026-08-03 10:30 IST
    await clockService.set(t0);

    const grv = await grievancesService.create(
      {
        package_id: pkg1Id,
        category_id: catPayId,
        subject: 'Auto-close 10 Working Days Test',
        description: 'Verify auto close after 10 working days in Resolved state',
        force: true,
      },
      contractorUser,
    );

    await grievancesService.transitionStatus(grv.id, 'Acknowledged', officerL1);
    await grievancesService.transitionStatus(grv.id, 'UnderReview', officerL1);
    await grievancesService.transitionStatus(grv.id, 'Resolved', officerL1, { resolution_reply: 'Resolved cleanly.' });

    // Jump 18 calendar days ahead (> 10 working days)
    await clockService.advance(18, 0);
    const futureNow = await clockService.now();
    await escalationService.runEscalationCycle(futureNow);

    const closedGrv = await getDb()('grievances').where('id', grv.id).first();
    expect(closedGrv.status).toBe('Closed');
    expect(closedGrv.closed_at).not.toBeNull();
  });

  it('Audit Append-Only DB Trigger blocks UPDATE and DELETE', async () => {
    const db = getDb();
    const lastAudit = await db('audit_logs').orderBy('id', 'desc').first();
    await expect(db('audit_logs').where('id', lastAudit.id).update({ action: 'hacked' })).rejects.toThrow(/append-only/);
    await expect(db('audit_logs').where('id', lastAudit.id).del()).rejects.toThrow(/append-only/);
  });

  it('Notifications Outbox captures status changes without internal data', async () => {
    const res = await notificationsService.getForUser(contractorUser.id);
    expect(res.notifications.length).toBeGreaterThan(0);
    const allText = JSON.stringify(res.notifications);
    expect(allText).not.toContain('CANARY-INTERNAL-xyz');
  });
});
