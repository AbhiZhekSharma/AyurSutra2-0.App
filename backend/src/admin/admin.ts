import {
  Module,
  Controller,
  Get,
  Header,
  Post,
  Body,
  Req,
  Param,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IncomingMessage } from 'node:http';
import { audit } from '../audit';
import { AuthModule, AuthService, Database } from '../auth/auth';
import { IssueInvitationDto, uuidPattern } from '../request.dto';
import { InvitationController, InvitationService } from './invitations';

@Controller('admin')
class AdminController {
  constructor(
    private readonly auth: AuthService,
    private readonly db: Database,
    private readonly invitations: InvitationService,
  ) {}

  private async authorize(req: IncomingMessage) {
    const u = await this.auth.current(req);
    if (u.role !== 'ADMIN') throw new ForbiddenException();
    return u;
  }

  @Get('doctors')
  async doctors(@Req() req: IncomingMessage) {
    await this.authorize(req);
    return this.db.user.findMany({
      where: { role: 'DOCTOR' },
      select: { id: true, email: true, active: true, verifiedAt: true, doctorProfile: { select: { displayName: true, clinicId: true } } },
      take: 200,
      orderBy: { createdAt: 'desc' },
    });
  }

  @Get('audit')
  @Header('Cache-Control', 'no-store')
  async auditLog(@Req() req: IncomingMessage) {
    await this.authorize(req);
    return this.db.auditLog.findMany({ take: 100, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
  }

  @Post('invitations')
  @Header('Cache-Control', 'no-store')
  async invite(@Req() req: IncomingMessage, @Body() body: IssueInvitationDto) {
    const admin = await this.authorize(req);
    return this.invitations.issue(admin.id, body);
  }

  @Post('doctors/:id/verify')
  async verify(@Req() req: IncomingMessage, @Param('id') id: string) {
    const admin = await this.authorize(req);
    if (!uuidPattern.test(id)) throw new BadRequestException('Invalid identifier');
    await this.db.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: { id, role: 'DOCTOR', active: true, verifiedAt: null }, data: { verifiedAt: new Date() },
      });
      if (!updated.count) throw new ConflictException('Doctor unavailable or already verified');
      await audit(tx, 'DOCTOR_VERIFIED', admin.id, id);
    });
    return { verified: true };
  }

  @Post('users/:id/suspend')
  async suspend(@Req() req: IncomingMessage, @Param('id') id: string) {
    const admin = await this.authorize(req);
    if (!uuidPattern.test(id)) throw new BadRequestException('Invalid identifier');
    if (id === admin.id) throw new BadRequestException('Cannot suspend current admin session');
    try {
      await this.db.$transaction(async (tx) => {
        const actingAdmin = await tx.user.findFirst({ where: { id: admin.id, role: 'ADMIN', active: true }, select: { id: true } });
        if (!actingAdmin) throw new ForbiddenException();
        const updated = await tx.user.updateMany({ where: { id, active: true }, data: { active: false } });
        if (!updated.count) throw new ConflictException('Account unavailable or already suspended');
        await tx.session.deleteMany({ where: { userId: id } });
        await tx.accountLink.deleteMany({ where: { userId: id } });
        const now = new Date();
        await tx.accountInvitation.updateMany({
          where: { createdById: id, acceptedAt: null, expiresAt: { gt: now } }, data: { expiresAt: now },
        });
        await audit(tx, 'ACCOUNT_SUSPENDED', admin.id, id);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException('Account state changed; refresh and retry');
      }
      throw error;
    }
    return { suspended: true };
  }

  @Post('users/:id/reactivate')
  async reactivate(@Req() req: IncomingMessage, @Param('id') id: string) {
    const admin = await this.authorize(req);
    if (!uuidPattern.test(id)) throw new BadRequestException('Invalid identifier');
    await this.db.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({ where: { id, active: false }, data: { active: true } });
      if (!updated.count) throw new ConflictException('Account unavailable or already active');
      await audit(tx, 'ACCOUNT_REACTIVATED', admin.id, id);
    });
    return { active: true };
  }
}

@Module({ imports: [AuthModule], controllers: [AdminController, InvitationController], providers: [InvitationService] })
export class AdminModule {}
