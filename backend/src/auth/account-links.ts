import { BadRequestException, Body, Controller, ForbiddenException, Header, HttpCode, Injectable, Logger, Post, Req } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { IncomingMessage } from 'node:http';
import { Prisma } from '@prisma/client';
import { AuthService, Database } from './auth';
import { AuthThrottle } from './throttle';
import { EmailDto, LinkTokenDto, PasswordLinkDto, PatientRegistrationDto } from '../request.dto';
import { hashPassword } from './password';
import { AccountMail, LinkPurpose } from './account-mail';
import { loadConfig } from '../config';
import { audit } from '../audit';
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class AccountLinkIssuer {
  private readonly logger = new Logger(AccountLinkIssuer.name);
  constructor(private readonly db: Database, private readonly throttle: AuthThrottle, private readonly mail: AccountMail) {}

  async issue(purpose: LinkPurpose, req: IncomingMessage, recipient: string, admin?: { id: string; targetId: string }) {
    const email = recipient.toLowerCase();
    this.throttle.linkRequest(purpose, req.socket.remoteAddress ?? 'unknown', email);
    return this.submit(purpose, email, admin);
  }

  async verifyNewPatient(account: { id: string; email: string }) {
    try {
      await this.submit('verify', account.email, undefined, account.id);
    } catch {
      this.logger.warn({ event: 'registration_verification_unavailable' });
    }
  }

  private submit(purpose: LinkPurpose, email: string, admin?: { id: string; targetId: string }, newPatientId?: string) {
    return this.mail.accept(loadConfig().origin, purpose, email, () => this.db.$transaction(async tx => {
      if (admin) {
        const [actor] = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "User" WHERE id = ${admin.id} AND role = 'ADMIN' AND active FOR SHARE`;
        if (!actor) throw new ForbiddenException();
      }
      const token = randomBytes(32).toString('hex');
      const [user] = await tx.$queryRaw<{id: string; emailVerifiedAt: Date | null}[]>`
        SELECT id, "emailVerifiedAt" FROM "User" WHERE email = ${email} AND active
        ${admin ? Prisma.sql`AND id = ${admin.targetId} AND role IN ('PATIENT','DOCTOR')` : Prisma.empty}
        ${newPatientId ? Prisma.sql`AND id = ${newPatientId} AND role = 'PATIENT'` : Prisma.empty}
        FOR UPDATE`;
      if (!user || (purpose === 'verify' && user.emailVerifiedAt)) return;
      const data = { email, digest: digest(token), expiresAt: new Date(Date.now() + 30 * 60000) };
      await tx.accountLink.upsert({ where: { userId_purpose: { userId: user.id, purpose } },
        update: data, create: { ...data, userId: user.id, purpose } });
      if (admin) await audit(tx, 'ADMIN_PASSWORD_RESET_REQUESTED', admin.id, user.id);
      return token;
    }), newPatientId ? 'registration' : 'request');
  }
}

@Controller('auth')
export class AccountLinksController {
  constructor(private readonly db: Database, private readonly throttle: AuthThrottle, private readonly issuer: AccountLinkIssuer, private readonly auth: AuthService) {}

  @Post('register')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  async register(@Req() req: IncomingMessage, @Body() body: PatientRegistrationDto) {
    this.throttle.register(req.socket.remoteAddress ?? 'unknown');
    const account = await this.auth.register(body);
    if (account) await this.issuer.verifyNewPatient(account);
    return { status: 'accepted' };
  }

  @Post('reset/request')
  @HttpCode(204)
  async requestReset(@Req() req: IncomingMessage, @Body() body: EmailDto) {
    return this.issuer.issue('reset', req, body.email);
  }

  @Post('verify/request')
  @HttpCode(204)
  requestVerification(@Req() req: IncomingMessage, @Body() body: EmailDto) {
    return this.issuer.issue('verify', req, body.email);
  }

  @Post('reset/confirm')
  @HttpCode(204)
  async reset(@Req() req: IncomingMessage, @Body() body: PasswordLinkDto) {
    return this.confirm(req, body.token, { purpose: 'reset', password: body.password });
  }

  @Post('verify/confirm')
  @HttpCode(204)
  verify(@Req() req: IncomingMessage, @Body() body: LinkTokenDto) {
    return this.confirm(req, body.token, { purpose: 'verify' });
  }

  private async confirm(req: IncomingMessage, token: string, action: { purpose: 'reset'; password: string } | { purpose: 'verify' }) {
    const { purpose } = action;
    this.throttle.linkConfirm(purpose, req.socket.remoteAddress ?? 'unknown');
    const tokenHash = digest(token);
    const link = await this.db.accountLink.findUnique({ where: { digest: tokenHash } });
    if (!link || link.purpose !== purpose || link.expiresAt <= new Date()) throw new BadRequestException();
    const passwordHash = action.purpose === 'reset' ? await hashPassword(action.password) : null;
    await this.db.$transaction(async tx => {
      const users = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "User" WHERE id = ${link.userId} AND email = ${link.email} AND active FOR UPDATE`;
      if (!users.length) throw new BadRequestException();
      const claimed = await tx.accountLink.deleteMany({ where: { digest: tokenHash, purpose, expiresAt: { gt: new Date() } } });
      if (!claimed.count) throw new BadRequestException();
      if (passwordHash === null) {
        await tx.user.update({ where: { id: link.userId }, data: { emailVerifiedAt: new Date() } });
        return;
      }
      await tx.user.update({ where: { id: link.userId }, data: { passwordHash } });
      await tx.accountLink.deleteMany({ where: { userId: link.userId, purpose: 'verify-code' } });
      await tx.session.deleteMany({ where: { userId: link.userId } });
    });
  }
}
