# Tests
The baseline suite in `backend/test/baseline.test.cjs` starts the real NestJS API on an ephemeral loopback port. It checks auth, doctor verification and availability, appointment approval and cancellation, concurrent booking, and PostgreSQL scheduling constraints.

1. Create an empty local PostgreSQL database named `ayursutra_test`. With the project Compose service running, execute `createdb` within that container using the configured PostgreSQL user. Keep this database separate from the development database.
2. Set `TEST_DATABASE_URL` to its loopback connection URL in your shell, using local credentials. The runner rejects other database names, remote hosts, URL options, and production mode.
3. From `backend/`, install dependencies with `npm ci` and run `npm run db:generate`. In PowerShell, apply the checked-in migrations with `$env:DATABASE_URL = $env:TEST_DATABASE_URL`, then `npm run db:deploy`. Remove the shell-only `DATABASE_URL` override before starting the development backend.
4. From `backend/`, run `npm test`. Tests create unique synthetic `@example.test` accounts and retain their fixtures in the dedicated database.
