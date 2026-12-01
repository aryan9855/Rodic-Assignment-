const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

const envLocalPath = path.resolve(__dirname, '../.env.local');
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envLocalPath)) dotenv.config({ path: envLocalPath });
if (fs.existsSync(envPath)) dotenv.config({ path: envPath });

function withSsl(url) {
  const useSsl =
    process.env.DATABASE_SSL === 'true' ||
    (process.env.DATABASE_SSL !== 'false' &&
      typeof url === 'string' &&
      (url.includes('sslmode=require') || url.includes('.neon.tech')));
  if (useSsl) {
    return { connectionString: url, ssl: { rejectUnauthorized: false } };
  }
  return url;
}

const prodMigrationsDir = path.resolve(__dirname, 'dist/migrations');
const prodSeedsDir = path.resolve(__dirname, 'dist/seeds');
const useCompiledProd = fs.existsSync(prodMigrationsDir);

const config = {
  development: {
    client: 'pg',
    connection: withSsl(process.env.DATABASE_URL),
    migrations: {
      directory: path.resolve(__dirname, 'migrations'),
      tableName: 'knex_migrations',
      extension: 'ts',
      loadExtensions: ['.ts', '.js'],
    },
    seeds: {
      directory: path.resolve(__dirname, 'seeds'),
      extension: 'ts',
      loadExtensions: ['.ts', '.js'],
    },
    pool: { min: 2, max: 10 },
  },
  test: {
    client: 'pg',
    connection: withSsl(process.env.DATABASE_URL_TEST || process.env.DATABASE_URL + '_test'),
    migrations: {
      directory: path.resolve(__dirname, 'migrations'),
      tableName: 'knex_migrations',
      extension: 'ts',
      loadExtensions: ['.ts', '.js'],
    },
    seeds: {
      directory: path.resolve(__dirname, 'seeds'),
      extension: 'ts',
      loadExtensions: ['.ts', '.js'],
    },
    pool: { min: 2, max: 10 },
  },
  production: {
    client: 'pg',
    connection: withSsl(process.env.DATABASE_URL),
    migrations: {
      directory: useCompiledProd ? prodMigrationsDir : path.resolve(__dirname, 'migrations'),
      tableName: 'knex_migrations',
      extension: useCompiledProd ? 'js' : 'ts',
      loadExtensions: useCompiledProd ? ['.js'] : ['.ts', '.js'],
    },
    seeds: {
      directory: fs.existsSync(prodSeedsDir) ? prodSeedsDir : path.resolve(__dirname, 'seeds'),
      extension: fs.existsSync(prodSeedsDir) ? 'js' : 'ts',
      loadExtensions: fs.existsSync(prodSeedsDir) ? ['.js'] : ['.ts', '.js'],
    },
    pool: { min: 2, max: 10 },
  },
};

module.exports = config;
