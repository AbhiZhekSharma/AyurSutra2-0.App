import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { CareReminder, Prisma } from '@prisma/client';
import { Database } from '../auth/auth';
import { deliverInApp } from './delivery';

export const activities = ['ACTIVITY','YOGA','VYAYAM','PRANAYAMA','AHARA','VIHARA','DINACHARYA','HYDRATION'] as const;
export const wellness = ['MORNING','EVENING','CHECK_IN','HYDRATION'] as const;
export const conditionCare = 'CONDITION_CARE';
export const categories = [...new Set([...activities, ...wellness, 'MEDICATION','THERAPY','PREPARATION','RECOVERY','FOLLOW_UP','REPORT',conditionCare])];
export const defaults = { language: 'en', zone: 'Asia/Kolkata', quietStart: '22:00', quietEnd: '07:00', categories: [] as string[] };

export function quietUntil(now: Date, zone: string, start: string, end: string) {
  if (start === end) return null;
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  function quiet(at: Date) {
    const local = clock.format(at);
    return start < end ? local >= start && local < end : local >= start || local < end;
  }
  if (!quiet(now)) return null;
  // Advance over real instants, including a skipped or repeated local hour.
  const minute = Math.floor(now.getTime() / 60000);
  for (let i = 1; i <= 26 * 60; i++) {
    const candidate = new Date((minute + i) * 60000);
    if (!quiet(candidate)) return candidate;
  }
  throw new Error('Quiet hours could not be resolved');
}

type Source = Pick<CareReminder, 'planId'|'source'|'category'|'userId'|'patientInstructions'>;
export async function approved(tx: Prisma.TransactionClient, job: Source) {
  if (!job.planId) {
    if (!wellness.some(kind => kind === job.category) || job.source !== 'self') return false;
    return job.category !== 'HYDRATION' || !await tx.treatmentPlan.count({where:{appointment:{patientId:job.userId},restrictions:{not:null}}});
  }
  const plan = await tx.treatmentPlan.findFirst({
    where: { id: job.planId, appointment: { patientId: job.userId, status: { in: ['COMPLETED','CONFIRMED'] } } },
    include: { appointment: { select: { doctorId: true, startsAt: true } } },
  });
  if (!plan) return false;
  const where = { id: job.source, planId: plan.id };
  switch (job.category) {
    case conditionCare: return job.source === plan.id && Boolean(job.patientInstructions?.trim()) &&
      Boolean(await tx.user.findFirst({
        where: { id: plan.appointment.doctorId, role: 'DOCTOR', active: true, verifiedAt: { not: null } },
        select: { id: true },
      }));
    case 'PREPARATION': return job.source === plan.id && !!plan.preparationInstructions;
    case 'RECOVERY': return job.source === plan.id && !!plan.recoveryInstructions;
    case 'FOLLOW_UP': return !!await tx.appointment.findFirst({
      where: { id: job.source, patientId: job.userId, doctorId: plan.appointment.doctorId, therapySession: null,
        status: 'CONFIRMED', startsAt: { gt: new Date(), gte: plan.appointment.startsAt } },
      select: { id: true },
    });
    case 'REPORT': return !!await tx.clinicalObservation.findFirst({ where, select: { id: true } });
    case 'MEDICATION': return !!await tx.prescription.findFirst({ where, select: { id: true } });
    case 'THERAPY': return !!await tx.therapySession.findFirst({ where: { ...where, reservation: { status: 'CONFIRMED', startsAt: { gt: new Date() } } }, select: { id: true } });
    default: return !!await tx.dailyActivity.findFirst({ where: { ...where, category: job.category, completedAt: null, skippedAt: null }, select: { id: true } });
  }
}

@Injectable()
export class CareWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly db: Database) {}
  onModuleInit() {
    if (process.env.NODE_ENV !== 'test') this.timer = setInterval(() => void this.tick(), 15000);
    this.timer?.unref();
  }
  onModuleDestroy() { clearInterval(this.timer); }
  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      for (let i = 0; i < 30 && await this.deliverOne(); i++) { /* bounded drain */ }
    } catch { console.warn('Care reminder worker could not access the queue'); }
    finally { this.running = false; }
  }
  async deliverOne(now = new Date()) {
    let claimed: string | undefined;
    try {
      return await this.db.$transaction(async tx => {
        const [job] = await tx.$queryRaw<CareReminder[]>`SELECT * FROM "CareReminder" WHERE status = 'PENDING' AND "dueAt" <= ${now} ORDER BY "dueAt", id LIMIT 1 FOR UPDATE SKIP LOCKED`;
        if (!job) return false;
        claimed = job.id;
        const prefs = await tx.carePreferences.findFirst({ where: { userId: job.userId, user: {active:true} } });
        const allowed = prefs?.categories.includes(job.category) && await approved(tx, job);
        const defer = prefs && allowed && quietUntil(now, prefs.zone, prefs.quietStart, prefs.quietEnd);
        if (allowed && !defer) await deliverInApp(tx, job, now);
        await tx.careReminder.update({ where: { id: job.id }, data: defer ? { dueAt: defer } : { status: allowed ? 'DELIVERED' : 'CANCELLED', attempts: { increment: 1 } } });
        return true;
      });
    } catch (err) {
      if (!claimed) throw err;
      await this.db.$executeRaw`UPDATE "CareReminder" SET attempts = attempts + 1, status = CASE WHEN attempts >= 4 THEN 'FAILED' ELSE 'PENDING' END, "dueAt" = now() + interval '1 minute' * power(2, attempts) WHERE id = ${claimed} AND status = 'PENDING' AND "dueAt" <= ${now}`;
      return true;
    }
  }
}
