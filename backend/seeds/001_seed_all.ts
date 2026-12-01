import { Knex } from 'knex';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

function canonicalJson(val: any): string {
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

function computeAuditHash(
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

export async function seed(knex: Knex): Promise<void> {
  // Clear tables in dependency order
  await knex('pause_ledger').del();
  await knex('escalations').del();
  await knex('internal_notes').del();
  await knex('internal_attachments').del();
  await knex('grievance_comments').del();
  await knex('attachments').del();
  await knex('notifications_outbox').del();
  await knex('test_clock').update({ is_active: false, current_time: null });

  // Audit logs has append-only trigger! Temporarily disable trigger for seeding or seed clean
  await knex.raw('ALTER TABLE audit_logs DISABLE TRIGGER audit_logs_no_modify');
  await knex('audit_logs').del();

  await knex('grievances').del();
  await knex('routing_rules').del();
  await knex('leave_records').del();
  await knex('holidays').del();
  await knex('users').del();
  await knex('companies').del();
  await knex('packages').del();
  await knex('categories').del();

  const passwordHashAdmin = bcrypt.hashSync('Admin@123', 10);
  const passwordHashRoad = bcrypt.hashSync('Road@123', 10);
  const passwordHashBuild = bcrypt.hashSync('Build@123', 10);
  const passwordHashInfra = bcrypt.hashSync('Infra@123', 10);
  const passwordHashOfficer = bcrypt.hashSync('Officer@123', 10);

  // 1. Companies
  const [roadCo, buildFast, infraPlus] = await knex('companies')
    .insert([
      { name: 'RoadCo Infrastructure Pvt Ltd', code: 'ROADCO' },
      { name: 'BuildFast Highway Developers Ltd', code: 'BUILDFAST' },
      { name: 'InfraPlus Engineering Works', code: 'INFRAPLUS' },
    ])
    .returning('*');

  // 2. Packages
  const [pkg1, pkg2] = await knex('packages')
    .insert([
      { name: 'NH-66 Karnad-Shirur Section', code: 'PKG1', description: 'Four-laning from Km 320.000 to Km 365.000' },
      { name: 'NH-66 Shirur-Kasaragod Section', code: 'PKG2', description: 'Six-laning from Km 365.000 to Km 410.000' },
    ])
    .returning('*');

  // 3. Categories
  const categoriesList = [
    { code: 'payment_delay', name: 'Payment Delay', description: 'Delays in IPC, milestone payments, or final bills' },
    { code: 'rfi_inspection', name: 'RFI or Inspection Delay', description: 'Delays in inspection of works, structure testing, or survey approvals' },
    { code: 'drawing_approval', name: 'Drawing Approval Delay', description: 'Pending approval of structural designs, GADs, or working drawings' },
    { code: 'land_hindrance', name: 'Land or Site Hindrance', description: 'Right of Way (ROW) encumbrances, pending land handover' },
    { code: 'utility_shifting', name: 'Utility Shifting', description: 'Pending shifting of electrical lines, water mains, or optical fiber' },
    { code: 'extension_time', name: 'Extension of Time', description: 'Pending EOT requests with financial or non-financial implications' },
    { code: 'other', name: 'Other Grievance', description: 'General contractual or administrative matters' },
  ];
  const insertedCategories = await knex('categories').insert(categoriesList).returning('*');
  const catMap: Record<string, any> = {};
  insertedCategories.forEach(c => { catMap[c.code] = c; });

  // 4. Users
  const [adminUser] = await knex('users')
    .insert({
      email: 'admin@rodic.in',
      password_hash: passwordHashAdmin,
      full_name: 'Chief System Administrator',
      role: 'ADMIN',
      company_id: null,
    })
    .returning('*');

  const [contractor1, contractor2, contractor3] = await knex('users')
    .insert([
      { email: 'contractor1@roadco.in', password_hash: passwordHashRoad, full_name: 'Rajesh Kumar (RoadCo)', role: 'CONTRACTOR', company_id: roadCo.id },
      { email: 'contractor2@buildfast.in', password_hash: passwordHashBuild, full_name: 'Vikram Mehta (BuildFast)', role: 'CONTRACTOR', company_id: buildFast.id },
      { email: 'contractor3@infraplus.in', password_hash: passwordHashInfra, full_name: 'Suresh Patil (InfraPlus)', role: 'CONTRACTOR', company_id: infraPlus.id },
    ])
    .returning('*');

  const [l1a, l1b, l1_alt, l2, l3] = await knex('users')
    .insert([
      { email: 'l1a@rodic.in', password_hash: passwordHashOfficer, full_name: 'Er. Ramesh Sharma (L1 - PKG1)', role: 'OFFICER_L1', company_id: null },
      { email: 'l1b@rodic.in', password_hash: passwordHashOfficer, full_name: 'Er. Amit Verma (L1 - PKG2)', role: 'OFFICER_L1', company_id: null },
      { email: 'l1_alt@rodic.in', password_hash: passwordHashOfficer, full_name: 'Er. Alok Nath (Acting L1)', role: 'OFFICER_L1', company_id: null },
      { email: 'l2@rodic.in', password_hash: passwordHashOfficer, full_name: 'Er. S. K. Gupta (Project Director - L2)', role: 'OFFICER_L2', company_id: null },
      { email: 'l3@rodic.in', password_hash: passwordHashOfficer, full_name: 'Er. V. K. Singh (Chief Engineer - L3)', role: 'OFFICER_L3', company_id: null },
    ])
    .returning('*');

  // 5. Holidays 2026
  await knex('holidays').insert([
    { date: '2026-01-05', name: 'Special Gazetted Holiday (Monday)', description: 'State gazetted holiday for project corridor', created_by: adminUser.id },
    { date: '2026-01-26', name: 'Republic Day', description: 'National Holiday', created_by: adminUser.id },
    { date: '2026-03-25', name: 'Holi', description: 'Festival of Colours', created_by: adminUser.id },
    { date: '2026-04-14', name: 'Dr. Ambedkar Jayanti', description: 'Gazetted Holiday', created_by: adminUser.id },
    { date: '2026-08-15', name: 'Independence Day', description: 'National Holiday', created_by: adminUser.id },
    { date: '2026-10-02', name: 'Mahatma Gandhi Jayanti', description: 'National Holiday', created_by: adminUser.id },
    { date: '2026-10-20', name: 'Dussehra', description: 'Vijayadashami', created_by: adminUser.id },
    { date: '2026-11-08', name: 'Diwali', description: 'Deepavali', created_by: adminUser.id },
  ]);

  // 6. Routing Rules (Categories x Packages -> Officers)
  const routingRules: any[] = [];
  insertedCategories.forEach(cat => {
    // PKG1 rule
    routingRules.push({
      package_id: pkg1.id,
      category_id: cat.id,
      l1_officer_id: l1a.id,
      l2_officer_id: l2.id,
      l3_officer_id: l3.id,
      effective_from: new Date('2025-01-01T00:00:00Z'),
      created_by: adminUser.id,
    });
    // PKG2 rule
    routingRules.push({
      package_id: pkg2.id,
      category_id: cat.id,
      l1_officer_id: l1b.id,
      l2_officer_id: l2.id,
      l3_officer_id: l3.id,
      effective_from: new Date('2025-01-01T00:00:00Z'),
      created_by: adminUser.id,
    });
  });
  await knex('routing_rules').insert(routingRules);

  // 7. Leave Records (Variant D)
  await knex('leave_records').insert([
    {
      officer_id: l1a.id,
      from_date: '2026-06-01',
      to_date: '2026-06-15',
      alternate_officer_id: l1_alt.id,
      reason: 'Annual medical leave',
    },
  ]);

  // Helper for audit hash chaining
  let lastHash = '0000000000000000000000000000000000000000000000000000000000000000';
  function createAuditRow(entityType: string, entityId: number, action: string, oldVal: any, newVal: any, userId: number | null, time: Date, isInternal = false) {
    const rowHash = computeAuditHash(lastHash, entityType, entityId, action, oldVal, newVal, userId, time);
    const row = {
      entity_type: entityType,
      entity_id: entityId,
      action,
      old_value: oldVal ? JSON.stringify(oldVal) : null,
      new_value: newVal ? JSON.stringify(newVal) : null,
      performed_by: userId,
      performed_at: time,
      is_internal: isInternal,
      prev_hash: lastHash,
      row_hash: rowHash,
    };
    lastHash = rowHash;
    return row;
  }

  const auditRowsToInsert: any[] = [];

  // 8. Sample Grievances with rich states and history
  // G1: Submitted recently (PKG1, RoadCo)
  const g1Submitted = new Date('2026-01-02T10:00:00Z');
  const [g1] = await knex('grievances').insert({
    grv_number: 'GRV/PKG1/2026/0001',
    company_id: roadCo.id,
    package_id: pkg1.id,
    category_id: catMap['payment_delay'].id,
    subject: 'Delay in payment of IPC Bill No. 12',
    description: 'Interim Payment Certificate No. 12 submitted on 10-Dec-2025 has not been certified or paid within contractual 28 days.',
    amount_inr: 1850000.00,
    reference_number: 'IPC-12/2025',
    status: 'Submitted',
    level: 1,
    submitted_by: contractor1.id,
    l1_officer_id: l1a.id,
    l2_officer_id: l2.id,
    l3_officer_id: l3.id,
    submitted_at: g1Submitted,
    effective_start: g1Submitted,
    l1_ack_deadline: new Date('2026-01-07T18:29:59.999Z'),
    l1_resolve_deadline: new Date('2026-01-14T18:29:59.999Z'),
    original_deadline: new Date('2026-01-14T18:29:59.999Z'),
    current_deadline: new Date('2026-01-14T18:29:59.999Z'),
  }).returning('*');
  auditRowsToInsert.push(createAuditRow('grievance', g1.id, 'created', null, { status: 'Submitted', level: 1 }, contractor1.id, g1Submitted));

  // G2: Acknowledged -> UnderReview with internal note containing Canary (PKG1, RoadCo)
  const g2Submitted = new Date('2026-01-01T09:00:00Z');
  const [g2] = await knex('grievances').insert({
    grv_number: 'GRV/PKG1/2026/0002',
    company_id: roadCo.id,
    package_id: pkg1.id,
    category_id: catMap['rfi_inspection'].id,
    subject: 'Uninspected RFI for Pier Cap reinforcement at Ch. 342+200',
    description: 'RFI #84 submitted 48 hours ago for reinforcement inspection has not been attended, holding up concrete pouring.',
    amount_inr: null,
    reference_number: 'RFI-84/STR',
    status: 'UnderReview',
    level: 1,
    submitted_by: contractor1.id,
    l1_officer_id: l1a.id,
    l2_officer_id: l2.id,
    l3_officer_id: l3.id,
    submitted_at: g2Submitted,
    effective_start: g2Submitted,
    acknowledged_at: new Date('2026-01-02T11:00:00Z'),
    l1_ack_deadline: new Date('2026-01-06T18:29:59.999Z'),
    l1_resolve_deadline: new Date('2026-01-13T18:29:59.999Z'),
    original_deadline: new Date('2026-01-13T18:29:59.999Z'),
    current_deadline: new Date('2026-01-13T18:29:59.999Z'),
  }).returning('*');

  auditRowsToInsert.push(createAuditRow('grievance', g2.id, 'created', null, { status: 'Submitted' }, contractor1.id, g2Submitted));
  auditRowsToInsert.push(createAuditRow('grievance', g2.id, 'status_change', { status: 'Submitted' }, { status: 'Acknowledged' }, l1a.id, new Date('2026-01-02T11:00:00Z')));
  auditRowsToInsert.push(createAuditRow('grievance', g2.id, 'status_change', { status: 'Acknowledged' }, { status: 'UnderReview' }, l1a.id, new Date('2026-01-02T12:00:00Z')));

  // Add CANARY internal note to G2
  await knex('internal_notes').insert({
    grievance_id: g2.id,
    content: 'CONFIDENTIAL OFFICER MEMO: CANARY-INTERNAL-xyz Contractor claims delay, but site inspection team was engaged in emergency landslide clearance at km 340.',
    author_id: l1a.id,
    created_at: new Date('2026-01-02T12:30:00Z'),
  });
  auditRowsToInsert.push(createAuditRow('internal_note', g2.id, 'note_added', null, { content_preview: 'CANARY-INTERNAL-xyz' }, l1a.id, new Date('2026-01-02T12:30:00Z'), true));

  // G3: Variant A - High Amount (> 25 Lakh) Fast-tracked directly to L2!
  const g3Submitted = new Date('2026-01-02T08:30:00Z');
  const [g3] = await knex('grievances').insert({
    grv_number: 'GRV/PKG2/2026/0003',
    company_id: buildFast.id,
    package_id: pkg2.id,
    category_id: catMap['payment_delay'].id,
    subject: 'Escalation of Milestone 3 payment delay exceeding 45 days',
    description: 'Contractual milestone payment of Rs 48,00,000 for sub-base completion is pending since November.',
    amount_inr: 4800000.00,
    reference_number: 'MS-3/INV-2025',
    status: 'UnderReview',
    level: 2, // Fast tracked directly to L2
    skip_l1: true,
    skip_l1_reason: 'routed directly to L2: amount over 25 lakh',
    submitted_by: contractor2.id,
    l1_officer_id: l1b.id,
    l2_officer_id: l2.id,
    l3_officer_id: l3.id,
    submitted_at: g3Submitted,
    effective_start: g3Submitted,
    l2_deadline: new Date('2026-01-09T18:29:59.999Z'),
    original_deadline: new Date('2026-01-09T18:29:59.999Z'),
    current_deadline: new Date('2026-01-09T18:29:59.999Z'),
  }).returning('*');
  auditRowsToInsert.push(createAuditRow('grievance', g3.id, 'created_fast_tracked', null, { skip_l1: true, level: 2, amount: 4800000 }, contractor2.id, g3Submitted));

  // G4: Paused state (AwaitingContractor) with pause ledger
  const g4Submitted = new Date('2025-12-20T10:00:00Z');
  const [g4] = await knex('grievances').insert({
    grv_number: 'GRV/PKG1/2025/0004',
    company_id: roadCo.id,
    package_id: pkg1.id,
    category_id: catMap['drawing_approval'].id,
    subject: 'GAD for Major Bridge at Km 335+400 awaiting response',
    description: 'General Arrangement Drawing submission #3 pending revision review.',
    amount_inr: null,
    reference_number: 'GAD-BR-335',
    status: 'AwaitingContractor',
    level: 1,
    submitted_by: contractor1.id,
    l1_officer_id: l1a.id,
    l2_officer_id: l2.id,
    l3_officer_id: l3.id,
    submitted_at: g4Submitted,
    effective_start: g4Submitted,
    l1_ack_deadline: new Date('2025-12-23T18:29:59.999Z'),
    l1_resolve_deadline: new Date('2025-12-30T18:29:59.999Z'),
    original_deadline: new Date('2025-12-30T18:29:59.999Z'),
    current_deadline: new Date('2026-01-06T18:29:59.999Z'), // extended
  }).returning('*');

  // Pause ledger record
  await knex('pause_ledger').insert({
    grievance_id: g4.id,
    paused_at: new Date('2025-12-24T14:00:00Z'),
    resumed_at: null, // Still paused
    working_days_paused: null,
  });

  // G5: Resolved state (eligible for closure or reopen)
  const g5Submitted = new Date('2025-12-15T11:00:00Z');
  const [g5] = await knex('grievances').insert({
    grv_number: 'GRV/PKG2/2025/0005',
    company_id: buildFast.id,
    package_id: pkg2.id,
    category_id: catMap['utility_shifting'].id,
    subject: '33kV HT Power Line shifting at Km 380',
    description: 'HT line shifting was blocked by local power discom.',
    amount_inr: 520000.00,
    reference_number: 'DISCOM-HT-380',
    status: 'Resolved',
    level: 1,
    submitted_by: contractor2.id,
    l1_officer_id: l1b.id,
    l2_officer_id: l2.id,
    l3_officer_id: l3.id,
    submitted_at: g5Submitted,
    effective_start: g5Submitted,
    resolved_at: new Date('2025-12-22T16:00:00Z'),
    resolved_by: l1b.id,
    resolution_reply: 'Joint inspection completed with Executive Engineer, KPTCL. Shutdown scheduled for 28-Dec-2025. Work order issued.',
    original_deadline: new Date('2025-12-24T18:29:59.999Z'),
    current_deadline: new Date('2025-12-24T18:29:59.999Z'),
  }).returning('*');

  // G6: Breached (passed L1, L2, L3)
  const g6Submitted = new Date('2025-11-01T10:00:00Z');
  const [g6] = await knex('grievances').insert({
    grv_number: 'GRV/PKG1/2025/0006',
    company_id: roadCo.id,
    package_id: pkg1.id,
    category_id: catMap['land_hindrance'].id,
    subject: 'Forest land clearance pending at Km 325 to Km 328',
    description: 'Stage-II forest diversion proposal pending with state government for 6 months.',
    amount_inr: null,
    reference_number: 'FOR-DIV-325',
    status: 'Breached',
    level: 3,
    submitted_by: contractor1.id,
    l1_officer_id: l1a.id,
    l2_officer_id: l2.id,
    l3_officer_id: l3.id,
    submitted_at: g6Submitted,
    effective_start: g6Submitted,
    breached_at: new Date('2025-11-28T18:30:00Z'),
    original_deadline: new Date('2025-11-11T18:29:59.999Z'),
    current_deadline: new Date('2025-11-28T18:29:59.999Z'),
  }).returning('*');

  // Escalation records for G6
  await knex('escalations').insert([
    { grievance_id: g6.id, from_level: 1, to_level: 2, escalated_at: new Date('2025-11-12T00:00:00Z'), reason: 'SLA expired at Level 1 without resolution' },
    { grievance_id: g6.id, from_level: 2, to_level: 3, escalated_at: new Date('2025-11-20T00:00:00Z'), reason: 'SLA expired at Level 2 without resolution' },
  ]);

  // Insert all audit rows
  await knex('audit_logs').insert(auditRowsToInsert);

  // Re-enable trigger on audit_logs
  await knex.raw('ALTER TABLE audit_logs ENABLE TRIGGER audit_logs_no_modify');

  // Seed sample in-app notification
  await knex('notifications_outbox').insert([
    {
      recipient_id: contractor1.id,
      grievance_id: g1.id,
      channel: 'in_app',
      subject: 'Grievance Registered: GRV/PKG1/2026/0001',
      body: 'Your grievance regarding "Delay in payment of IPC Bill No. 12" has been registered with SLA resolution deadline 14-Jan-2026.',
      status: 'sent',
      is_read: false,
    },
    {
      recipient_id: l1a.id,
      grievance_id: g1.id,
      channel: 'in_app',
      subject: 'Action Required: Grievance GRV/PKG1/2026/0001 Assigned',
      body: 'Grievance GRV/PKG1/2026/0001 requires acknowledgement within 2 working days.',
      status: 'sent',
      is_read: false,
    },
  ]);

  console.log('Seed completed successfully!');
}
