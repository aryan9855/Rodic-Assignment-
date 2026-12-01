import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.alterTable('notifications_outbox', (table) => {
    table.integer('delivery_attempts').notNullable().defaultTo(0);
    table.text('last_delivery_error').nullable();
    table.timestamp('next_attempt_at', { useTz: true }).nullable();
    table.timestamp('claimed_at', { useTz: true }).nullable();
  });

  await knex.raw(
    "CREATE INDEX idx_email_delivery_pending ON notifications_outbox(channel, status, next_attempt_at) WHERE channel = 'email'",
  );
}

export async function down(knex: Knex): Promise<void> {
  await knex.raw('DROP INDEX IF EXISTS idx_email_delivery_pending');
  await knex.schema.alterTable('notifications_outbox', (table) => {
    table.dropColumn('claimed_at');
    table.dropColumn('next_attempt_at');
    table.dropColumn('last_delivery_error');
    table.dropColumn('delivery_attempts');
  });
}
