import { Prisma, PrismaClient } from '@prisma/client';
import { audit } from '../audit';
import { hashPassword, parseCredentials } from '../auth/auth';
import { loadConfig } from '../config';

async function main() {
  loadConfig();
  const { email, password } = parseCredentials({
    email: process.env.BOOTSTRAP_ADMIN_EMAIL, password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
  });

  const db = new PrismaClient();
  try {
    const passwordHash = await hashPassword(password);
    await db.$transaction(async (tx) => {
      const existing = await tx.user.count({ where: { OR: [{ role: 'ADMIN' }, { email }] } });
      if (existing) throw new Error('Bootstrap requires a new email and a database with no admin');
      const admin = await tx.user.create({ data: { email, passwordHash, role: 'ADMIN' }, select: { id: true } });
      await audit(tx, 'ADMIN_BOOTSTRAPPED', admin.id, admin.id);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    console.log('First administrator created. Clear the bootstrap values from the shell.');
  } finally {
    await db.$disconnect();
  }
}

main().catch(() => {
  console.error('Administrator bootstrap failed. Confirm the local configuration, bootstrap credentials, and absence of an existing admin.');
  process.exitCode = 1;
});
