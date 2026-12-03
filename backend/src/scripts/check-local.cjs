const { readFileSync, readdirSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { parseEnv } = require('node:util');
const { PrismaClient } = require('@prisma/client');
const path = require('node:path');

async function main() {
  const root = path.resolve(__dirname, '../..');
  const environment = parseEnv(readFileSync(path.join(root, '.env'), 'utf8'));
  const target = new URL(environment.DATABASE_URL);
  if (target.hostname !== '127.0.0.1' || target.port !== '5432' || target.pathname !== '/ayursutra' || target.search || target.hash) {
    throw new Error('Expected the dedicated local database');
  }
  const db = new PrismaClient({ datasourceUrl: target.href });
  try {
    const applied = await db.$queryRaw`SELECT migration_name, checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name`;
    const migrationRoot = path.join(root, 'prisma/migrations');
    for (const migration of applied) {
      const sql = readFileSync(path.join(migrationRoot, migration.migration_name, 'migration.sql'), 'utf8');
      const hashes = [sql, sql.replace(/\r\n/g, '\n'), sql.replace(/\r?\n/g, '\r\n')].map(value => createHash('sha256').update(value).digest('hex'));
      if (!hashes.includes(migration.checksum)) throw new Error('Applied migration checksum differs');
    }
    const pending = readdirSync(migrationRoot, { withFileTypes: true }).filter(entry => entry.isDirectory() && !applied.some(migration => migration.migration_name === entry.name)).map(entry => entry.name);
    const migrations = applied.map(({ migration_name }) => ({ migration_name }));
    const [users, appointments, plans, sessions] = await Promise.all([
      db.user.groupBy({ by: ['role'], _count: true }),
      db.appointment.count(), db.treatmentPlan.count(), db.session.count(),
    ]);
    console.log(JSON.stringify({ database: 'ayursutra', migrations, appliedChecksumsMatch: true, pending, counts: { users, appointments, plans, sessions } }, null, 2));
  } finally {
    await db.$disconnect();
  }
}
main().catch(() => { console.error('Local database inspection failed. Check configuration and service health.'); process.exitCode = 1; });
