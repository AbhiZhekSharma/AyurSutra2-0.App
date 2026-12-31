import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, Module, NotFoundException, Param, Post, Put, Query, Req } from '@nestjs/common';
import { PanchakarmaPhase, Prisma } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { IncomingMessage } from 'node:http';
import { audit } from '../audit';
import { AuthModule, AuthService, Database } from '../auth/auth';
import { AppointmentModule } from '../appointments/appointments';
import { SlotQueryDto, TimeIntervalDto, uuidPattern } from '../request.dto';
import { futureInterval, SchedulingService } from '../scheduling/scheduling';
import { Interval } from '../scheduling/slots';
import { notify } from '../notifications/notifications';
import { activities } from '../notifications/care-worker';
import { patientAge } from '../domain/patient-age';

function trim({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

class TitleDto {
  @Transform(trim)
  @IsString()
  @Length(1, 160)
  title!: string;
}

class PlanDto extends TitleDto {
  @Matches(uuidPattern)
  appointmentId!: string;
}

class ActivityDto extends TitleDto {
  @IsOptional() @IsIn(activities)
  category?: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  localDate!: string;
}

class MilestoneDto extends TitleDto {
  @IsEnum(PanchakarmaPhase)
  phase!: PanchakarmaPhase;
}

class SymptomDto {
  @Transform(trim)
  @IsString()
  @Length(1, 2000)
  description!: string;
}

class PhaseInstructionsDto extends SymptomDto {
  @IsEnum(PanchakarmaPhase)
  phase!: PanchakarmaPhase;
}

class TherapySlotQuery extends SlotQueryDto {
  @Matches(uuidPattern)
  therapyTypeId!: string;

  @IsOptional()
  @Matches(/^\d{1,5}$/)
  minimumGapMinutes?: string;
}

class TherapySessionDto extends TimeIntervalDto {
  @Matches(uuidPattern)
  therapyTypeId!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(43200)
  minimumGapMinutes?: number;
}

class TherapyStatusDto {
  @IsIn(['COMPLETED', 'CANCELLED'])
  status!: 'COMPLETED' | 'CANCELLED';
}

class ObservationDto extends TitleDto {
  @Transform(trim)
  @IsString()
  @Length(1, 4000)
  narrative!: string;
}

class PrescriptionDto {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  courseStart?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  courseEnd?: string;
  @Transform(trim)
  @IsString()
  @Length(1, 160)
  medication!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 160)
  dose!: string;

  @Transform(trim)
  @IsString()
  @Length(1, 1500)
  instructions!: string;
}

const phaseOrder: PanchakarmaPhase[] = ['PURVAKARMA', 'PRADHANAKARMA', 'PASCHATKARMA'];
const reservationFields = { startsAt: true, endsAt: true, status: true, roomId: true, resourceId: true } as const;
type ExistingSession = {
  phase: PanchakarmaPhase; minimumGapMinutes: number;
  reservation: { startsAt: Date; endsAt: Date };
};

function fitsPlan(candidate: Interval, phase: PanchakarmaPhase, gap: number, sessions: ExistingSession[]) {
  const rank = phaseOrder.indexOf(phase);
  return sessions.every((session) => {
    const earlier = candidate.end <= session.reservation.startsAt.getTime();
    const existingRank = phaseOrder.indexOf(session.phase);
    return earlier
      ? rank <= existingRank && session.reservation.startsAt.getTime() - candidate.end >= session.minimumGapMinutes * 60_000
      : rank >= existingRank && candidate.start - session.reservation.endsAt.getTime() >= gap * 60_000;
  });
}

function checkId(id: string) {
  if (!uuidPattern.test(id)) throw new BadRequestException();
}

@Controller('care')
class CareController {
  constructor(private readonly auth: AuthService, private readonly db: Database, private readonly scheduling: SchedulingService) {}

  private async participant(request: IncomingMessage, required?: 'PATIENT' | 'DOCTOR') {
    const actor = await this.auth.current(request);
    if (actor.role === 'ADMIN' || (actor.role === 'DOCTOR' && !actor.verifiedAt) ||
        (required && required !== actor.role)) throw new ForbiddenException();
    const where = actor.role === 'DOCTOR' ? { doctorId: actor.id } : { patientId: actor.id };
    return { id: actor.id, role: actor.role, where };
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async plans(@Req() request: IncomingMessage) {
    const actor = await this.participant(request);
    // A slow read must not consume an interactive transaction's deadline.
    const plans = await this.db.treatmentPlan.findMany({
      where: { appointment: actor.where },
      include: {
        activities: { orderBy: [{ localDate: 'asc' }, { id: 'asc' }] },
        milestones: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 200 },
        symptoms: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 },
        observations: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 },
        prescriptions: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 },
        appointment: { select: { status: true, patient: { select: {
          carePreferences: { select: { zone: true } },
          patientProfile: actor.role === 'DOCTOR' ? { select: { displayName: true, dateOfBirth: true, timeZone: true } } : false,
        } } } },
        sessions: { orderBy: { reservation: { startsAt: 'asc' } }, take: 200, include: { reservation: { select: reservationFields } } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 50,
    });
    // Record access before disclosing clinical data.
    if (plans.length) await this.db.auditLog.createMany({
      data: plans.map(({ id }) => ({ action: 'TREATMENT_PLAN_ACCESSED', actorId: actor.id, subjectId: id })),
    });
    return plans.map(plan => {
      const { patientProfile, carePreferences } = plan.appointment.patient;
      return { ...plan, appointment: { ...plan.appointment, patient: { carePreferences,
        ...(patientProfile ? { displayName: patientProfile.displayName, age: patientAge(patientProfile.dateOfBirth, patientProfile.timeZone) } : {}),
      } } };
    });
  }

  @Post()
  @Header('Cache-Control', 'no-store')
  async create(@Req() request: IncomingMessage, @Body() body: PlanDto) {
    const actor = await this.participant(request, 'DOCTOR');
    return this.write(async (tx) => {
      const appointment = await tx.appointment.findFirst({
        where: { id: body.appointmentId, ...actor.where, status: { in: ['CONFIRMED', 'COMPLETED'] } }, select: { id: true },
      });
      if (!appointment) throw new NotFoundException();
      const plan = await tx.treatmentPlan.create({ data: body });
      await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, plan.id);
      return plan;
    });
  }

  @Put(':id/title')
  @Header('Cache-Control', 'no-store')
  async rename(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: TitleDto) {
    return this.writeClinicalRecord(request, id, tx => tx.treatmentPlan.update({
      where: { id }, data: { title: body.title }, select: { id: true, title: true },
    }));
  }

  @Post(':id/instructions')
  @Header('Cache-Control', 'no-store')
  async instructions(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: PhaseInstructionsDto) {
    const actor = await this.participant(request, 'DOCTOR');
    checkId(id);
    const field = { PURVAKARMA: 'preparationInstructions', PRADHANAKARMA: 'therapyInstructions', PASCHATKARMA: 'recoveryInstructions' }[body.phase];
    return this.write(async tx => {
      await this.requireWritable(tx, id, actor.where);
      await tx.treatmentPlan.update({ where: { id }, data: { [field]: body.description } });
      await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      return { id };
    });
  }

  @Post(':id/activities')
  async assignActivity(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: ActivityDto) {
    const actor = await this.participant(request, 'DOCTOR');
    checkId(id);
    const localDate = new Date(body.localDate + 'T00:00:00Z');
    if (!Number.isFinite(localDate.getTime()) || localDate.toISOString().slice(0, 10) !== body.localDate) throw new BadRequestException();
    return this.write(async tx => {
      await this.requireWritable(tx, id, actor.where);
      const activity = await tx.dailyActivity.create({ data: { planId: id, title: body.title, localDate, category: body.category } });
      await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      return activity;
    });
  }

  @Post(':id/activities/:activityId/complete')
  async completeActivity(@Req() request: IncomingMessage, @Param('id') id: string, @Param('activityId') activityId: string) {
    const actor = await this.participant(request, 'PATIENT');
    checkId(id);
    checkId(activityId);
    return this.write(async tx => {
      await this.requireWritable(tx, id, actor.where);
      const where = { id: activityId, planId: id };
      if (!await tx.dailyActivity.findFirst({ where, select: { id: true } })) throw new NotFoundException();
      const changed = await tx.dailyActivity.updateMany({ where: { ...where, completedAt: null, skippedAt: null }, data: { completedAt: new Date() } });
      if (!changed.count && await tx.dailyActivity.count({ where: { ...where, skippedAt: { not: null } } })) throw new ConflictException();
      if (changed.count) await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      await tx.careReminder.updateMany({where:{planId:id,source:activityId,status:'PENDING'},data:{status:'CANCELLED'}});
      return { completed: true };
    });
  }

  @Post(':id/activities/:activityId/skip')
  async skipActivity(@Req() request: IncomingMessage, @Param('id') id: string, @Param('activityId') activityId: string) {
    const actor = await this.participant(request, 'PATIENT');
    return this.write(async tx => {
      await this.requireWritable(tx, id, actor.where);
      const changed = await tx.dailyActivity.updateMany({where:{id:activityId,planId:id,completedAt:null,skippedAt:null},data:{skippedAt:new Date()}});
      if (!changed.count) throw new NotFoundException();
      await tx.careReminder.updateMany({where:{planId:id,source:activityId,status:'PENDING'},data:{status:'CANCELLED'}});
      await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      return {skipped:true};
    });
  }

  @Post(':id/restrictions')
  async restrictions(@Req() request: IncomingMessage,@Param('id') id:string,@Body() body:SymptomDto) {
    const actor = await this.participant(request, 'DOCTOR');
    return this.write(async tx => {
      await this.requireWritable(tx,id,actor.where);
      await tx.treatmentPlan.update({where:{id},data:{restrictions:body.description}});
      await tx.careReminder.updateMany({where:{planId:id,status:'PENDING'},data:{status:'CANCELLED'}});
      await audit(tx,'TREATMENT_PLAN_CHANGED',actor.id,id);
      return {id};
    });
  }

  @Post(':id/milestones')
  @Header('Cache-Control', 'no-store')
  async milestone(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: MilestoneDto) {
    const actor = await this.participant(request, 'DOCTOR');
    checkId(id);
    return this.write(async (tx) => {
      await this.requireWritable(tx, id, actor.where);
      const milestone = await tx.treatmentMilestone.create({ data: { planId: id, title: body.title, phase: body.phase } });
      await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      return milestone;
    });
  }

  @Post(':id/milestones/:milestoneId/complete')
  async complete(@Req() request: IncomingMessage, @Param('id') id: string, @Param('milestoneId') milestoneId: string) {
    const actor = await this.participant(request, 'DOCTOR');
    checkId(id);
    checkId(milestoneId);
    return this.write(async (tx) => {
      await this.requireWritable(tx, id, actor.where);
      const milestone = await tx.treatmentMilestone.findFirst({ where: { id: milestoneId, planId: id }, select: { id: true, completedAt: true } });
      if (!milestone) throw new NotFoundException();
      if (!milestone.completedAt) {
        await tx.treatmentMilestone.update({ where: { id: milestoneId }, data: { completedAt: new Date() } });
        await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      }
      return { completed: true };
    });
  }

  @Post(':id/symptoms')
  @Header('Cache-Control', 'no-store')
  async symptom(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: SymptomDto) {
    const actor = await this.participant(request, 'PATIENT');
    checkId(id);
    return this.write(async (tx) => {
      await this.requireWritable(tx, id, actor.where);
      const report = await tx.symptomReport.create({ data: { planId: id, description: body.description } });
      await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      return report;
    });
  }

  @Get(':id/therapy-slots')
  @Header('Cache-Control', 'no-store')
  async therapySlots(@Req() request: IncomingMessage, @Param('id') id: string, @Query() query: TherapySlotQuery) {
    const actor = await this.participant(request, 'DOCTOR');
    checkId(id);
    if (query.appointmentId) throw new BadRequestException();
    const gap = Number(query.minimumGapMinutes ?? 0);
    if (gap > 43200) throw new BadRequestException();
    const { plan, therapy, sessions } = await this.therapyContext(this.db, id, actor.where, query.therapyTypeId);
    return this.scheduling.slots(plan.appointment.patientId, actor.id, query, {
      durationMinutes: therapy.durationMinutes,
      accept: (candidate) => fitsPlan(candidate, therapy.phase, gap, sessions),
    });
  }

  @Post(':id/sessions')
  @Header('Cache-Control', 'no-store')
  async schedule(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: TherapySessionDto) {
    const actor = await this.participant(request, 'DOCTOR');
    checkId(id);
    const times = futureInterval(body, 1, 720);
    const candidate = { start: times.startsAt.getTime(), end: times.endsAt.getTime() };
    return this.write(async (tx) => {
      const { plan, therapy, sessions } = await this.therapyContext(tx, id, actor.where, body.therapyTypeId);
      const minimumGapMinutes = body.minimumGapMinutes ?? 0;
      if (!fitsPlan(candidate, therapy.phase, minimumGapMinutes, sessions)) throw new ConflictException('Phase order or session spacing conflict');
      const availability = await this.scheduling.capacityForBooking(tx, plan.appointment.patientId, actor.id, times, undefined, therapy.durationMinutes);
      const reservation = await tx.appointment.create({
        data: { doctorId: actor.id, patientId: plan.appointment.patientId, status: 'CONFIRMED', ...times, ...availability },
        select: { id: true },
      });
      const session = await tx.therapySession.create({
        data: { planId: id, therapyTypeId: therapy.id, phase: therapy.phase, therapyName: therapy.name, minimumGapMinutes, reservationId: reservation.id },
        include: { reservation: { select: reservationFields } },
      });
      await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      await notify(tx, plan.appointment.patientId, 'THERAPY_CHANGED');
      return session;
    });
  }

  @Post(':id/sessions/:sessionId/status')
  async sessionStatus(@Req() request: IncomingMessage, @Param('id') id: string, @Param('sessionId') sessionId: string, @Body() body: TherapyStatusDto) {
    const actor = await this.participant(request, 'DOCTOR');
    checkId(id);
    checkId(sessionId);
    return this.write(async (tx) => {
      const plan = await this.requireWritable(tx, id, actor.where);
      const session = await tx.therapySession.findFirst({ where: { id: sessionId, planId: id }, select: { reservationId: true } });
      if (!session) throw new NotFoundException();
      const { count } = await tx.appointment.updateMany({
        where: { id: session.reservationId, status: 'CONFIRMED', ...(body.status === 'COMPLETED' ? { endsAt: { lte: new Date() } } : {}) },
        data: { status: body.status },
      });
      if (!count) throw new ConflictException('Session cannot transition to that status');
      await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      await notify(tx, plan.appointment.patientId, 'THERAPY_CHANGED');
      return { status: body.status };
    });
  }

  @Post(':id/observations')
  @Header('Cache-Control', 'no-store')
  observe(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: ObservationDto) {
    return this.writeClinicalRecord(request, id, (tx) => tx.clinicalObservation.create({
      data: { planId: id, title: body.title, narrative: body.narrative },
    }));
  }

  @Post(':id/prescriptions')
  @Header('Cache-Control', 'no-store')
  prescribe(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: PrescriptionDto) {
    return this.writeClinicalRecord(request, id, async (tx, patientId) => {
      const start = body.courseStart && new Date(body.courseStart);
      const end = body.courseEnd && new Date(body.courseEnd);
      if ((body.courseStart || body.courseEnd) && (!start || !end || !(end > start) ||
          start.toISOString() !== body.courseStart || end.toISOString() !== body.courseEnd)) throw new BadRequestException('Invalid course interval');
      const record = await tx.prescription.create({ data: { planId: id, medication: body.medication, dose: body.dose, instructions: body.instructions, courseStart:body.courseStart,courseEnd:body.courseEnd } });
      await notify(tx, patientId, 'PRESCRIPTION_AVAILABLE');
      return record;
    });
  }

  private async writeClinicalRecord<Result>(request: IncomingMessage, id: string, action: (tx: Prisma.TransactionClient, patientId: string) => Promise<Result>) {
    const actor = await this.participant(request, 'DOCTOR');
    checkId(id);
    return this.write(async (tx) => {
      const plan = await this.requireWritable(tx, id, actor.where);
      const record = await action(tx, plan.appointment.patientId);
      await audit(tx, 'TREATMENT_PLAN_CHANGED', actor.id, id);
      return record;
    });
  }

  private async therapyContext(tx: Pick<Prisma.TransactionClient, 'treatmentPlan' | 'therapyType' | 'therapySession'>, id: string, scope: Prisma.AppointmentWhereInput, therapyTypeId: string) {
    const plan = await this.requireWritable(tx, id, scope);
    const therapy = await tx.therapyType.findUnique({ where: { id: therapyTypeId } });
    if (!therapy) throw new NotFoundException();
    const sessions = await tx.therapySession.findMany({
      where: { planId: id, reservation: { status: { not: 'CANCELLED' } } },
      select: { phase: true, minimumGapMinutes: true, reservation: { select: { startsAt: true, endsAt: true } } },
    });
    return { plan, therapy, sessions };
  }

  private async requireWritable(tx: Pick<Prisma.TransactionClient, 'treatmentPlan'>, id: string, scope: Prisma.AppointmentWhereInput) {
    const plan = await tx.treatmentPlan.findFirst({
      where: { id, appointment: { ...scope, status: { in: ['CONFIRMED', 'COMPLETED'] } } },
      select: { id: true, appointment: { select: { patientId: true } } },
    });
    if (!plan) throw new NotFoundException();
    return plan;
  }

  private async write<Result>(action: (tx: Prisma.TransactionClient) => Promise<Result>) {
    try {
      return await this.db.$transaction(action, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if ((error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2004', 'P2034'].includes(error.code)) ||
          (error instanceof Error && /\b(?:23P01|40001|40P01)\b|Appointment_no_\w+_overlap/.test(error.message))) {
        throw new ConflictException('Treatment plan changed; refresh and retry');
      }
      throw error;
    }
  }
}

@Module({ imports: [AuthModule, AppointmentModule], controllers: [CareController] })
export class CareModule {}
