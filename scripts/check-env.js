#!/usr/bin/env node
'use strict';

require('dotenv').config();
const { Client } = require('pg');

const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RESET = '\x1b[0m';

let failures = 0;

function pass(msg) { console.log(`${GREEN}✓${RESET} ${msg}`); }
function fail(msg, fix) {
  console.log(`${RED}✗${RESET} ${msg}`);
  console.log(`  ${YELLOW}FIX:${RESET} ${fix}`);
  failures++;
}

async function main() {
  console.log('\n=== Environment Check ===\n');

  // 1. Node version
  const nodeVersion = parseInt(process.version.slice(1).split('.')[0]);
  if (nodeVersion >= 20) {
    pass(`Node.js ${process.version}`);
  } else {
    fail(
      `Node.js ${process.version} is too old (need >= 20)`,
      'Install Node.js 20+ from https://nodejs.org or use nvm: nvm install 20 && nvm use 20'
    );
  }

  // 2. Production safety checks
  if (process.env.NODE_ENV === 'production') {
    const secret = process.env.JWT_SECRET || '';
    if (!secret || secret.startsWith('change_this_') || secret.length < 32) {
      fail('JWT_SECRET is missing or insecure for production', 'Set a 32+ char random JWT_SECRET in .env');
    } else {
      pass('JWT_SECRET configured for production');
    }
    if (process.env.DEV_MODE === 'true') {
      fail('DEV_MODE=true is enabled in production', 'Set DEV_MODE=false in .env before deploying');
    } else {
      pass('DEV_MODE is off');
    }
    if (process.env.ENABLE_TEST_CLOCK === 'true') {
      console.log(`${YELLOW}⚠ Test clock is enabled; use only with disposable demo data.${RESET}`);
    }
    if (process.env.ENABLE_EMAIL_NOTIFICATIONS === 'true') {
      if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
        fail(
          'Resend email notifications are enabled but credentials are missing',
          'Set RESEND_API_KEY and RESEND_FROM_EMAIL in Render',
        );
      } else {
        pass('Resend email notifications configured');
      }
    }
  }

  // 3. DATABASE_URL set
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    fail('DATABASE_URL not set', 'Copy .env.example to .env and fill in your PostgreSQL connection string');
    process.exit(1);
  }

  // 3. PostgreSQL reachable
  const dbClient = new Client({ connectionString: dbUrl });
  let connected = false;
  try {
    await dbClient.connect();
    connected = true;
    pass('PostgreSQL reachable');

    // Connecting to the configured database also proves it exists.
    const databaseResult = await dbClient.query('SELECT current_database() AS name');
    pass(`Database "${databaseResult.rows[0].name}" exists`);

    // 4. Migrations applied
    const migResult = await dbClient.query(
      `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'knex_migrations'`
    );
    if (parseInt(migResult.rows[0].count, 10) > 0) {
      const countResult = await dbClient.query('SELECT COUNT(*) FROM knex_migrations');
      pass(`Migrations applied (${countResult.rows[0].count} migrations)`);
    } else {
      fail('Migrations not applied', 'Run: npm run setup  (or: cd backend && npx knex migrate:latest)');
    }
  } catch (err) {
    fail(
      `PostgreSQL check failed: ${err.message}`,
      'Check DATABASE_URL and ensure the configured PostgreSQL database is reachable'
    );
  } finally {
    if (connected) await dbClient.end();
  }

  console.log('');
  if (failures > 0) {
    console.log(`${RED}${failures} check(s) failed. Fix the above issues and re-run.${RESET}`);
    process.exit(1);
  } else {
    console.log(`${GREEN}All checks passed!${RESET}`);
  }
}

main().catch(err => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
