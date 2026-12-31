import {
  Module,
  Controller,
  Get,
  Post,
  Put,
  Delete,
  HttpCode,
  Header,
  Query,
  Body,
  Req,
  Param,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IncomingMessage } from 'node:http';
import { audit } from '../audit';
import { AuthModule, AuthService, Database } from '../auth/auth';
import { AppointmentStatusDto, AvailabilityDto, BookingDto, SlotQueryDto, TimeIntervalDto, uuidPattern } from '../request.dto';
import { futureInterval, SchedulingService } from '../scheduling/scheduling';
import { notify } from '../notifications/notifications';
import { patientAge, patientBookingStatus } from '../domain/patient-age';

function assertUuid(id: string): string {
  if (!uuidPattern.test(id)) throw new BadRequestException('Invalid identifier');
  return id;
}

function isConflictError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (['P2034', 'P2004'].includes(err.code)) return true;
  }
  const message = err instanceof Error ? err.message : '';
  return /\b(?:23P01|40001|40P01)\b/.test(message) || /Appointment_no_(doctor|patient|room|resource)_overlap/.test(message);
}

@Controller('appointments')
class AppointmentController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: Database,
    private readonly scheduling: SchedulingService,
  ) {}

  @Get('doctors')
  async doctors(@Req() req: IncomingMessage) {
    await this.auth.current(req);
    return this.db.user.findMany({
      where: { role: 'DOCTOR', active: true, verifiedAt: { not: null } },
      select: { id: true, doctorProfile: { select: { displayName: true, specializations: true, consultationMinutes: true } } },
    });
  }

  @Get('doctors/:id/slots')
  async slots(@Req() req: IncomingMessage, @Param('id') id: string, @Query() query: SlotQueryDto) {
    const user = await this.auth.current(req);
    assertUuid(id);
    if (user.role === 'PATIENT') return this.scheduling.slots(user.id, id, query);
    if (user.role !== 'DOCTOR' || !user.verifiedAt || user.id !== id || !query.appointmentId) throw new ForbiddenException();
    const appointment = await this.db.appointment.findFirst({ where: { id: query.appointmentId, doctorId: user.id, therapySession: null }, select: { patientId: true } });
    if (!appointment) throw new NotFoundException('Appointment unavailable');
    return this.scheduling.slots(appointment.patientId, id, query);
  }

  @Get('availability')
  async availability(@Req() req: IncomingMessage) {
    const u = await this.auth.current(req);
    if (u.role !== 'DOCTOR' || !u.verifiedAt) throw new ForbiddenException();
    return this.db.availability.findMany({
      where: { doctorId: u.id, endsAt: { gt: new Date() } },
      orderBy: { startsAt: 'asc' },
      take: 200,
    });
  }

  @Post('availability')
  async addAvailability(@Req() req: IncomingMessage, @Body() body: AvailabilityDto) {
    const u = await this.auth.current(req);
    if (u.role !== 'DOCTOR' || !u.verifiedAt) throw new ForbiddenException();
    return this.schedulingTransaction(async (tx) => {
      const data = await this.scheduling.availabilityData(tx, u.id, body);
      return tx.availability.create({ data: { doctorId: u.id, ...data } });
    });
  }

  @Get('availability/options')
  async availabilityOptions(@Req() req: IncomingMessage) {
    const user = await this.auth.current(req);
    if (user.role !== 'DOCTOR' || !user.verifiedAt) throw new ForbiddenException();
    return this.scheduling.editorOptions(user.id);
  }

  @Put('availability/:id')
  async changeAvailability(@Req() req: IncomingMessage, @Param('id') id: string, @Body() body: AvailabilityDto) {
    const user = await this.auth.current(req);
    if (user.role !== 'DOCTOR' || !user.verifiedAt) throw new ForbiddenException();
    assertUuid(id);
    return this.schedulingTransaction(async (tx) => {
      await this.scheduling.ensureAvailabilityEditable(tx, user.id, id);
      const data = await this.scheduling.availabilityData(tx, user.id, body);
      return tx.availability.update({ where: { id, doctorId: user.id }, data });
    });
  }

  @Delete('availability/:id')
  @HttpCode(204)
  async deleteAvailability(@Req() req: IncomingMessage, @Param('id') id: string) {
    const user = await this.auth.current(req);
    if (user.role !== 'DOCTOR' || !user.verifiedAt) throw new ForbiddenException();
    assertUuid(id);
    await this.schedulingTransaction(async (tx) => {
      await this.scheduling.ensureAvailabilityEditable(tx, user.id, id);
      await tx.availability.delete({ where: { id, doctorId: user.id } });
    });
  }

  @Get('availability/:id')
  async doctorAvailability(@Req() req: IncomingMessage, @Param('id') id: string) {
    await this.auth.current(req);
    assertUuid(id);
    return this.db.availability.findMany({
      where: {
        doctorId: id,
        doctor: { role: 'DOCTOR', active: true, verifiedAt: { not: null } },
        endsAt: { gt: new Date() },
      },
      select: { id: true, startsAt: true, endsAt: true },
      orderBy: { startsAt: 'asc' },
      take: 200,
    });
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  async list(@Req() req: IncomingMessage) {
    const u = await this.auth.current(req);
    if (u.role === 'ADMIN' || (u.role === 'DOCTOR' && !u.verifiedAt)) throw new ForbiddenException();
    const appointments = await this.db.appointment.findMany({
      where: { ...(u.role === 'PATIENT' ? { patientId: u.id } : { doctorId: u.id }), therapySession: null },
      include: {
        treatmentPlan: { select: { id: true } },
        doctor: { select: { doctorProfile: { select: { displayName: true } } } },
        patient: { select: { patientProfile: { select: { displayName: true, dateOfBirth: u.role === 'DOCTOR', timeZone: u.role === 'DOCTOR' } } } },
      },
      orderBy: { startsAt: 'asc' },
      take: 200,
    });
    return appointments.map(({ doctor, patient, ...appointment }) => ({
      ...appointment,
      counterpartName: (u.role === 'PATIENT' ? doctor.doctorProfile?.displayName : patient.patientProfile?.displayName) ?? null,
      ...(u.role === 'DOCTOR' ? { patientAge: patient.patientProfile?.timeZone
        ? patientAge(patient.patientProfile.dateOfBirth, patient.patientProfile.timeZone) : null } : {}),
    }));
  }

  @Post()
  async book(@Req() req: IncomingMessage, @Body() body: BookingDto) {
    const u = await this.auth.current(req);
    if (u.role !== 'PATIENT') throw new ForbiddenException();
    const times = futureInterval(body, 15, 240);
    return this.schedulingTransaction(async (tx) => {
      const profile = await tx.patientProfile.findUnique({
        where: { userId: u.id }, select: { displayName: true, timeZone: true, dateOfBirth: true },
      });
      const bookingStatus = patientBookingStatus(profile);
      if (bookingStatus !== 'READY') throw new ForbiddenException({ code: bookingStatus });
      const capacity = await this.scheduling.capacityForBooking(tx, u.id, body.doctorId, times);
      const appointment = await tx.appointment.create({ data: { doctorId: body.doctorId, patientId: u.id, ...times, ...capacity } });
      await notify(tx, body.doctorId, 'APPOINTMENT_REQUESTED');
      return appointment;
    });
  }

  @Post(':id/reschedule')
  async reschedule(@Req() req: IncomingMessage, @Param('id') id: string, @Body() body: TimeIntervalDto) {
    const user = await this.auth.current(req);
    if (user.role === 'ADMIN' || (user.role === 'DOCTOR' && !user.verifiedAt)) throw new ForbiddenException();
    assertUuid(id);
    const times = futureInterval(body, 15, 240);
    return this.schedulingTransaction(async (tx) => {
      const ownership = user.role === 'PATIENT' ? { patientId: user.id } : { doctorId: user.id };
      const appointment = await tx.appointment.findFirst({
        where: { id, ...ownership, therapySession: null }, include: { treatmentPlan: { select: { id: true } } },
      });
      if (!appointment) throw new NotFoundException('Appointment unavailable');
      if (appointment.treatmentPlan || !['REQUESTED', 'CONFIRMED'].includes(appointment.status) || appointment.startsAt <= new Date()) {
        throw new ConflictException('Appointment cannot be rescheduled');
      }
      const capacity = await this.scheduling.capacityForBooking(tx, appointment.patientId, appointment.doctorId, times, id);
      const changed = await tx.appointment.update({ where: { id, ...ownership }, data: { ...times, ...capacity, status: 'REQUESTED' } });
      await audit(tx, 'APPOINTMENT_RESCHEDULED', user.id, id);
      await notify(tx, user.role === 'PATIENT' ? appointment.doctorId : appointment.patientId, 'APPOINTMENT_CHANGED');
      return changed;
    });
  }

  @Post(':id/status')
  async status(@Req() req: IncomingMessage, @Param('id') id: string, @Body() body: AppointmentStatusDto) {
    const u = await this.auth.current(req);
    if (u.role === 'ADMIN' || (u.role === 'DOCTOR' && !u.verifiedAt)) throw new ForbiddenException();
    assertUuid(id);
    const next = body.status;
    const allowed = u.role === 'PATIENT' ? ['CANCELLED'] : ['CONFIRMED', 'CANCELLED', 'COMPLETED', 'REJECTED'];
    if (!allowed.includes(next)) throw new BadRequestException('Invalid status');
    const closing = next === 'CANCELLED' || next === 'REJECTED';
    const reason = body.reason?.trim() || null;
    if ((next === 'REJECTED' && !reason) || (!closing && reason)) throw new BadRequestException('Invalid closure reason');
    const previous =
      next === 'CONFIRMED' || next === 'REJECTED'
        ? (['REQUESTED'] as const)
        : next === 'COMPLETED'
          ? (['CONFIRMED'] as const)
          : (['REQUESTED', 'CONFIRMED'] as const);
    await this.schedulingTransaction(async (tx) => {
      const ownership = { ...(u.role === 'PATIENT' ? { patientId: u.id } : { doctorId: u.id }), therapySession: null };
      if (closing && await tx.therapySession.findFirst({
        where: { plan: { appointmentId: id, appointment: ownership }, reservation: { status: 'CONFIRMED', endsAt: { gt: new Date() } } },
        select: { id: true },
      })) throw new ConflictException('Cancel scheduled therapy sessions first');
      const result = await tx.appointment.updateMany({
        where: {
          id,
          ...ownership,
          status: { in: [...previous] },
          ...(next === 'COMPLETED' ? { endsAt: { lte: new Date() } } : {}),
        },
        data: { status: closing ? 'CANCELLED' : next, closureKind: closing ? next : null, closureReason: reason },
      });
      if (!result.count) {
        const owned = await tx.appointment.findFirst({ where: { id, ...ownership }, select: { id: true } });
        if (!owned) throw new NotFoundException('Appointment unavailable');
        throw new ConflictException('Appointment transition invalid');
      }
      await audit(tx, 'APPOINTMENT_STATUS_CHANGED', u.id, id);
      const appointment = await tx.appointment.findUniqueOrThrow({ where: { id }, select: { patientId: true, doctorId: true } });
      await notify(tx, u.role === 'PATIENT' ? appointment.doctorId : appointment.patientId, 'APPOINTMENT_CHANGED');
    });
    return { status: next };
  }

  private async schedulingTransaction<Result>(action: (tx: Prisma.TransactionClient) => Promise<Result>) {
    try {
      return await this.db.$transaction(action, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (isConflictError(error)) throw new ConflictException('Scheduling changed; refresh and retry');
      throw error;
    }
  }
}

@Module({ imports: [AuthModule], controllers: [AppointmentController], providers: [SchedulingService], exports: [SchedulingService] })
export class AppointmentModule {}
