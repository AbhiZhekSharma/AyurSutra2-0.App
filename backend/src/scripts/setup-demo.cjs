const { PrismaClient } = require('@prisma/client');
const { randomBytes, randomUUID } = require('node:crypto');
const { readFileSync, writeFileSync, existsSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');
const { hashPassword } = require('../../dist/auth/auth');

async function main() {
  const backend = path.resolve(__dirname, '../..');
  const environment = parseEnv(readFileSync(path.join(backend, '.env'), 'utf8'));
  const target = new URL(environment.DATABASE_URL);
  if (process.env.NODE_ENV === 'production' || environment.NODE_ENV === 'production' || target.hostname !== '127.0.0.1' || target.port !== '5432' || target.pathname !== '/ayursutra' || target.search || target.hash) throw new Error('Local demo database required');
  const file = path.join(backend, '../.ayursutra-local/demo-accounts.json');
  const db = new PrismaClient({ datasourceUrl: target.href });
  try {
    if (existsSync(file)) {
      const saved = JSON.parse(readFileSync(file, 'utf8'));
      for (const [role, account] of Object.entries(saved.accounts)) {
        const user = await db.user.findUnique({ where: { id: account.id } });
        if (!user || user.email !== account.email || user.role !== role || !user.active) throw new Error('Demo state changed');
      }
      console.log('Existing private demo account file verified. No account or password was changed.');
      return;
    }
    const tag = randomUUID().slice(0, 8);
    const password = randomBytes(24).toString('base64url');
    const passwordHash = await hashPassword(password);
    const accounts = await db.$transaction(async tx => {
      const result = {};
      for (const role of ['PATIENT', 'DOCTOR', 'ADMIN']) {
        const email = `demo-${role.toLowerCase()}-${tag}@example.test`;
        const user = await tx.user.create({ data: { email, passwordHash, role, verifiedAt: role === 'DOCTOR' ? new Date() : null } });
        result[role] = { id: user.id, email };
      }
      const clinic = await tx.clinic.create({ data: { name: `[Synthetic demo ${tag}] Ayurveda clinic`, timeZone: 'Asia/Kolkata', rooms: { create: { name: 'Synthetic therapy room' } }, resources: { create: { name: 'Synthetic therapy resource' } } } });
      await tx.patientProfile.create({ data: { userId: result.PATIENT.id, displayName: '[Synthetic demo] Patient', timeZone: 'Asia/Kolkata' } });
      await tx.doctorProfile.create({ data: { userId: result.DOCTOR.id, displayName: '[Synthetic demo] Practitioner', credentialReference: 'LOCAL DEMO ONLY — NOT A REAL PRACTITIONER', specializations: ['Synthetic demonstration'], languages: ['en', 'hi'], clinicId: clinic.id, consultationMinutes: 30 } });
      const start = new Date(); start.setUTCDate(start.getUTCDate()+1); start.setUTCHours(8,0,0,0);
      const end = new Date(start.getTime()+8*60*60_000);
      await tx.availability.create({ data: { doctorId: result.DOCTOR.id, startsAt: start, endsAt: end, timeZone: 'UTC' } });
      const appointment = await tx.appointment.create({ data: { patientId: result.PATIENT.id, doctorId: result.DOCTOR.id, startsAt: start, endsAt: new Date(start.getTime()+30*60_000), status: 'CONFIRMED' } });
      const plan = await tx.treatmentPlan.create({ data: { appointmentId: appointment.id, title: '[Synthetic demo] Three-phase care journey' } });
      for (const phase of ['PURVAKARMA','PRADHANAKARMA','PASCHATKARMA']) {
        await tx.treatmentMilestone.create({ data: { planId: plan.id, phase, title: `[Synthetic demo] ${phase} milestone` } });
        await tx.therapyType.create({ data: { name: `[Synthetic demo ${tag}] ${phase}`, phase, durationMinutes: 30 } });
      }
      await tx.auditLog.create({ data: { action: 'ADMIN_BOOTSTRAPPED', actorId: result.ADMIN.id, subjectId: result.ADMIN.id } });
      return result;
    });
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ synthetic: true, createdAt: new Date().toISOString(), password, accounts }, null, 2), { flag: 'wx', mode: 0o600 });
    console.log('Synthetic demo accounts and care journey created. Credentials remain only in .ayursutra-local/demo-accounts.json.');
  } finally { await db.$disconnect(); }
}
main().catch(() => { console.error('Demo setup could not finish. Check local service health and the private demo file; existing records were not overwritten.'); process.exitCode = 1; });
