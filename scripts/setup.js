#!/usr/bin/env node
'use strict';

const fs = require('fs');
const { spawnSync } = require('child_process');
const { Client } = require('pg');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

if (!fs.existsSync(path.join(ROOT, '.env')) && fs.existsSync(path.join(ROOT, '.env.example'))) {
  fs.copyFileSync(path.join(ROOT, '.env.example'), path.join(ROOT, '.env'));
  console.log('Created .env from .env.example');
}
require('dotenv').config({ path: path.join(ROOT, '.env') });

function run(cmd, opts = {}) {
  console.log(`> ${cmd}`);
  const result = spawnSync(cmd, { shell: true, stdio: 'inherit', cwd: ROOT, ...opts });
  if (result.status !== 0) {
    console.error(`Command failed: ${cmd}`);
    process.exit(result.status || 1);
  }
}

async function ensureDatabases() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error('DATABASE_URL not set in .env');
    process.exit(1);
  }
  const dbName = dbUrl.split('/').pop().split('?')[0];
  const testDbUrl = process.env.DATABASE_URL_TEST || dbUrl + '_test';
  const testDbName = testDbUrl.split('/').pop().split('?')[0];

  const adminUrl = dbUrl.replace(/\/[^\/]+$/, '/postgres');
  const client = new Client({ connectionString: adminUrl });
  try {
    await client.connect();

    for (const name of [dbName, testDbName]) {
      const result = await client.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [name]);
      if (result.rows.length === 0) {
        console.log(`Creating database "${name}"...`);
        await client.query(`CREATE DATABASE "${name}"`);
        console.log(`Database "${name}" created.`);
      } else {
        console.log(`Database "${name}" already exists.`);
      }
    }
  } catch (err) {
    console.error(`\n\x1b[31mERROR: Cannot connect to PostgreSQL: ${err.message}\x1b[0m`);
    console.error('\x1b[33mFIX: Make sure PostgreSQL is running and DATABASE_URL in .env is correct.\x1b[0m');
    console.error('  Windows: start PostgreSQL service or run: D:\\pgsql\\bin\\postgres.exe -D D:\\pgsql\\data');
    console.error('  Linux:   sudo systemctl start postgresql');
    console.error('  Mac:     brew services start postgresql@15');
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
}

async function main() {
  console.log('\n=== Rodic Grievance Setup ===\n');

  // Install dependencies
  run('npm install');

  // Ensure DBs exist
  await ensureDatabases();

  // Run migrations on dev and test DBs
  run('node -r ts-node/register ./node_modules/knex/bin/cli.js migrate:latest --knexfile backend/knexfile.js');
  run('node -r ts-node/register ./node_modules/knex/bin/cli.js migrate:latest --knexfile backend/knexfile.js --env test');

  // Run seeds (idempotent)
  run('node -r ts-node/register ./node_modules/knex/bin/cli.js seed:run --knexfile backend/knexfile.js');

  console.log('\n\x1b[32m✓ Setup complete! Run: npm start\x1b[0m\n');
}

main().catch(err => {
  console.error('Setup failed:', err);
  process.exit(1);
});
