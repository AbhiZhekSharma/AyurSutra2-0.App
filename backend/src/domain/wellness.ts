import { Body, ConflictException, Controller, ForbiddenException, Get, Header, Post, Put, Req } from '@nestjs/common';
import { IsIn, IsInt, IsUUID, Max, Min } from 'class-validator';
import { Prisma } from '@prisma/client';
import { IncomingMessage } from 'node:http';
import { AuthService, Database } from '../auth/auth';

class MoodDto {
  @IsIn(['GREAT', 'GOOD', 'OKAY', 'TIRED', 'STRESSED'])
  mood!: string;
}

class HydrationDto {
  @IsUUID('4')
  requestId!: string;

  @IsInt()
  @Min(1)
  @Max(5000)
  amountMl!: number;
}

async function localDay(db: Prisma.TransactionClient, patientId: string) {
  const profile = await db.patientProfile.findUnique({ where: { userId: patientId }, select: { timeZone: true } });
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: profile?.timeZone ?? 'UTC', year: 'numeric', month: 'numeric', day: 'numeric',
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find(value => value.type === type)?.value);
  return new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
}

async function hydrationRestricted(db: Prisma.TransactionClient, patientId: string) {
  return Boolean(await db.treatmentPlan.findFirst({
    where: { appointment: { patientId }, restrictions: { not: null } }, select: { id: true },
  }));
}

@Controller('wellness')
export class WellnessController {
  constructor(private readonly auth: AuthService, private readonly db: Database) {}

  private async patientId(request: IncomingMessage) {
    const user = await this.auth.current(request);
    if (user.role !== 'PATIENT') throw new ForbiddenException();
    return user.id;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async overview(@Req() request: IncomingMessage) {
    const patientId = await this.patientId(request);
    return this.db.$transaction(async tx => {
      const today = await localDay(tx, patientId);
      const from = new Date(+today - 6 * 86_400_000);
      const where = { patientId, day: { gte: from, lte: today } };
      const [moods, hydration, restricted] = await Promise.all([
        tx.moodCheckIn.findMany({ where, select: { day: true, mood: true }, orderBy: { day: 'desc' } }),
        tx.hydrationEntry.groupBy({ where, by: ['day'], _sum: { amountMl: true }, orderBy: { day: 'desc' } }),
        hydrationRestricted(tx, patientId),
      ]);
      return { today, restricted, moods, hydration: hydration.map(item => ({ day: item.day, amountMl: item._sum.amountMl ?? 0 })) };
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Put('mood')
  @Header('Cache-Control', 'private, no-store')
  async mood(@Req() request: IncomingMessage, @Body() body: MoodDto) {
    const patientId = await this.patientId(request);
    const day = await localDay(this.db, patientId);
    return this.db.moodCheckIn.upsert({
      where: { patientId_day: { patientId, day } },
      create: { patientId, day, mood: body.mood },
      update: { mood: body.mood },
      select: { day: true, mood: true },
    });
  }

  @Post('hydration')
  @Header('Cache-Control', 'private, no-store')
  async hydration(@Req() request: IncomingMessage, @Body() body: HydrationDto) {
    const patientId = await this.patientId(request);
    const { amountMl, requestId } = body;
    const where = { patientId_requestId: { patientId, requestId } };
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.db.$transaction(async tx => {
          const existing = await tx.hydrationEntry.findUnique({ where, select: { day: true, amountMl: true } });
          if (existing) {
            if (existing.amountMl !== amountMl) throw new ConflictException();
            return existing;
          }
          if (await hydrationRestricted(tx, patientId)) throw new ForbiddenException();
          const day = await localDay(tx, patientId);
          return tx.hydrationEntry.create({ data: { patientId, requestId, day, amountMl }, select: { day: true, amountMl: true } });
        }, { isolationLevel: 'Serializable' });
      } catch (error) {
        if (attempt < 2 && error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) continue;
        throw error;
      }
    }
  }
}
