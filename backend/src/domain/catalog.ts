import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Put, Req } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IncomingMessage } from 'node:http';
import { audit } from '../audit';
import { AuthService, Database } from '../auth/auth';
import { uuidPattern } from '../request.dto';
import { CatalogNameDto, ClinicAffiliationDto, ClinicDto, TherapyTypeDto } from './domain.dto';

type CatalogAction = 'CLINIC_CONFIGURED' | 'THERAPY_TYPE_CONFIGURED' | 'DOCTOR_CLINIC_CHANGED';
const clinicEntries = {
  rooms: { orderBy: { name: 'asc' }, take: 200 },
  resources: { orderBy: { name: 'asc' }, take: 200 },
} satisfies Prisma.ClinicInclude;

function requireId(id: string) {
  if (!uuidPattern.test(id)) throw new BadRequestException('Invalid identifier');
  return id;
}

@Controller('catalog')
export class CatalogController {
  constructor(private readonly auth: AuthService, private readonly db: Database) {}

  @Get('clinics')
  async clinics(@Req() request: IncomingMessage) {
    const user = await this.auth.current(request);
    return this.db.clinic.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 200,
      ...(user.role === 'ADMIN' ? { include: clinicEntries } : {}),
    });
  }

  @Get('therapies')
  async therapies(@Req() request: IncomingMessage) {
    await this.auth.current(request);
    return this.db.therapyType.findMany({ orderBy: [{ phase: 'asc' }, { name: 'asc' }], take: 200 });
  }

  @Post('clinics')
  createClinic(@Req() request: IncomingMessage, @Body() data: ClinicDto) {
    return this.configure(request, 'CLINIC_CONFIGURED', (tx) => tx.clinic.create({ data }));
  }

  @Put('clinics/:id')
  updateClinic(@Req() request: IncomingMessage, @Param('id') id: string, @Body() data: ClinicDto) {
    return this.configure(request, 'CLINIC_CONFIGURED', (tx) => tx.clinic.update({ where: { id: requireId(id) }, data }));
  }

  @Post('clinics/:id/rooms')
  addRoom(@Req() request: IncomingMessage, @Param('id') id: string, @Body() data: CatalogNameDto) {
    return this.configure(request, 'CLINIC_CONFIGURED', (tx) => tx.clinicRoom.create({ data: { clinicId: requireId(id), name: data.name } }));
  }

  @Put('clinics/:clinicId/rooms/:id')
  updateRoom(@Req() request: IncomingMessage, @Param('clinicId') clinicId: string, @Param('id') id: string, @Body() data: CatalogNameDto) {
    return this.configure(request, 'CLINIC_CONFIGURED', (tx) => tx.clinicRoom.update({
      where: { id: requireId(id), clinicId: requireId(clinicId) }, data,
    }));
  }

  @Post('clinics/:id/resources')
  addResource(@Req() request: IncomingMessage, @Param('id') id: string, @Body() data: CatalogNameDto) {
    return this.configure(request, 'CLINIC_CONFIGURED', (tx) => tx.clinicResource.create({ data: { clinicId: requireId(id), name: data.name } }));
  }

  @Put('clinics/:clinicId/resources/:id')
  updateResource(@Req() request: IncomingMessage, @Param('clinicId') clinicId: string, @Param('id') id: string, @Body() data: CatalogNameDto) {
    return this.configure(request, 'CLINIC_CONFIGURED', (tx) => tx.clinicResource.update({
      where: { id: requireId(id), clinicId: requireId(clinicId) }, data,
    }));
  }

  @Post('therapies')
  createTherapy(@Req() request: IncomingMessage, @Body() data: TherapyTypeDto) {
    return this.configure(request, 'THERAPY_TYPE_CONFIGURED', (tx) => tx.therapyType.create({ data }));
  }

  @Put('therapies/:id')
  updateTherapy(@Req() request: IncomingMessage, @Param('id') id: string, @Body() data: TherapyTypeDto) {
    return this.configure(request, 'THERAPY_TYPE_CONFIGURED', (tx) => tx.therapyType.update({ where: { id: requireId(id) }, data }));
  }

  @Put('doctors/:id/clinic')
  async assignDoctor(@Req() request: IncomingMessage, @Param('id') id: string, @Body() body: ClinicAffiliationDto) {
    return this.configure(request, 'DOCTOR_CLINIC_CHANGED', async (tx) => {
      const { userId, clinicId } = await tx.doctorProfile.update({
        where: { userId: requireId(id), user: { role: 'DOCTOR', active: true } }, data: { clinicId: body.clinicId ?? null },
        select: { userId: true, clinicId: true },
      });
      return { id: userId, clinicId };
    });
  }

  private async configure<Result extends { id: string }>(
    request: IncomingMessage, action: CatalogAction, write: (tx: Prisma.TransactionClient) => Promise<Result>,
  ) {
    const user = await this.auth.current(request);
    if (user.role !== 'ADMIN') throw new ForbiddenException();
    try {
      return await this.db.$transaction(async (tx) => {
        const result = await write(tx);
        await audit(tx, action, user.id, result.id);
        return result;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException('That catalog entry already exists');
        if (error.code === 'P2025' || error.code === 'P2003') throw new NotFoundException('Catalog entry unavailable');
      }
      throw error;
    }
  }
}
