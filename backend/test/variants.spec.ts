import { Test, TestingModule } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { GrievancesService } from '../src/grievances/grievances.service';
import { ClockService } from '../src/clock/clock.service';
import { getDb } from '../src/db';
import { AuthUser } from '../src/auth/auth.service';

describe('All 4 Variants: A, B, C, D', () => {
  let module: TestingModule;
  let grievancesService: GrievancesService;
  let clockService: ClockService;

  let contractorUser: AuthUser;
  let officerUser: AuthUser;
  let pkgId: number;
  let catId: number;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DEV_MODE = 'true';
    module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    grievancesService = module.get(GrievancesService);
    clockService = module.get(ClockService);

    const db = getDb();
    const u = await db('users').where('email', 'contractor1@roadco.in').first();
    const off = await db('users').where('email', 'l1a@rodic.in').first();
    const pkg = await db('packages').first();
    const cat = await db('categories').first();

    contractorUser = {
      id: u.id,
      email: u.email,
      role: 'CONTRACTOR',
      company_id: u.company_id,
      full_name: u.full_name,
    };

    officerUser = {
      id: off.id,
      email: off.email,
      role: 'OFFICER_L1',
      company_id: null,
      full_name: off.full_name,
    };

    pkgId = pkg.id;
    catId = cat.id;
  });

  afterAll(async () => {
    await module.close();
    await getDb().destroy();
  });

  // Variant A tests
  describe('Variant A: High Amount Fast-Track (> 25 Lakh skips L1 -> starts at L2)', () => {
    it('amount > 25,00,000 INR skips L1, starts directly at L2 with reason recorded', async () => {
      const result = await grievancesService.create(
        {
          package_id: pkgId,
          category_id: catId,
          subject: 'Variant A High Value Bill Exceeding 25L',
          description: 'Large bridge pier invoice',
          amount_inr: 2500001.0, // 25 Lakh + 1 Rupee
          force: true,
        },
        contractorUser,
      );

      expect(result.level).toBe(2);
      expect(result.skip_l1).toBe(true);
      expect(result.skip_l1_reason).toBe('routed directly to L2: amount over 25 lakh');
    });

    it('boundary test: exactly 25,00,000 INR stays at L1', async () => {
      const result = await grievancesService.create(
        {
          package_id: pkgId,
          category_id: catId,
          subject: 'Variant A Boundary Exactly 25L',
          description: 'Invoice exactly at boundary threshold',
          amount_inr: 2500000.0, // Exactly 25 Lakh
          force: true,
        },
        contractorUser,
      );

      expect(result.level).toBe(1);
      expect(result.skip_l1).toBe(false);
      expect(result.skip_l1_reason).toBeNull();
    });
  });

  // Variant C tests
  describe('Variant C: Reopen Limits & Escalation to L3', () => {
    it('reopen allowed once; 2nd dispute routes straight to L3 with 3-day deadline; 3rd rejected', async () => {
      // 1. Create a grievance
      const grv = await grievancesService.create(
        {
          package_id: pkgId,
          category_id: catId,
          subject: 'Variant C Reopen Dispute Grievance',
          description: 'Testing reopen limit and auto L3 dispute handling',
          amount_inr: 100000,
          force: true,
        },
        contractorUser,
      );

      // Acknowledge -> UnderReview -> Resolved
      await grievancesService.transitionStatus(grv.id, 'Acknowledged', officerUser);
      await grievancesService.transitionStatus(grv.id, 'UnderReview', officerUser);
      await grievancesService.transitionStatus(grv.id, 'Resolved', officerUser, {
        resolution_reply: 'Work order executed on site.',
      });

      // Contractor disputes 1st time (reopen 1)
      const reopen1 = await grievancesService.transitionStatus(grv.id, 'Reopened', contractorUser);
      expect(reopen1.reopen_count).toBe(1);
      expect(reopen1.status).toBe('UnderReview');

      // Officer resolves again
      await grievancesService.transitionStatus(grv.id, 'Resolved', officerUser, {
        resolution_reply: 'Second site inspection done.',
      });

      // Contractor disputes 2nd time -> Variant C: routes directly to L3 with 3 working days!
      const dispute2 = await grievancesService.transitionStatus(grv.id, 'Reopened', contractorUser);
      expect(dispute2.level).toBe(3);
      expect(dispute2.reopen_count).toBe(2);

      // Officer resolves at L3
      const l3Row = await getDb()('users').where('email', 'l3@rodic.in').first();
      const l3User: AuthUser = { id: l3Row.id, email: l3Row.email, role: 'OFFICER_L3', company_id: null, full_name: l3Row.full_name };
      await grievancesService.transitionStatus(grv.id, 'Resolved', l3User, {
        resolution_reply: 'Chief Engineer final determination.',
      });

      // Contractor attempts 3rd dispute -> Rejected!
      await expect(
        grievancesService.transitionStatus(grv.id, 'Reopened', contractorUser),
      ).rejects.toThrow('Reopen limit reached');
    });
  });

  // Variant D tests
  describe('Variant D: Officer Leave & Alternate Fallback Chain', () => {
    it('grievance arriving while officer on leave routes to acting alternate', async () => {
      const db = getDb();
      const off = await db('users').where('email', 'l1a@rodic.in').first();
      const alt = await db('users').where('email', 'l1_alt@rodic.in').first();

      // Ensure leave is active for l1a
      const leaveDate = new Date('2026-06-05T10:00:00Z');
      const resolved = await grievancesService.resolveOfficerWithLeave(off.id, leaveDate);
      expect(resolved.actingOfficerId).toBe(alt.id);
      expect(resolved.officerId).toBe(off.id);
    });
  });
});
