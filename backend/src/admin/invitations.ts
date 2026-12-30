import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Header, Injectable, Post } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { audit } from '../audit';
import { Database, hashPassword, parseCredentials, publicUser } from '../auth/auth';
import { AcceptInvitationDto, IssueInvitationDto } from '../request.dto';

const invitationTtl = 24 * 60 * 60 * 1000;

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class InvitationService {
  constructor(private readonly db: Database) {}

  async issue(actorId: string, body: IssueInvitationDto) {
    const email = body.email.toLowerCase();
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + invitationTtl);
    const values = { role: body.role, tokenHash: digest(token), createdById: actorId, expiresAt, acceptedAt: null };

    try {
      await this.db.$transaction(async (tx) => {
        const issuer = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "User" WHERE "id" = ${actorId} AND "role" = 'ADMIN' AND "active" FOR UPDATE
        `;
        if (!issuer.length) throw new ForbiddenException();
        const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
        if (existing) throw new ConflictException('Unable to issue invitation');
        const invitation = await tx.accountInvitation.upsert({
          where: { email }, create: { email, ...values }, update: values, select: { id: true },
        });
        await audit(tx, 'INVITATION_ISSUED', actorId, invitation.id);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) {
        throw new ConflictException('Unable to issue invitation; retry');
      }
      throw error;
    }

    return { token, expiresAt };
  }

  async accept(body: AcceptInvitationDto) {
    const tokenHash = digest(body.token);
    const now = new Date();
    const invitation = await this.db.accountInvitation.findUnique({ where: { tokenHash } });
    if (!invitation || invitation.acceptedAt || invitation.expiresAt <= now || (body.expectedRole && invitation.role !== body.expectedRole)) {
      throw new BadRequestException('Invitation unavailable');
    }

    const { password } = parseCredentials({ email: invitation.email, password: body.password });
    const passwordHash = await hashPassword(password);
    try {
      return await this.db.$transaction(async (tx) => {
        const acceptedAt = new Date();
        const claimed = await tx.accountInvitation.updateMany({
          where: { id: invitation.id, tokenHash, acceptedAt: null, expiresAt: { gt: acceptedAt } },
          data: { acceptedAt },
        });
        if (!claimed.count) throw new BadRequestException('Invitation unavailable');
        const user = await tx.user.create({
          data: { email: invitation.email, role: invitation.role, passwordHash }, select: publicUser,
        });
        await audit(tx, 'INVITATION_ACCEPTED', user.id, invitation.id);
        return user;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Unable to accept invitation');
      }
      throw error;
    }
  }
}

@Controller('auth/invitations')
export class InvitationController {
  constructor(private readonly invitations: InvitationService) {}

  @Post('accept')
  @Header('Cache-Control', 'no-store')
  accept(@Body() body: AcceptInvitationDto) {
    return this.invitations.accept(body);
  }
}
