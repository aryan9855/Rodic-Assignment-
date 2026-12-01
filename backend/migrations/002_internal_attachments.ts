import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  // Separate table for internal attachments (strictly isolated from contractor queries)
  await knex.schema.createTable('internal_attachments', (t) => {
    t.increments('id').primary();
    t.integer('grievance_id').notNullable().references('id').inTable('grievances').onDelete('CASCADE');
    t.string('filename', 500).notNullable();
    t.string('original_name', 500).notNullable();
    t.string('mime_type', 100);
    t.integer('size_bytes').nullable();
    t.integer('uploaded_by').references('id').inTable('users').nullable();
    t.timestamp('created_at', { useTz: true }).defaultTo(knex.fn.now());
  });

  await knex.raw('CREATE INDEX idx_internal_attachments_grievance ON internal_attachments(grievance_id)');
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('internal_attachments');
}
