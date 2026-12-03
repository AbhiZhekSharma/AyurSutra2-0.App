const { readFileSync } = require('node:fs');
const { parseEnv } = require('node:util');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

const backend = path.resolve(__dirname, '..');
const configured = parseEnv(readFileSync(path.join(backend, '.env'), 'utf8'));
const database = new URL(configured.DATABASE_URL);
if (database.hostname !== '127.0.0.1' || database.port !== '5432' ||
    database.pathname !== '/ayursutra' || database.search || database.hash) {
  throw new Error('Expected the local development database configuration');
}
database.pathname = '/ayursutra_test';
const result = spawnSync(process.execPath, [
  '--test', '--test-reporter=dot', '--test-timeout=135000', 'test/baseline.test.cjs',
], {
  cwd: backend,
  env: { ...process.env, NODE_ENV: 'test', TEST_DATABASE_URL: database.href },
  stdio: 'inherit',
  timeout: 150000,
});
process.exitCode = result.status ?? 1;
