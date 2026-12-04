import { BadRequestException, Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { IncomingMessage } from 'node:http';
import { loadConfig } from '../config';
import { VerificationCodeDto } from '../request.dto';
import { AccountMail } from './account-mail';
import { AuthService, Database } from './auth';
import { AuthThrottle } from './throttle';

const purpose = 'verify-code';
const lifetime = 10 * 60_000;
const cooldown = 60_000;
const localSecret = randomBytes(32);

@Controller('auth/verify/code')
export class EmailCodeController {
  constructor(private readonly db: Database, private readonly auth: AuthService,
    private readonly throttle: AuthThrottle, private readonly mail: AccountMail) {}

  @Post('request')
  @HttpCode(204)
  async requestCode(@Req() req: IncomingMessage) {
    const user = await this.auth.current(req);
    this.throttle.linkRequest(purpose, req.socket.remoteAddress ?? 'unknown', user.email);
    return this.mail.accept(loadConfig().origin, purpose, user.email, () => this.db.$transaction(async tx => {
      const [account] = await tx.$queryRaw<{emailVerifiedAt: Date | null}[]>`
        SELECT "emailVerifiedAt" FROM "User" WHERE id = ${user.id} AND email = ${user.email} AND active FOR UPDATE`;
      if (!account || account.emailVerifiedAt) return;
      const where = { userId_purpose: { userId: user.id, purpose } };
      const previous = await tx.accountLink.findUnique({ where });
      const now = Date.now();
      if (previous && previous.expiresAt.getTime() - lifetime + cooldown > now) return;
      const code = randomInt(100_000_000).toString().padStart(8, '0');
      const data = { email: user.email, digest: this.digest(user.id, user.email, code).toString('hex'),
        expiresAt: new Date(now + lifetime), attempts: 0 };
      await tx.accountLink.upsert({ where, update: data, create: { ...data, userId: user.id, purpose } });
      return code;
    }));
  }

  @Post('confirm')
  @HttpCode(204)
  async confirmCode(@Req() req: IncomingMessage, @Body() body: VerificationCodeDto) {
    const user = await this.auth.current(req);
    this.throttle.linkConfirm(purpose, req.socket.remoteAddress ?? 'unknown');
    const verified = await this.db.$transaction(async tx => {
      const [account] = await tx.$queryRaw<{emailVerifiedAt: Date | null}[]>`
        SELECT "emailVerifiedAt" FROM "User" WHERE id = ${user.id} AND email = ${user.email} AND active FOR UPDATE`;
      if (!account || account.emailVerifiedAt) return false;
      const where = { userId_purpose: { userId: user.id, purpose } };
      const challenge = await tx.accountLink.findUnique({ where });
      if (!challenge || challenge.email !== user.email || challenge.expiresAt <= new Date() || challenge.attempts >= 5) return false;
      if (!timingSafeEqual(Buffer.from(challenge.digest, 'hex'), this.digest(user.id, user.email, body.code))) {
        await tx.accountLink.update({ where, data: { attempts: { increment: 1 } } });
        return false;
      }
      await tx.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
      await tx.accountLink.deleteMany({ where: { userId: user.id, purpose: { in: [purpose, 'verify'] } } });
      return true;
    });
    if (!verified) throw new BadRequestException();
  }

  private digest(userId: string, email: string, code: string) {
    const secret = loadConfig().csrfSecret;
    return createHmac('sha256', secret ? Buffer.from(secret, 'hex') : localSecret)
      .update(JSON.stringify([purpose, userId, email, code])).digest();
  }
}
