const { spawnSync } = require('node:child_process');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { parseEnv } = require('node:util');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
async function main() {
  const backend = path.resolve(__dirname, '..');
  const env = parseEnv(readFileSync(path.join(backend, '.env'), 'utf8'));
  const source = new URL(env.DATABASE_URL);
  if (source.hostname !== '127.0.0.1' || source.port !== '5432' || source.pathname !== '/ayursutra' || source.search || source.hash) throw new Error();
  const stamp = new Date().toISOString().replace(/[^0-9]/g, '');
  const restoredName = 'ayursutra_restore_' + stamp;
  const remote = '/tmp/ayursutra-' + stamp + '.dump';
  const directory = path.join(backend, '../.ayursutra-local/backups');
  mkdirSync(directory, { recursive: true });
  const local = path.join(directory, 'ayursutra-' + stamp + '.dump');
  const docker = 'C:/Program Files/Docker/Docker/resources/bin/docker.exe';
  function run(args) {
    const result = spawnSync(docker, args, { encoding: 'utf8', timeout: 60000, windowsHide: true, maxBuffer: 4*1024*1024 });
    if (result.status !== 0 || result.error) throw new Error('Local backup command failed or timed out');
  }
  run(['exec', 'ayursutra-postgres', 'sh', '-c', 'pg_dump -U "$POSTGRES_USER" -d ayursutra -Fc -f "$1"', '_', remote]);
  run(['cp', 'ayursutra-postgres:' + remote, local]);
  run(['exec', 'ayursutra-postgres', 'pg_restore', '--list', remote]);
  run(['exec', 'ayursutra-postgres', 'sh', '-c', 'createdb -U "$POSTGRES_USER" --template=template0 "$1"', '_', restoredName]);
  run(['exec', 'ayursutra-postgres', 'sh', '-c', 'pg_restore -U "$POSTGRES_USER" --exit-on-error --single-transaction --no-owner --no-privileges -d "$1" "$2"', '_', restoredName, remote]);
  const target = new URL(source); target.pathname = '/' + restoredName;
  const live = new PrismaClient({datasourceUrl: source.href});
  const restored = new PrismaClient({datasourceUrl: target.href});
  const tables = ['user','accountLink','patientProfile','doctorProfile','clinic','clinicRoom','clinicResource','therapyType','availability','appointment','treatmentPlan','treatmentMilestone','therapySession','symptomReport','clinicalObservation','prescription'];
  try {
    for (const table of tables) {
      if (await live[table].count() !== await restored[table].count()) throw new Error('Restored count differs');
    }
    const history = 'SELECT migration_name, checksum FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name';
    const migrations = await restored.$queryRawUnsafe(history);
    if (!migrations.length || JSON.stringify(migrations) !== JSON.stringify(await live.$queryRawUnsafe(history))) throw new Error('Unexpected restored migration history');
    // A rejected DELETE demonstrates the restored append-only audit trigger without modifying records.
    let blocked = false;
    try { await restored.$executeRawUnsafe('DELETE FROM "AuditLog" WHERE false'); } catch { blocked = true; }
    if (!blocked) throw new Error('Restored audit protection missing');
    writeFileSync(path.join(directory, 'verification-' + stamp + '.json'), JSON.stringify({ backup: path.basename(local), restoredDatabase: restoredName, matchingTables: tables.length, migrations: migrations.length, auditMutationBlocked: true }, null, 2), { mode: 0o600 });
    console.log('Local dump restored into a new isolated database. Table counts, source migration history and audit immutability verified. Original database untouched; backup/restore evidence remains private in .ayursutra-local/backups.');
  } finally { await live.$disconnect(); await restored.$disconnect(); }
}
main().catch(() => { console.error('Backup verification failed or timed out. Original database was not reset; inspect the private backup directory before retrying.'); process.exitCode = 1; });

