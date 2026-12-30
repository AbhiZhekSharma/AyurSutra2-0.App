import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ServiceUnavailableException,
  Controller,
  Post,
  Get,
  Body,
  Header,
  Logger,
  Req,
  Res,
  HttpCode,
  Module,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient, Prisma } from '@prisma/client';
import { randomBytes, createHash } from 'node:crypto';
import { IncomingMessage } from 'node:http';
import { dummyPasswordHash, hashPassword, isLegacyPasswordHash, verifyPassword } from './password';
import { RoleSignInDto, PatientRegistrationDto, emailPattern } from '../request.dto';
import { AuthThrottle } from './throttle';
import { readCookie, sessionCookie } from './cookies';
import { audit } from '../audit';

export { hashPassword, verifyPassword } from './password';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const ttl = 8 * 60 * 60 * 1000;
const cleanupInterval = 30 * 60 * 1000;
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
};
export const publicUser = { id: true, email: true, role: true, verifiedAt: true, emailVerifiedAt: true, uiLanguage: true } as const;

export function parseCredentials(body: unknown) {
  if (!body || typeof body !== 'object') throw new BadRequestException('Invalid credentials');
  const { email, password } = body as Record<string, unknown>;
  if (
    typeof email !== 'string' ||
    email.length > 254 ||
    !emailPattern.test(email) ||
    typeof password !== 'string' ||
    password.length < 12 ||
    password.length > 128
  ) {
    throw new BadRequestException('Valid email and password of 12–128 characters required');
  }
  return { email: email.trim().toLowerCase(), password };
}

@Injectable()
export class Database extends PrismaClient implements OnModuleDestroy {
  async onModuleDestroy() {
    await this.$disconnect();
  }
}

@Injectable()
export class AuthService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AuthService.name);
  private cleanupTimer?: NodeJS.Timeout;

  constructor(private readonly db: Database) {}

  onModuleInit() {
    this.cleanupTimer = setInterval(() => {
      void this.purgeExpiredSessions().catch(() => this.logger.error('Expired session cleanup failed'));
    }, cleanupInterval).unref();
  }

  onModuleDestroy() {
    clearInterval(this.cleanupTimer);
  }

  async purgeExpiredSessions() {
    await this.db.session.deleteMany({ where: { expiresAt: { lte: new Date() } } });
  }

  async register(body: PatientRegistrationDto) {
    const { email, password } = parseCredentials(body);
    // Spend the same password-hashing work before checking address eligibility.
    const passwordHash = await hashPassword(password);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await this.db.$transaction(async (tx) => {
          const pendingInvitation = await tx.accountInvitation.findFirst({
            where: { email, acceptedAt: null, expiresAt: { gt: new Date() } }, select: { id: true },
          });
          if (pendingInvitation) return;
          const existing = await tx.user.findUnique({ where: { email }, select: { id: true } });
          if (existing) return;
          const user = await tx.user.create({
            data: {
              email, passwordHash, role: 'PATIENT', uiLanguage: body.uiLanguage,
              patientProfile: { create: { displayName: body.displayName, timeZone: body.timeZone ?? 'UTC' } },
            },
            select: { id: true },
          });
          await audit(tx, 'PATIENT_REGISTERED', user.id, user.id);
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        return;
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
        const target = error.meta?.target;
        if (error.code === 'P2002' && Array.isArray(target) && target.length === 1 && target[0] === 'email') return;
        if (error.code !== 'P2034') throw error;
      }
    }
    throw new ServiceUnavailableException();
  }

  async login(body: unknown, expectedRole?: RoleSignInDto['expectedRole']) {
    const { email, password } = parseCredentials(body);
    const user = await this.db.user.findUnique({ where: { email } });
    const valid = await verifyPassword(password, user?.passwordHash ?? dummyPasswordHash);
    if (!user || !user.active || !valid || (expectedRole && user.role !== expectedRole)) {
      await audit(this.db, 'LOGIN_FAILED', undefined, user?.id);
      throw new UnauthorizedException('Invalid credentials');
    }
    const token = randomBytes(32).toString('hex');
    const upgradedHash = isLegacyPasswordHash(user.passwordHash) ? await hashPassword(password) : undefined;
    await this.db.$transaction(async (tx) => {
      const accounts = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "User" WHERE "id" = ${user.id} AND "active" AND "passwordHash" = ${user.passwordHash} FOR UPDATE
      `;
      if (!accounts.length) throw new UnauthorizedException('Invalid credentials');
      if (upgradedHash) await tx.user.update({ where: { id: user.id }, data: { passwordHash: upgradedHash } });
      await tx.session.create({
        data: { tokenHash: hash(token), userId: user.id, expiresAt: new Date(Date.now() + ttl) },
      });
      await audit(tx, 'LOGIN_SUCCEEDED', user.id, user.id);
    });
    return {
      token,
      user: { id: user.id, email: user.email, role: user.role, verifiedAt: user.verifiedAt, emailVerifiedAt: user.emailVerifiedAt, uiLanguage: user.uiLanguage },
    };
  }

  private extractToken(req: IncomingMessage): string | null {
    const raw = readCookie(req.headers.cookie, sessionCookie);
    if (!raw || !/^[a-f0-9]{64}$/.test(raw)) return null;
    return raw;
  }

  token(req: IncomingMessage): string {
    const raw = this.extractToken(req);
    if (!raw) throw new UnauthorizedException();
    return raw;
  }

  async current(req: IncomingMessage) {
    const session = await this.db.session.findUnique({
      where: { tokenHash: hash(this.token(req)) },
      include: { user: { select: { ...publicUser, active: true } } },
    });
    if (!session || session.expiresAt <= new Date() || !session.user.active) {
      throw new UnauthorizedException();
    }
    const { active, ...user } = session.user;
    return user;
  }

  async logout(req: IncomingMessage) {
    const raw = this.extractToken(req);
    if (!raw) return;
    await this.db.session.deleteMany({ where: { tokenHash: hash(raw) } });
  }

  async logoutAll(req: IncomingMessage) {
    const user = await this.current(req);
    await this.db.$transaction(async (tx) => {
      await tx.session.deleteMany({ where: { userId: user.id } });
      await audit(tx, 'SESSIONS_REVOKED', user.id, user.id);
    });
  }
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly throttle: AuthThrottle) {}

  @Post('register')
  @HttpCode(202)
  @Header('Cache-Control', 'no-store')
  async register(@Req() req: IncomingMessage, @Body() body: PatientRegistrationDto) {
    this.throttle.register(req.socket.remoteAddress ?? 'unknown');
    await this.auth.register(body);
    return { status: 'accepted' };
  }

  @Post('login')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async login(@Req() req: IncomingMessage, @Body() body: RoleSignInDto, @Res({ passthrough: true }) res: any) {
    const email = body.email.trim().toLowerCase();
    this.throttle.login(req.socket.remoteAddress ?? 'unknown', email);
    const { token, user } = await this.auth.login(body, body.expectedRole);
    this.throttle.loginSucceeded(email);
    res.cookie(sessionCookie, token, { ...options, maxAge: ttl });
    return user;
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@Req() req: IncomingMessage) {
    return this.auth.current(req);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: IncomingMessage, @Res({ passthrough: true }) res: any) {
    await this.auth.logout(req);
    res.clearCookie(sessionCookie, options);
  }

  @Post('logout-all')
  @HttpCode(204)
  async logoutAll(@Req() req: IncomingMessage, @Res({ passthrough: true }) res: any) {
    await this.auth.logoutAll(req);
    res.clearCookie(sessionCookie, options);
  }
}

@Module({
  providers: [Database, AuthService, AuthThrottle],
  controllers: [AuthController],
  exports: [Database, AuthService, AuthThrottle],
})
export class AuthModule {}
