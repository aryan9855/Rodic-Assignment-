#!/usr/bin/env node
'use strict';

require('dotenv').config();
const { spawnSync } = require('child_process');
const { Client } = require('pg');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function run(cmd, opts = {}) {
  console.log(`> ${cmd}`);
  const result = spawnSync(cmd, { shell: true, stdio: 'inherit', cwd: ROOT, ...opts });
  if (result.status !== 0) {
    console.error(`Command failed: ${cmd}`);
    process.exit(result.status || 1);
  }
}

async function dropAndCreate(dbName, adminUrl) {
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  // Terminate existing connections
  await client.query(`
    SELECT pg_terminate_backend(pid)
    FROM pg_stat_activity
    WHERE datname = $1 AND pid <> pg_backend_pid()
  `, [dbName]);
  await client.query(`DROP DATABASE IF EXISTS "${dbName}"`);
  await client.query(`CREATE DATABASE "${dbName}"`);
  await client.end();
  console.log(`Database "${dbName}" dropped and recreated.`);
}

async function main() {
  console.log('\n=== Rodic Grievance Reset ===\n');
  const dbUrl = process.env.DATABASE_URL;
  const dbName = dbUrl.split('/').pop().split('?')[0];
  const adminUrl = dbUrl.replace(/\/[^\/]+$/, '/postgres');

  await dropAndCreate(dbName, adminUrl);

  run('node -r ts-node/register ./node_modules/knex/bin/cli.js migrate:latest --knexfile backend/knexfile.js');
  run('node -r ts-node/register ./node_modules/knex/bin/cli.js seed:run --knexfile backend/knexfile.js');

  console.log('\n\x1b[32m✓ Reset complete!\x1b[0m\n');
}

main().catch(err => {
  console.error('Reset failed:', err);
  process.exit(1);
});
