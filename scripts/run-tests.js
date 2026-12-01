#!/usr/bin/env node
'use strict';

require('dotenv').config();
const { spawnSync } = require('child_process');
const { Client } = require('pg');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function run(cmd, opts = {}) {
  const result = spawnSync(cmd, { shell: true, stdio: 'inherit', cwd: ROOT, ...opts });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

async function ensureTestDb() {
  const testUrl = process.env.DATABASE_URL_TEST || (process.env.DATABASE_URL + '_test');
  if (!testUrl) {
    console.error('DATABASE_URL or DATABASE_URL_TEST not set in .env');
    process.exit(1);
  }
  const dbName = testUrl.split('/').pop().split('?')[0];
  const adminUrl = testUrl.replace(/\/[^\/]+$/, '/postgres');

  const client = new Client({ connectionString: adminUrl });
  try {
    await client.connect();
    const res = await client.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
    if (res.rows.length === 0) {
      console.log(`Creating test database "${dbName}"...`);
      await client.query(`CREATE DATABASE "${dbName}"`);
    }
  } catch (err) {
    console.error(`Cannot connect to PostgreSQL to prepare test DB: ${err.message}`);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
}

async function main() {
  await ensureTestDb();
  run('node -r ts-node/register ./node_modules/knex/bin/cli.js migrate:latest --knexfile backend/knexfile.js --env test');
  run('node -r ts-node/register ./node_modules/knex/bin/cli.js seed:run --knexfile backend/knexfile.js --env test');

  const extraArgs = process.argv.slice(2).join(' ');
  run(`npm run test --workspace=backend -- ${extraArgs}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
