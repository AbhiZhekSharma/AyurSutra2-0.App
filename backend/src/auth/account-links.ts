import { BadRequestException, Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { IncomingMessage } from 'node:http';
import { Database } from './auth';
import { AuthThrottle } from './throttle';
import { EmailDto, LinkTokenDto, PasswordLinkDto } from '../request.dto';
import { hashPassword } from './password';
import { deliverLink, prepareInbox } from './local-inbox';

type Purpose = 'reset' | 'verify';
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

@Controller('auth')
export class AccountLinksController {
  constructor(private readonly db: Database, private readonly throttle: AuthThrottle) {}

  @Post('reset/request')
  @HttpCode(204)
  async requestReset(@Req() req: IncomingMessage, @Body() body: EmailDto) {
    return this.issue('reset', req, body.email);
  }

  @Post('verify/request')
  @HttpCode(204)
  requestVerification(@Req() req: IncomingMessage, @Body() body: EmailDto) {
    return this.issue('verify', req, body.email);
  }

  private async issue(purpose: Purpose, req: IncomingMessage, recipient: string) {
    const email = recipient.toLowerCase();
    this.throttle.linkRequest(purpose, req.socket.remoteAddress ?? 'unknown', email);
    const origin = await prepareInbox();
    const token = randomBytes(32).toString('hex');
    await this.db.$transaction(async tx => {
      const [user] = await tx.$queryRaw<{id: string; emailVerifiedAt: Date | null}[]>`
        SELECT id, "emailVerifiedAt" FROM "User" WHERE email = ${email} AND active FOR UPDATE`;
      if (!user || (purpose === 'verify' && user.emailVerifiedAt)) return;
      const data = { email, digest: digest(token), expiresAt: new Date(Date.now() + 30 * 60000) };
      await tx.accountLink.upsert({ where: { userId_purpose: { userId: user.id, purpose } },
        update: data, create: { ...data, userId: user.id, purpose } });
      await deliverLink(email, purpose, origin + '/account/' + purpose + '#' + token);
    });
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
      await tx.session.deleteMany({ where: { userId: link.userId } });
    });
  }
}
