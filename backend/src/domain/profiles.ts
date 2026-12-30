import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, Put, Req } from '@nestjs/common';
import { IncomingMessage } from 'node:http';
import { AuthService, Database } from '../auth/auth';
import { DoctorProfileDto, EmergencyContactsDto, PatientLanguageDto, PatientProfileDto } from './domain.dto';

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
    return { profile: await this.db.patientProfile.findUnique({ where: { userId } }) };
  }

  @Put('patient')
  @Header('Cache-Control', 'no-store')
  async savePatient(@Req() request: IncomingMessage, @Body() body: PatientProfileDto) {
    const userId = await this.requireRole(request, 'PATIENT');
    const values = { displayName: body.displayName, timeZone: body.timeZone, phone: body.phone ?? null };
    return this.db.patientProfile.upsert({ where: { userId }, create: { userId, ...values }, update: values });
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
