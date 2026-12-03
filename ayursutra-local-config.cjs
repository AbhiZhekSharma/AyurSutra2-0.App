try {
  const database = new URL(process.env.DATABASE_URL);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(database.hostname);
  const postgres = ['postgres:', 'postgresql:'].includes(database.protocol);
  const mode = process.env.NODE_ENV || 'development';
  const valid = local && postgres && (!database.port || database.port === '5432') &&
    database.pathname === '/ayursutra' && !database.search && !database.hash &&
    (process.env.PORT || '3000') === '3000' &&
    (process.env.APP_ORIGIN || 'http://localhost:8080') === 'http://localhost:8080' &&
    ['development', 'test'].includes(mode);
  if (!valid) process.exitCode = 1;
} catch {
  process.exitCode = 1;
}
