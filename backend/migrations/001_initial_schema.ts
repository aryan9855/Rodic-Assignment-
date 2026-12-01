import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Enable extensions
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
  await knex.raw('CREATE EXTENSION IF NOT EXISTS "pg_trgm"');

  // Set session timezone to UTC
  await knex.raw("SET TIME ZONE 'UTC'");

  // companies
  await knex.schema.createTable('companies', (t) => {
    t.increments('id').primary();
    t.string('name', 255).notNullable();
    t.string('code', 50).notNullable().unique();
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // packages
  await knex.schema.createTable('packages', (t) => {
    t.increments('id').primary();
    t.string('name', 255).notNullable();
    t.string('code', 50).notNullable().unique();
    t.text('description');
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // categories
  await knex.schema.createTable('categories', (t) => {
    t.increments('id').primary();
    t.string('name', 255).notNullable();
    t.string('code', 50).notNullable().unique();
    t.text('description');
  });

  // users
  await knex.schema.createTable('users', (t) => {
    t.increments('id').primary();
    t.string('email', 255).notNullable().unique();
    t.string('password_hash', 255).notNullable();
    t.string('full_name', 255).notNullable();
    t.enu('role', ['CONTRACTOR', 'OFFICER_L1', 'OFFICER_L2', 'OFFICER_L3', 'ADMIN']).notNullable();
    t.integer('company_id').references('id').inTable('companies').nullable();
    t.boolean('is_active').defaultTo(true);
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
    t.timestamp('updated_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // holidays
  await knex.schema.createTable('holidays', (t) => {
    t.increments('id').primary();
    t.date('date').notNullable().unique();
    t.string('name', 255).notNullable();
    t.text('description');
    t.integer('created_by').references('id').inTable('users').nullable();
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // routing_rules
  await knex.schema.createTable('routing_rules', (t) => {
    t.increments('id').primary();
    t.integer('package_id').notNullable().references('id').inTable('packages');
    t.integer('category_id').notNullable().references('id').inTable('categories');
    t.integer('l1_officer_id').notNullable().references('id').inTable('users');
    t.integer('l2_officer_id').notNullable().references('id').inTable('users');
    t.integer('l3_officer_id').notNullable().references('id').inTable('users');
    t.timestamp('effective_from', { useTz: true }).defaultTo(knex.fn.now());
    t.timestamp('effective_to', { useTz: true }).nullable();
    t.integer('created_by').references('id').inTable('users').nullable();
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // grievances
  await knex.schema.createTable('grievances', (t) => {
    t.increments('id').primary();
    t.string('grv_number', 50).notNullable().unique(); // e.g. GRV/PKG1/2026/0001
    t.integer('company_id').notNullable().references('id').inTable('companies');
    t.integer('package_id').notNullable().references('id').inTable('packages');
    t.integer('category_id').notNullable().references('id').inTable('categories');
    t.string('subject', 500).notNullable();
    t.text('description').notNullable();
    t.decimal('amount_inr', 15, 2).nullable();
    t.string('reference_number', 255).nullable();
    t.enu('status', [
      'Submitted', 'Acknowledged', 'UnderReview', 'AwaitingContractor',
      'Resolved', 'Closed', 'Reopened', 'Breached'
    ]).notNullable().defaultTo('Submitted');
    t.integer('level').notNullable().defaultTo(1); // 1, 2, 3
    t.integer('submitted_by').notNullable().references('id').inTable('users');
    // Snapshotted officer IDs at creation time
    t.integer('l1_officer_id').references('id').inTable('users').nullable();
    t.integer('l2_officer_id').references('id').inTable('users').nullable();
    t.integer('l3_officer_id').references('id').inTable('users').nullable();
    // Acting officers (Variant D)
    t.integer('l1_acting_officer_id').references('id').inTable('users').nullable();
    t.integer('l2_acting_officer_id').references('id').inTable('users').nullable();
    t.integer('l3_acting_officer_id').references('id').inTable('users').nullable();
    // Timestamps
    t.timestamp('submitted_at', { useTz: true }).notNullable();
    t.timestamp('effective_start', { useTz: true }).notNullable(); // after-18:00 rule applied
    t.timestamp('l1_ack_deadline', { useTz: true }).nullable();
    t.timestamp('l1_resolve_deadline', { useTz: true }).nullable();
    t.timestamp('l2_deadline', { useTz: true }).nullable();
    t.timestamp('l3_deadline', { useTz: true }).nullable();
    t.timestamp('original_deadline', { useTz: true }).nullable();
    t.timestamp('current_deadline', { useTz: true }).nullable();
    t.timestamp('resolved_at', { useTz: true }).nullable();
    t.timestamp('closed_at', { useTz: true }).nullable();
    t.timestamp('breached_at', { useTz: true }).nullable();
    t.timestamp('acknowledged_at', { useTz: true }).nullable();
    // Resolution
    t.text('resolution_reply').nullable();
    t.integer('resolved_by').references('id').inTable('users').nullable();
    // Reopen (Variant C)
    t.integer('reopen_count').defaultTo(0);
    // Variant A
    t.boolean('skip_l1').defaultTo(false);
    t.string('skip_l1_reason', 500).nullable();
    // Duplicate linking
    t.integer('linked_grievance_id').references('id').inTable('grievances').nullable();
    t.timestamp('updated_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // pause_ledger
  await knex.schema.createTable('pause_ledger', (t) => {
    t.increments('id').primary();
    t.integer('grievance_id').notNullable().references('id').inTable('grievances').onDelete('CASCADE');
    t.timestamp('paused_at', { useTz: true }).notNullable();
    t.timestamp('resumed_at', { useTz: true }).nullable(); // null = still paused
    t.decimal('working_days_paused', 10, 4).nullable();
    t.decimal('working_hours_paused', 10, 4).nullable(); // Variant B
  });

  // escalations
  await knex.schema.createTable('escalations', (t) => {
    t.increments('id').primary();
    t.integer('grievance_id').notNullable().references('id').inTable('grievances');
    t.integer('from_level').notNullable();
    t.integer('to_level').notNullable();
    t.timestamp('escalated_at', { useTz: true }).notNullable();
    t.string('reason', 500).nullable();
    t.integer('escalated_by').references('id').inTable('users').nullable(); // null = auto
    // UNIQUE: prevent duplicate escalations
    t.unique(['grievance_id', 'to_level']);
  });

  // attachments
  await knex.schema.createTable('attachments', (t) => {
    t.increments('id').primary();
    t.integer('grievance_id').notNullable().references('id').inTable('grievances');
    t.string('filename', 500).notNullable();
    t.string('original_name', 500).notNullable();
    t.string('mime_type', 100);
    t.integer('size_bytes').nullable();
    t.boolean('is_internal').defaultTo(false);
    t.integer('uploaded_by').references('id').inTable('users').nullable();
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // internal_notes
  await knex.schema.createTable('internal_notes', (t) => {
    t.increments('id').primary();
    t.integer('grievance_id').notNullable().references('id').inTable('grievances');
    t.text('content').notNullable();
    t.integer('author_id').references('id').inTable('users').nullable();
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // grievance_comments (public, contractor-visible)
  await knex.schema.createTable('grievance_comments', (t) => {
    t.increments('id').primary();
    t.integer('grievance_id').notNullable().references('id').inTable('grievances');
    t.integer('author_id').references('id').inTable('users').nullable();
    t.text('content').notNullable();
    t.boolean('is_internal').defaultTo(false);
    t.enu('comment_type', ['note', 'info_request', 'info_reply', 'resolution_reply']).defaultTo('note');
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // notifications_outbox
  await knex.schema.createTable('notifications_outbox', (t) => {
    t.increments('id').primary();
    t.integer('recipient_id').notNullable().references('id').inTable('users');
    t.integer('grievance_id').references('id').inTable('grievances').nullable();
    t.enu('channel', ['in_app', 'email']).defaultTo('in_app');
    t.string('subject', 500).notNullable();
    t.text('body').notNullable();
    t.enu('status', ['pending', 'sent', 'failed']).defaultTo('pending');
    t.boolean('is_read').defaultTo(false);
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
    t.timestamp('sent_at', { useTz: true }).nullable();
  });

  // audit_logs (append-only)
  await knex.schema.createTable('audit_logs', (t) => {
    t.increments('id').primary();
    t.string('entity_type', 100).notNullable(); // 'grievance', 'routing_rule', 'holiday', etc.
    t.integer('entity_id').nullable();
    t.string('action', 100).notNullable(); // 'status_change', 'escalation', 'note_added', etc.
    t.jsonb('old_value').nullable();
    t.jsonb('new_value').nullable();
    t.integer('performed_by').references('id').inTable('users').nullable(); // null = system
    t.timestamp('performed_at', { useTz: true }).notNullable();
    t.boolean('is_internal').defaultTo(false); // internal actions hidden from contractor
    // Hash chain (S5)
    t.string('prev_hash', 64); // SHA-256 hex
    t.string('row_hash', 64); // SHA-256 hex
  });

  // test_clock (single-row table for DEV_MODE time control)
  await knex.schema.createTable('test_clock', (t) => {
    t.increments('id').primary();
    t.timestamp('current_time', { useTz: true }).nullable(); // null = use real time
    t.boolean('is_active').defaultTo(false);
    t.timestamp('updated_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // settings
  await knex.schema.createTable('settings', (t) => {
    t.string('key', 100).primary();
    t.text('value').notNullable();
    t.string('description', 500).nullable();
    t.timestamp('updated_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // leave_records (Variant D)
  await knex.schema.createTable('leave_records', (t) => {
    t.increments('id').primary();
    t.integer('officer_id').notNullable().references('id').inTable('users');
    t.date('from_date').notNullable();
    t.date('to_date').notNullable();
    t.integer('alternate_officer_id').references('id').inTable('users').nullable();
    t.string('reason', 255).nullable();
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  // Insert initial test_clock row
  await knex('test_clock').insert({ is_active: false });

  // Insert settings
  await knex('settings').insert([
    { key: 'working_hours_start', value: '09:30', description: 'Working hours start (IST) - Variant B' },
    { key: 'working_hours_end', value: '18:00', description: 'Working hours end (IST) - Variant B' },
    { key: 'working_hours_per_day', value: '8.5', description: 'Working hours per day - Variant B' },
    { key: 'l1_ack_sla_days', value: '2', description: 'L1 acknowledgement SLA in working days' },
    { key: 'l1_resolve_sla_days', value: '7', description: 'L1 resolution SLA in working days' },
    { key: 'l2_sla_days', value: '5', description: 'L2 resolution SLA in working days' },
    { key: 'l3_sla_days', value: '5', description: 'L3 resolution SLA in working days' },
    { key: 'auto_close_days', value: '10', description: 'Working days after resolution before auto-close' },
    { key: 'reopen_window_days', value: '10', description: 'Working days after resolution to allow reopen' },
    { key: 'duplicate_window_days', value: '30', description: 'Days to look back for duplicate detection' },
    { key: 'duplicate_similarity_threshold', value: '0.4', description: 'pg_trgm similarity threshold for duplicate detection' },
    { key: 'skip_l1_amount_threshold', value: '2500000', description: 'INR amount above which L1 is skipped (Variant A)' },
  ]);

  // Create DB trigger to prevent UPDATE/DELETE on audit_logs
  await knex.raw(`
    CREATE OR REPLACE FUNCTION prevent_audit_modification()
    RETURNS TRIGGER AS $$
    BEGIN
      RAISE EXCEPTION 'audit_logs table is append-only: UPDATE and DELETE are not permitted';
    END;
    $$ LANGUAGE plpgsql;
  `);

  await knex.raw(`
    CREATE TRIGGER audit_logs_no_modify
    BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_modification();
  `);

  // Trigram index for duplicate detection
  await knex.raw(`
    CREATE INDEX IF NOT EXISTS idx_grievances_subject_trgm 
    ON grievances USING gin (subject gin_trgm_ops)
  `);

  // Indexes for common queries
  await knex.raw('CREATE INDEX idx_grievances_company ON grievances(company_id)');
  await knex.raw('CREATE INDEX idx_grievances_status ON grievances(status)');
  await knex.raw('CREATE INDEX idx_grievances_level ON grievances(level)');
  await knex.raw('CREATE INDEX idx_grievances_deadline ON grievances(current_deadline)');
  await knex.raw('CREATE INDEX idx_notifications_recipient ON notifications_outbox(recipient_id, is_read)');
  await knex.raw('CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id)');
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP TRIGGER IF EXISTS audit_logs_no_modify ON audit_logs');
  await knex.raw('DROP FUNCTION IF EXISTS prevent_audit_modification()');

  await knex.schema.dropTableIfExists('leave_records');
  await knex.schema.dropTableIfExists('settings');
  await knex.schema.dropTableIfExists('test_clock');
  await knex.schema.dropTableIfExists('audit_logs');
  await knex.schema.dropTableIfExists('notifications_outbox');
  await knex.schema.dropTableIfExists('grievance_comments');
  await knex.schema.dropTableIfExists('internal_notes');
  await knex.schema.dropTableIfExists('attachments');
  await knex.schema.dropTableIfExists('escalations');
  await knex.schema.dropTableIfExists('pause_ledger');
  await knex.schema.dropTableIfExists('grievances');
  await knex.schema.dropTableIfExists('routing_rules');
  await knex.schema.dropTableIfExists('holidays');
  await knex.schema.dropTableIfExists('users');
  await knex.schema.dropTableIfExists('categories');
  await knex.schema.dropTableIfExists('packages');
  await knex.schema.dropTableIfExists('companies');
}
