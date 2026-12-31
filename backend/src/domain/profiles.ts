import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, Put, Req } from '@nestjs/common';
import { IncomingMessage } from 'node:http';
import { AuthService, Database } from '../auth/auth';
import { DoctorProfileDto, EmergencyContactsDto, PatientLanguageDto, PatientProfileDto } from './domain.dto';
import { patientAge, patientBookingStatus, patientToday } from './patient-age';
import { PatientProfile } from '@prisma/client';

function patientDetails(profile: PatientProfile) {
  return { ...profile, dateOfBirth: profile.dateOfBirth?.toISOString().slice(0, 10) ?? null,
    age: patientAge(profile.dateOfBirth, profile.timeZone), bookingStatus: patientBookingStatus(profile) };
}

@Controller('profiles')
export class ProfilesController {
  constructor(private readonly auth: AuthService, private readonly db: Database) {}

  private async requireRole(request: IncomingMessage, role: 'PATIENT' | 'DOCTOR') {
    const user = await this.auth.current(request);
    if (user.role !== role) throw new ForbiddenException();
    return user.id;
  }

  @Get('patient')
  @Header('Cache-Control', 'no-store')
  async patient(@Req() request: IncomingMessage) {
    const userId = await this.requireRole(request, 'PATIENT');
    const profile = await this.db.patientProfile.findUnique({ where: { userId } });
    return { profile: profile ? patientDetails(profile) : null };
  }

  @Put('patient')
  @Header('Cache-Control', 'no-store')
  async savePatient(@Req() request: IncomingMessage, @Body() body: PatientProfileDto) {
    const userId = await this.requireRole(request, 'PATIENT');
    const birth = new Date(body.dateOfBirth + 'T00:00:00Z');
    if (!Number.isFinite(+birth) || birth.toISOString().slice(0, 10) !== body.dateOfBirth ||
        body.dateOfBirth < '0001-01-01' || body.dateOfBirth > patientToday(body.timeZone)) throw new BadRequestException();
    const values = { displayName: body.displayName, timeZone: body.timeZone, phone: body.phone ?? null, dateOfBirth: birth };
    const profile = await this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const existing = await tx.patientProfile.findUnique({ where: { userId }, select: { dateOfBirth: true } });
      if (existing?.dateOfBirth && +existing.dateOfBirth !== +birth) {
        throw new ConflictException('Date of birth corrections require clinic review.');
      }
      return tx.patientProfile.upsert({ where: { userId }, create: { userId, ...values }, update: values });
    });
    return patientDetails(profile);
  }

  @Put('patient/language')
  @Header('Cache-Control', 'no-store')
  async saveLanguage(@Req() request: IncomingMessage, @Body() body: PatientLanguageDto) {
    const id = await this.requireRole(request, 'PATIENT');
    return this.db.user.update({ where: { id }, data: { uiLanguage: body.language }, select: { uiLanguage: true } });
  }

  @Get('patient/emergency-contacts')
  @Header('Cache-Control', 'private, no-store')
  async emergencyContacts(@Req() request: IncomingMessage) {
    const patientId = await this.requireRole(request, 'PATIENT');
    const saved = await this.db.emergencyContactList.findUnique({ where: { patientId }, select: { contacts: true } });
    return { contacts: saved?.contacts ?? [] };
  }

  @Put('patient/emergency-contacts')
  @Header('Cache-Control', 'private, no-store')
  async saveEmergencyContacts(@Req() request: IncomingMessage, @Body() body: EmergencyContactsDto) {
    const patientId = await this.requireRole(request, 'PATIENT');
    const contacts = body.contacts.map(({ name, phone }) => ({ name, phone }));
    return this.db.emergencyContactList.upsert({
      where: { patientId }, create: { patientId, contacts }, update: { contacts }, select: { contacts: true },
    });
  }

  @Get('doctor')
  @Header('Cache-Control', 'no-store')
  async doctor(@Req() request: IncomingMessage) {
    const userId = await this.requireRole(request, 'DOCTOR');
    return { profile: await this.db.doctorProfile.findUnique({ where: { userId } }) };
  }

  @Put('doctor')
  @Header('Cache-Control', 'no-store')
  async saveDoctor(@Req() request: IncomingMessage, @Body() body: DoctorProfileDto) {
    const userId = await this.requireRole(request, 'DOCTOR');
    if ((body.consultationFeeMinor == null) !== (body.consultationFeeCurrency == null)) {
      throw new BadRequestException('Include both consultation fee and currency');
    }
    const values = {
      displayName: body.displayName,
      credentialReference: body.credentialReference || null,
      specializations: body.specializations,
      languages: body.languages,
      bio: body.bio || null,
      consultationMinutes: body.consultationMinutes,
      consultationFeeMinor: body.consultationFeeMinor ?? null,
      consultationFeeCurrency: body.consultationFeeCurrency ?? null,
    };
    return this.db.doctorProfile.upsert({ where: { userId }, create: { userId, ...values }, update: values });
  }
}
