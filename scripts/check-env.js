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
  }

  // 3. DATABASE_URL set
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    fail('DATABASE_URL not set', 'Copy .env.example to .env and fill in your PostgreSQL connection string');
    process.exit(1);
  }

  // 3. PostgreSQL reachable
  const adminUrl = dbUrl.replace(/\/[^\/]+$/, '/postgres');
  const adminClient = new Client({ connectionString: adminUrl });
  try {
    await adminClient.connect();
    pass('PostgreSQL reachable');

    // 4. Database exists
    const dbName = dbUrl.split('/').pop().split('?')[0];
    const result = await adminClient.query(
      `SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]
    );
    if (result.rows.length > 0) {
      pass(`Database "${dbName}" exists`);
    } else {
      fail(
        `Database "${dbName}" does not exist`,
        `Run: npm run setup  (or manually: createdb ${dbName})`
      );
    }

    await adminClient.end();

    // 5. Migrations applied (only if DB exists)
    if (result.rows.length > 0) {
      const dbClient = new Client({ connectionString: dbUrl });
      try {
        await dbClient.connect();
        const migResult = await dbClient.query(
          `SELECT COUNT(*) FROM information_schema.tables WHERE table_name = 'knex_migrations'`
        );
        if (parseInt(migResult.rows[0].count) > 0) {
          const countResult = await dbClient.query('SELECT COUNT(*) FROM knex_migrations');
          pass(`Migrations applied (${countResult.rows[0].count} migrations)`);
        } else {
          fail('Migrations not applied', 'Run: npm run setup  (or: cd backend && npx knex migrate:latest)');
        }
        await dbClient.end();
      } catch (err) {
        fail(`Could not check migrations: ${err.message}`, 'Run: npm run setup');
      }
    }
  } catch (err) {
    fail(
      `PostgreSQL not reachable: ${err.message}`,
      'Start PostgreSQL: on Windows run "net start postgresql-x64-15" or start the service from Services panel'
    );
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
