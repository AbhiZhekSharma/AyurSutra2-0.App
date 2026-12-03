# AyurSutra developer management

## Run and stop locally

Double-click `START_AYURSUTRA.bat` in the project root. The on-demand Windows task starts Docker Desktop when required, waits for the existing PostgreSQL service, builds both existing apps, and starts the API and Vite preview. It checks database health and the compiled JavaScript asset before opening `http://localhost:8080/portal`. See `../DEVELOPER_HANDBOOK.md` for the complete current module, API, storage, Studio and private demo inventory.

Run `CHECK_STATUS.bat` for listeners, process ownership, and database-backed health. Run `STOP_AYURSUTRA.bat` to stop only the recorded application processes and this project's Compose database. Restart after Windows sign-out or reboot. The task has no automatic trigger.

The launcher can take several minutes during a cold Docker startup. Inspect `.ayursutra-local/supervisor.log` and the backend/frontend logs there. A historical Ready state alone does not prove a running service.

## Database and storage

PostgreSQL 16 is the `postgres` service in `docker-compose.yml`. The named volume `ayursutra_pgdata` (prefixed by the Compose project) is mounted at `/var/lib/postgresql/data` in the container. Docker Desktop manages its physical storage. Use `docker inspect ayursutra-postgres --format "{{json .Mounts}}"` to find the actual volume name.

Development uses `ayursutra` and synthetic automated tests use `ayursutra_test`. The database URL stays in ignored `backend/.env`. Never print it in logs. Check the migration history with `npm run db:deploy` only when applying reviewed migrations, or `npx prisma migrate status` for inspection.

From `backend/`, run `npx prisma studio --browser none` to inspect local data at `http://localhost:5555`. Studio uses `.env`. Treat editing/deleting rows as a privileged action and use synthetic data while developing. Stop Studio when finished.

## Architecture

The backend is a NestJS modular monolith. `backend/src/main.ts` installs validation, CORS, CSRF, security headers and exception handling. Prisma models and additive SQL migrations live in `backend/prisma/`. Applied migration files must remain unchanged.

The frontend is React, Vite and TypeScript. `frontend/src/pages/Portal.tsx` composes existing role-specific modules. `frontend/src/lib/api.ts` obtains signed CSRF tokens and sends mutations through the Vite proxy. The role in the authenticated API response controls the UI. Server authorization remains authoritative.

## Authentication and users

Patient registration assigns only PATIENT. First-admin provisioning is documented in `backend/README.md`. Subsequent doctor/admin accounts use admin-issued invitations. Doctors require independent credential verification before practicing.

Passwords use versioned scrypt. Random session tokens are carried in HTTP-only cookies, and only SHA-256 digests are stored. Sessions expire, logout revokes the current session, and all-device logout revokes all sessions for the current user. Suspension revokes sessions and live invitations. Never edit roles or verification flags as a shortcut around onboarding.

## API map

All routes are under `/api/v1`.

| Area | Routes |
| --- | --- |
| Health | `GET /health` checks PostgreSQL |
| Authentication | `/auth/register`, `/auth/login`, `/auth/me`, `/auth/csrf`, `/auth/logout`, `/auth/logout-all`, `/auth/invitations/accept` |
| Administration | `/admin/doctors`, `/admin/doctors/:id/verify`, `/admin/invitations`, `/admin/users/:id/suspend`, `/admin/users/:id/reactivate`, `/admin/audit` |
| Profiles | `/profiles/patient`, `/profiles/doctor` |
| Catalog | `/catalog/clinics`, clinic rooms/resources, `/catalog/therapies`, `/catalog/doctors/:id/clinic` |
| Appointments | `/appointments`, `/appointments/doctors`, `/appointments/doctors/:id/slots`, `/appointments/availability`, `/appointments/:id/reschedule`, `/appointments/:id/status` |
| Clinical | `/care`, plan milestones, symptoms, therapy-slots, sessions, observations, and prescriptions |
| Inbox | `/notifications`, `/notifications/medication-reminders`, `/notifications/:id/read` |
| Analytics | `/dashboard/summary` |

Inspect controller decorators and DTOs for supported methods and exact payloads. Mutations require the configured Origin, CSRF cookie, and `X-CSRF-Token`.

## Medical records

Treatment records are scoped to appointment participants. The verified assigned doctor authors plans, observations and prescriptions. Patients submit symptoms and see their shared records. Admins see operational data and audit events, with no general medical-record access. Records remain readable to participants after cancellation; closed plans reject clinical writes.

## Backups and recovery

Before a migration, create a PostgreSQL custom-format dump using `pg_dump -Fc` inside the container, then copy the resulting file to a protected local backup location. Use the configured local database username without putting passwords into command arguments. Verify a dump with `pg_restore --list` and restore into a separate disposable database for a recovery drill. Never restore over the active development database without explicit approval.

Keep database volumes during normal stop/start. Never run `docker compose down -v` as a recovery step. A connection refusal requires checking Docker, mapped ports, backend logs and listeners first. Database corruption or migration failures require backup and diagnosis before data changes.

## Verification

Run backend build and the PostgreSQL suite as documented in `TESTING.md`. Frontend checks are `npm run build`, `npx tsc --noEmit -p tsconfig.app.json`, and `npm run lint -- --max-warnings 0`. `npm run test:e2e` runs installed Chrome/Edge against the isolated test database and saves synthetic screenshots under ignored `frontend/test-results/`.
