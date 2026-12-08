const { execSync } = require('child_process');
const { resolve } = require('path');
const { Client } = require('pg');
require('dotenv').config({ path: resolve(__dirname, '../../../.env') });

module.exports = async function globalSetup() {
  const testUrl =
    process.env.TEST_DATABASE_URL ??
    'postgresql://texthub:texthub@127.0.0.1:5432/texthub_test?schema=public';
  const maintenance = testUrl.replace(/\/texthub_test(\?|$)/, '/texthub$1');
  const client = new Client({ connectionString: maintenance });
  await client.connect();
  const found = await client.query("SELECT 1 FROM pg_database WHERE datname = 'texthub_test'");
  if (found.rowCount === 0) {
    await client.query('CREATE DATABASE texthub_test OWNER texthub');
  }
  await client.end();

  execSync('pnpm exec prisma migrate deploy', {
    cwd: resolve(__dirname, '..'),
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: testUrl },
  });
};
