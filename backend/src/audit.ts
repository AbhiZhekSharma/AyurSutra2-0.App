import { AuditAction, Prisma } from '@prisma/client';

export async function audit(
  db: Pick<Prisma.TransactionClient, 'auditLog'>,
  action: AuditAction,
  actorId?: string,
  subjectId?: string,
) {
  await db.auditLog.create({ data: { action, actorId, subjectId }, select: { id: true } });
}
