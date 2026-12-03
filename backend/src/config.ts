export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const mode = env.NODE_ENV ?? 'development';
  if (!['development', 'test', 'production'].includes(mode)) {
    throw new Error('NODE_ENV must be development, test, or production');
  }

  const databaseUrl = env.DATABASE_URL && URL.canParse(env.DATABASE_URL) ? new URL(env.DATABASE_URL) : null;
  if (!databaseUrl || !['postgresql:', 'postgres:'].includes(databaseUrl.protocol) ||
    !databaseUrl.hostname || databaseUrl.pathname.length < 2 || databaseUrl.hash) {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL with a database name');
  }

  const defaultOrigin = mode === 'production' ? '' : 'http://localhost:8080';
  const origin = env.APP_ORIGIN ?? defaultOrigin;
  const parsedOrigin = URL.canParse(origin) ? new URL(origin) : null;
  if (!parsedOrigin || !['http:', 'https:'].includes(parsedOrigin.protocol) || origin !== parsedOrigin.origin ||
    (mode === 'production' && parsedOrigin.protocol !== 'https:')) {
    throw new Error('APP_ORIGIN must be a single HTTP origin, using HTTPS in production');
  }

  const rawPort = env.PORT ?? '3000';
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  const csrfSecret = env.CSRF_SECRET;
  if ((mode === 'production' || csrfSecret !== undefined) && !/^[a-f0-9]{64}$/i.test(csrfSecret ?? '')) {
    throw new Error('CSRF_SECRET must be a 32-byte hex key when provided and is required in production');
  }

  return { origin, port, secureCookies: mode === 'production', csrfSecret };
}
