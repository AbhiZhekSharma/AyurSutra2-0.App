import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Database } from '../auth/auth';
import { AvailabilityDto, SlotQueryDto, TimeIntervalDto } from '../request.dto';
import { Interval, suggestSlots } from './slots';

const minute = 60_000;
const day = 24 * 60 * minute;
const slotStep = 15 * minute;
const maximumDays = 14;
const availabilityLimit = 500;
const verifiedDoctor = { role: 'DOCTOR', active: true, verifiedAt: { not: null } } satisfies Prisma.UserWhereInput;
const windowOrder = [{ startsAt: 'asc' }, { id: 'asc' }] satisfies Prisma.AvailabilityOrderByWithRelationInput[];
type Capacities = { roomId: string | null; resourceId: string | null };
type Times = { startsAt: Date; endsAt: Date };
type SchedulingDb = Pick<Prisma.TransactionClient, 'appointment' | 'availability' | 'user' | 'doctorProfile' | 'clinicRoom' | 'clinicResource'>;

export function futureInterval(body: TimeIntervalDto, minMinutes: number, maxMinutes: number): Times {
  const startsAt = new Date(body.startsAt);
  const endsAt = new Date(body.endsAt);
  const duration = endsAt.getTime() - startsAt.getTime();
  if (!Number.isFinite(duration) || startsAt.getTime() <= Date.now() || duration < minMinutes * minute || duration > maxMinutes * minute) {
    throw new BadRequestException('Invalid scheduling interval');
  }
  return { startsAt, endsAt };
}

function compatibleWindows(clinicId: string | null): Prisma.AvailabilityWhereInput {
  if (!clinicId) return { roomId: null, resourceId: null };
  return { AND: [{ OR: [{ roomId: null }, { room: { clinicId } }] }, { OR: [{ resourceId: null }, { resource: { clinicId } }] }] };
}

function interval(start: Date, end: Date): Interval {
  return { start: start.getTime(), end: end.getTime() };
}

@Injectable()
export class SchedulingService {
  constructor(private readonly db: Database) {}

  async bookableDoctor(db: SchedulingDb, doctorId: string) {
    const doctor = await db.user.findFirst({
      where: { id: doctorId, ...verifiedDoctor },
      select: { id: true, doctorProfile: { select: { clinicId: true, consultationMinutes: true } } },
    });
    if (!doctor) throw new NotFoundException('Doctor unavailable');
    return doctor;
  }

  async capacityForBooking(db: SchedulingDb, patientId: string, doctorId: string, times: Times, ignoreAppointmentId?: string, therapyDurationMinutes?: number): Promise<Capacities> {
    const doctor = await this.bookableDoctor(db, doctorId);
    const configuredDuration = therapyDurationMinutes ?? doctor.doctorProfile?.consultationMinutes;
    if (configuredDuration !== undefined && times.endsAt.getTime() - times.startsAt.getTime() !== configuredDuration * minute) {
      throw new BadRequestException('Use the doctor’s configured consultation duration');
    }
    const windows = await db.availability.findMany({
      where: {
        doctorId, ...compatibleWindows(doctor.doctorProfile?.clinicId ?? null),
        startsAt: { lte: times.startsAt }, endsAt: { gte: times.endsAt },
      },
      select: { roomId: true, resourceId: true }, orderBy: windowOrder, take: availabilityLimit,
    });
    if (!windows.length) throw new ConflictException('Outside doctor availability');

    const conflicts = await this.conflicts(db, patientId, doctorId, times, windows, ignoreAppointmentId);
    if (conflicts.some((row) => row.doctorId === doctorId || row.patientId === patientId)) throw new ConflictException('Time slot unavailable');
    const capacity = windows.find((window) => !conflicts.some((row) => this.sharesCapacity(window, row)));
    if (!capacity) throw new ConflictException('Clinic room or resource unavailable');
    return capacity;
  }

  async slots(patientId: string, doctorId: string, query: SlotQueryDto, options?: {
    durationMinutes: number; accept?: (candidate: Interval) => boolean;
  }) {
    if (query.appointmentId) {
      const current = await this.db.appointment.findFirst({
        where: { id: query.appointmentId, patientId, doctorId, status: { in: ['REQUESTED', 'CONFIRMED'] }, startsAt: { gt: new Date() } },
        select: { id: true },
      });
      if (!current) throw new NotFoundException('Appointment unavailable');
    }

    const doctor = await this.bookableDoctor(this.db, doctorId);
    const now = Date.now();
    const from = Math.max(now + 1, query.from ? Date.parse(query.from) : now + 1);
    const until = query.until ? Date.parse(query.until) : from + 7 * day;
    if (!Number.isFinite(from) || !Number.isFinite(until) || from >= until || until - from > maximumDays * day || from - now > 90 * day) {
      throw new BadRequestException('Invalid slot search range');
    }
    const times = { startsAt: new Date(from), endsAt: new Date(until) };
    const windows = await this.db.availability.findMany({
      where: { doctorId, ...compatibleWindows(doctor.doctorProfile?.clinicId ?? null), startsAt: { lt: times.endsAt }, endsAt: { gt: times.startsAt } },
      select: { startsAt: true, endsAt: true, roomId: true, resourceId: true }, orderBy: windowOrder, take: availabilityLimit,
    });
    const conflicts = await this.conflicts(this.db, patientId, doctorId, times, windows, query.appointmentId);
    const durationMinutes = options?.durationMinutes ?? doctor.doctorProfile?.consultationMinutes ?? 30;
    const groups = new Map<string, { capacity: Capacities; intervals: Interval[] }>();
    for (const window of windows) {
      const key = `${window.roomId ?? ''}:${window.resourceId ?? ''}`;
      const group = groups.get(key) ?? { capacity: window, intervals: [] };
      group.intervals.push({ start: Math.max(from, window.startsAt.getTime()), end: Math.min(until, window.endsAt.getTime()) });
      groups.set(key, group);
    }

    const candidates = new Map<number, Interval>();
    for (const { capacity, intervals } of groups.values()) {
      const busy = conflicts.filter((row) => row.doctorId === doctorId || row.patientId === patientId || this.sharesCapacity(capacity, row))
        .map((row) => interval(row.startsAt, row.endsAt));
      for (const slot of suggestSlots(intervals, busy, durationMinutes * minute, slotStep, from, 1000)) {
        if (!options?.accept || options.accept(slot)) candidates.set(slot.start, slot);
      }
    }
    const slots = [...candidates.values()].sort((first, second) => first.start - second.start).slice(0, 100)
      .map(({ start, end }) => ({ startsAt: new Date(start), endsAt: new Date(end) }));
    return { durationMinutes, slots };
  }

  async editorOptions(doctorId: string) {
    const profile = await this.db.doctorProfile.findUnique({ where: { userId: doctorId }, select: { clinic: { select: {
      timeZone: true, rooms: { select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 200 },
      resources: { select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 200 },
    } } } });
    return profile?.clinic ?? { timeZone: 'UTC', rooms: [], resources: [] };
  }

  async availabilityData(db: SchedulingDb, doctorId: string, body: AvailabilityDto) {
    const times = futureInterval(body, 30, 720);
    const roomId = body.roomId ?? null;
    const resourceId = body.resourceId ?? null;
    if (roomId || resourceId) {
      const profile = await db.doctorProfile.findUnique({ where: { userId: doctorId }, select: { clinicId: true } });
      if (!profile?.clinicId) throw new ForbiddenException('No clinic affiliation');
      const clinicId = profile.clinicId;
      const [room, resource] = await Promise.all([
        roomId ? db.clinicRoom.findFirst({ where: { id: roomId, clinicId }, select: { id: true } }) : true,
        resourceId ? db.clinicResource.findFirst({ where: { id: resourceId, clinicId }, select: { id: true } }) : true,
      ]);
      if (!room || !resource) throw new ForbiddenException('Room or resource outside affiliated clinic');
    }
    return { ...times, timeZone: body.timeZone ?? 'UTC', roomId, resourceId };
  }

  async ensureAvailabilityEditable(db: SchedulingDb, doctorId: string, id: string) {
    const window = await db.availability.findFirst({ where: { id, doctorId, startsAt: { gt: new Date() } } });
    if (!window) throw new NotFoundException('Future availability unavailable');
    const appointment = await db.appointment.findFirst({ where: {
      doctorId, status: { not: 'CANCELLED' }, startsAt: { gte: window.startsAt }, endsAt: { lte: window.endsAt },
    }, select: { id: true } });
    if (appointment) throw new ConflictException('Availability contains an appointment');
  }

  private sharesCapacity(window: Capacities, row: Capacities) {
    return (window.roomId !== null && window.roomId === row.roomId) ||
      (window.resourceId !== null && window.resourceId === row.resourceId);
  }

  private conflicts(db: SchedulingDb, patientId: string, doctorId: string, times: Times, windows: Capacities[], ignoreId?: string) {
    const roomIds = [...new Set(windows.flatMap(({ roomId }) => roomId ? [roomId] : []))];
    const resourceIds = [...new Set(windows.flatMap(({ resourceId }) => resourceId ? [resourceId] : []))];
    return db.appointment.findMany({
      where: {
        ...(ignoreId ? { id: { not: ignoreId } } : {}),
        status: { not: 'CANCELLED' }, startsAt: { lt: times.endsAt }, endsAt: { gt: times.startsAt },
        OR: [{ patientId }, { doctorId }, { roomId: { in: roomIds } }, { resourceId: { in: resourceIds } }],
      },
      select: { startsAt: true, endsAt: true, patientId: true, doctorId: true, roomId: true, resourceId: true },
    });
  }
}
