import 'reflect-metadata';
import { AccountLinksModule } from './auth/account-links.module';
import { ConsoleLogger, Controller, Get, Module, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { IncomingMessage, ServerResponse } from 'node:http';
import helmet from 'helmet';
import { AuthModule, Database } from './auth/auth';
import { AppointmentModule } from './appointments/appointments';
import { AdminModule } from './admin/admin';
import { DomainModule } from './domain/domain.module';
import { CareModule } from './care/care';
import { NotificationsModule } from './notifications/notifications';
import { DashboardModule } from './dashboard/dashboard';
import { AyurAiModule } from './ayurai/ayurai';
import { loadConfig } from './config';
import { DatabaseUnavailableException, SafeExceptionsFilter } from './http-errors';
import { performance } from 'node:perf_hooks';
import { createCsrfProtection } from './auth/csrf';

@Controller('health')
class HealthController {
  constructor(private readonly db: Database) {}

  @Get('live')
  live() {
    return { status: 'ok', scope: 'process' };
  }

  @Get()
  async health() {
    try {
      await this.db.$queryRaw`SELECT 1 FROM "User" LIMIT 0`;
      return { status: 'ok', scope: 'database', database: 'up' };
    } catch {
      throw new DatabaseUnavailableException();
    }
  }
}

@Module({
  imports: [AccountLinksModule, AuthModule, AppointmentModule, AdminModule, DomainModule, CareModule, NotificationsModule, DashboardModule, AyurAiModule],
  controllers: [HealthController],
})
export class AppModule {}

export async function createApp(config = loadConfig()) {
  const app = await NestFactory.create(AppModule, config.secureCookies ? { logger: new ConsoleLogger({ json: true }) } : {});
  if (config.secureCookies) {
    const logger = new ConsoleLogger('HTTP', { json: true });
    app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
      const started = performance.now();
      res.once('finish', () => logger.log({
        event: 'http_response', method: req.method, status: res.statusCode,
        durationMs: Math.round(performance.now() - started),
      }));
      next();
    });
  }
  const csrf = createCsrfProtection(config.secureCookies, config.csrfSecret);
  app.use(helmet());
  app.enableCors({
    origin: (requestOrigin: string | undefined, accept: (error: Error | null, allowed: boolean) => void) =>
      accept(null, requestOrigin === config.origin),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  });
  app.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method ?? '')) {
      next();
      return;
    }
    if (req.headers.origin !== config.origin || !csrf.accepts(req)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Request origin or CSRF token rejected' }));
      return;
    }
    next();
  });
  app.useGlobalPipes(new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    forbidUnknownValues: true,
    disableErrorMessages: true,
  }));
  app.useGlobalFilters(new SafeExceptionsFilter(app.getHttpAdapter()));
  app.setGlobalPrefix('api/v1');
  app.getHttpAdapter().get('/api/v1/auth/csrf', csrf.issue);
  app.enableShutdownHooks();
  return app;
}

async function bootstrap() {
  const config = loadConfig();
  const app = await createApp(config);
  const host = process.env.BIND_HOST ?? '127.0.0.1';
  if (host !== '127.0.0.1' && host !== '0.0.0.0') throw new Error('Invalid BIND_HOST');
  await app.listen(config.port, host);
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('Failed to start AyurSutra API:', err instanceof Error ? err.message : 'Unexpected error');
    process.exitCode = 1;
  });
}
