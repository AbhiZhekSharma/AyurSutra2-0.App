import { BadRequestException, Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { IncomingMessage } from 'node:http';
import { Database } from './auth';
import { AuthThrottle } from './throttle';
import { EmailDto, PasswordLinkDto } from '../request.dto';
import { hashPassword } from './password';
import { deliverLink, prepareInbox } from './local-inbox';

const purpose = 'reset';
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

@Controller('auth')
export class AccountLinksController {
  constructor(private readonly db: Database, private readonly throttle: AuthThrottle) {}

  @Post('reset/request')
  @HttpCode(204)
  async requestReset(@Req() req: IncomingMessage, @Body() body: EmailDto) {
    const email = body.email.toLowerCase();
    this.throttle.linkRequest(purpose, req.socket.remoteAddress ?? 'unknown', email);
    const origin = await prepareInbox();
    const token = randomBytes(32).toString('hex');
    await this.db.$transaction(async tx => {
      const [user] = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "User" WHERE email = ${email} AND active FOR UPDATE`;
      if (!user) return;
      const data = { email, digest: digest(token), expiresAt: new Date(Date.now() + 30 * 60000) };
      await tx.accountLink.upsert({ where: { userId_purpose: { userId: user.id, purpose } },
        update: data, create: { ...data, userId: user.id, purpose } });
      await deliverLink(email, 'Reset your AyurSutra password', origin + '/account/reset#' + token);
    });
  }

  @Post('reset/confirm')
  @HttpCode(204)
  async reset(@Req() req: IncomingMessage, @Body() body: PasswordLinkDto) {
    this.throttle.linkConfirm(purpose, req.socket.remoteAddress ?? 'unknown');
    const tokenHash = digest(body.token);
    const link = await this.db.accountLink.findUnique({ where: { digest: tokenHash } });
    if (!link || link.purpose !== purpose || link.expiresAt <= new Date()) throw new BadRequestException();
    const passwordHash = await hashPassword(body.password);
    await this.db.$transaction(async tx => {
      const users = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "User" WHERE id = ${link.userId} AND email = ${link.email} AND active FOR UPDATE`;
      if (!users.length) throw new BadRequestException();
      const claimed = await tx.accountLink.deleteMany({ where: { digest: tokenHash, purpose, expiresAt: { gt: new Date() } } });
      if (!claimed.count) throw new BadRequestException();
      await tx.user.update({ where: { id: link.userId }, data: { passwordHash } });
      await tx.session.deleteMany({ where: { userId: link.userId } });
    });
  }
}
