import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, HttpCode, Module, NotFoundException, Param, Post, Req } from '@nestjs/common';
import { NotificationKind, Prisma } from '@prisma/client';
import { IsISO8601, Matches } from 'class-validator';
import { IncomingMessage } from 'node:http';
import { AuthModule, AuthService, Database } from '../auth/auth';
import { uuidPattern } from '../request.dto';
import { CareWorker } from './care-worker';
import { CareRemindersController } from './care-reminders';

export async function notify(db: Pick<Prisma.TransactionClient, 'notification'>, userId: string, kind: Exclude<NotificationKind, 'MEDICATION_REMINDER'>) {
  await db.notification.create({ data: { userId, kind }, select: { id: true } });
}

class ReminderDto {
  @Matches(uuidPattern)
  prescriptionId!: string;

  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/Z$/)
  remindAt!: string;
}

@Controller('notifications')
class NotificationsController {
  constructor(private readonly auth: AuthService, private readonly db: Database) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async inbox(@Req() request: IncomingMessage) {
    const user = await this.auth.current(request);
    const now = new Date();
    const select = { id: true, kind: true, availableAt: true, readAt: true, reminder: { select: { category: true, patientInstructions: true } } } as const;
    const [recent, upcoming] = await Promise.all([
      this.db.notification.findMany({ where: { userId: user.id, availableAt: { lte: now },
        OR: [{ kind: { not: 'MEDICATION_REMINDER' } }, { readAt: null }, { readAt: { gte: this.db.notification.fields.availableAt } }],
      },
        orderBy: [{ availableAt: 'desc' }, { id: 'desc' }], take: 50, select }),
      this.db.notification.findMany({ where: { userId: user.id, kind: 'MEDICATION_REMINDER', availableAt: { gt: now }, readAt: null },
        orderBy: [{ availableAt: 'asc' }, { id: 'asc' }], take: 50, select }),
    ]);
    const prefs = user.role === 'PATIENT' && await this.db.carePreferences.findUnique({where:{userId:user.id},select:{language:true}});
    return { recent, upcoming, reminderLanguage: prefs ? prefs.language : undefined };
  }

  @Post('medication-reminders')
  @Header('Cache-Control', 'no-store')
  async remind(@Req() request: IncomingMessage, @Body() body: ReminderDto) {
    const user = await this.auth.current(request);
    if (user.role !== 'PATIENT') throw new ForbiddenException();
    const availableAt = new Date(body.remindAt);
    const now = Date.now();
    if (!Number.isFinite(+availableAt) || +availableAt <= now || +availableAt > now + 365 * 86400000) {
      throw new BadRequestException('Choose a future time within one year');
    }
    const prescription = await this.db.prescription.findFirst({
      where: { id: body.prescriptionId, plan: { appointment: { patientId: user.id, status: { in: ['CONFIRMED', 'COMPLETED'] } } } }, select: { id: true },
    });
    if (!prescription) throw new NotFoundException();
    const identity = { userId: user.id, prescriptionId: prescription.id, availableAt };
    return this.db.notification.upsert({
      where: { userId_prescriptionId_availableAt: identity },
      create: { ...identity, kind: 'MEDICATION_REMINDER' }, update: { readAt: null },
      select: { id: true, availableAt: true },
    });
  }

  @Post(':id/read')
  @HttpCode(204)
  async markRead(@Req() request: IncomingMessage, @Param('id') id: string) {
    const user = await this.auth.current(request);
    if (!uuidPattern.test(id)) throw new BadRequestException();
    const { count } = await this.db.notification.updateMany({ where: { id, userId: user.id, readAt: null }, data: { readAt: new Date() } });
    if (!count && !await this.db.notification.findFirst({ where: { id, userId: user.id }, select: { id: true } })) {
      throw new NotFoundException();
    }
  }

  @Post(':id/cancel')
  @HttpCode(204)
  async cancel(@Req() request: IncomingMessage, @Param('id') id: string) {
    const user = await this.auth.current(request);
    if (user.role !== 'PATIENT') throw new ForbiddenException();
    if (!uuidPattern.test(id)) throw new BadRequestException();
    const now = new Date();
    const where = { id, userId: user.id, kind: 'MEDICATION_REMINDER' as const, availableAt: { gt: now } };
    const { count } = await this.db.notification.updateMany({ where: { ...where, readAt: null }, data: { readAt: now } });
    if (!count && !await this.db.notification.findFirst({ where, select: { id: true } })) throw new NotFoundException();
  }
}

@Module({ imports: [AuthModule], controllers: [CareRemindersController, NotificationsController], providers: [CareWorker] })
export class NotificationsModule {}
