import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../auth/auth';

async function main() {
  const database = process.env.DATABASE_URL && URL.canParse(process.env.DATABASE_URL) ? new URL(process.env.DATABASE_URL) : null;
  if (process.env.NODE_ENV !== 'development' || !database || !['localhost', '127.0.0.1', '[::1]'].includes(database.hostname) ||
    database.pathname !== '/ayursutra' || database.search || database.hash) {
    throw new Error('Synthetic fixtures require the dedicated local development database');
  }
  const devPassword = process.env.DEV_SEED_PASSWORD;
  if (!devPassword || devPassword.length < 12 || devPassword.length > 128) {
    throw new Error('Set DEV_SEED_PASSWORD to a development-only password of 12–128 characters');
  }

  const db = new PrismaClient();
  try {
    const passwordHash = await hashPassword(devPassword);

    await db.user.upsert({
      where: { email: 'admin@ayursutra.local' },
      update: {},
      create: { email: 'admin@ayursutra.local', passwordHash, role: 'ADMIN', active: true },
    });

    const verifiedDoctor = await db.user.upsert({
      where: { email: 'dr.ananya@ayursutra.local' },
      update: {},
      create: {
        email: 'dr.ananya@ayursutra.local',
        passwordHash,
        role: 'DOCTOR',
        active: true,
        verifiedAt: new Date(),
      },
    });

    await db.user.upsert({
      where: { email: 'dr.pending@ayursutra.local' },
      update: {},
      create: {
        email: 'dr.pending@ayursutra.local',
        passwordHash,
        role: 'DOCTOR',
        active: true,
        verifiedAt: null,
      },
    });

    await db.user.upsert({
      where: { email: 'patient@ayursutra.local' },
      update: {},
      create: { email: 'patient@ayursutra.local', passwordHash, role: 'PATIENT', active: true },
    });

    const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    futureStart.setUTCMinutes(0, 0, 0);
    const futureEnd = new Date(futureStart.getTime() + 4 * 60 * 60 * 1000);

    if (verifiedDoctor.role !== 'DOCTOR' || !verifiedDoctor.active || !verifiedDoctor.verifiedAt) {
      throw new Error('The synthetic doctor account is unavailable');
    }
    const existingWindow = await db.availability.findFirst({
      where: { doctorId: verifiedDoctor.id, endsAt: { gt: new Date() } },
    });
    if (!existingWindow) {
      await db.availability.create({
        data: { doctorId: verifiedDoctor.id, startsAt: futureStart, endsAt: futureEnd },
      });
    }

    console.log('Synthetic development accounts ready (.local domain, non-production only).');
  } finally {
    await db.$disconnect();
  }
}

main().catch(() => {
  console.error('Seed failed. Confirm the local development database, a development-only password, and the synthetic account state.');
  process.exitCode = 1;
});
