# AyurSutra 2.0
Panchakarma patient management and therapy scheduling — development baseline.

## Run locally
On Windows, double-click `START_AYURSUTRA.bat` from this project directory once dependencies and `backend/.env` are configured. It starts the existing local PostgreSQL container, builds the existing apps, and opens the portal after checking database health and the frontend JavaScript asset. The persistent frontend serves the built bundle through loopback Vite preview. Use `START_AYURSUTRA.bat -NoBrowser` to skip opening a tab.

- `CHECK_STATUS.bat` reports the managed processes, ports, and service health. Startup and server logs are in `.ayursutra-local/`.
- `STOP_AYURSUTRA.bat` stops this checkout's frontend, backend, and Compose PostgreSQL service. Docker Desktop and the database volume remain intact.
- An on-demand Windows Task Scheduler task runs under the signed-in user and remains running after the launcher closes. Run the startup script again after a reboot or sign-out.
- Use `http://localhost:8080` to sign in because it matches `APP_ORIGIN`. `http://127.0.0.1:8080` also serves pages and supports read-only health checks.

### First-time setup or manual startup
Use Node.js 22 and npm. Follow `backend/README.md` to start local PostgreSQL, apply the checked-in migration, and start the NestJS API. In a second terminal, from the project root:

```sh
cd frontend
npm ci
npm run dev
```

Open `http://localhost:8080/portal` for the connected role portals. The frontend proxies `/api` to the local API on port `3000`.

## Status
The landing page links to the PostgreSQL-backed portal for verified practitioners, appointments, and care workflows. Emergency guidance directs visitors to their local emergency service. Use local synthetic data during development and QA.

## Structure
- frontend: React, TypeScript, and Vite application
- backend: NestJS and Prisma API, migrations, and integration tests
- database: original MySQL schema (reference only)
- docs/reference: original HTML and screenshots
- tests: local verification setup

## Verification
See `FINAL_REVIEW.md` for the release assessment, `TESTING.md` for observed results, and `ROADMAP.md` for the remaining phases.

See `DEVELOPER_HANDBOOK.md` for the complete module/API/model inventory, exact database storage, configuration, private demo setup and backups. `SETUP_DEMO_ACCOUNTS.bat` creates synthetic accounts without overwriting existing users; read the generated ignored credential file privately. `OPEN_PRISMA_STUDIO.bat` and `STOP_PRISMA_STUDIO.bat` manage loopback Studio on port 5555. The current requirements reconciliation is in `docs/REQUIREMENTS_AUDIT.md`.

## Historical Notes

These entries describe the state of the original handoff. See the verification log for the current tested baseline.

## v0.3 authentication foundation (unverified)
Patient self-registration, login, session lookup and logout endpoints; `/portal` frontend. Doctor/admin provisioning is not exposed publicly. Uses Node scrypt (not Argon2id yet), hashed opaque session tokens, strict HTTP-only cookies and origin checks. Rate limiting, verification, recovery, MFA, migrations, role-specific resource authorization and dashboard features remain pending. Do not expose publicly or use real patient data. Local frontend port 8080 proxies API port 3000. Copy backend `.env.example` to `.env`, configure local PostgreSQL, install dependencies, generate Prisma client and run `npm run db:migrate -- --name init` before starting. No runtime verification yet.

### v0.4 appointment workflow
Patient booking, verified doctor directory, doctor approval/completion, cancellation and ownership checks added. Serializable PostgreSQL transactions protect overlap checks; concurrent requests may require retry. Doctor availability, provisioning UI, database migrations, rate limiting and runtime tests remain pending. Booking UI currently requests 30-minute intervals; no availability guarantee until doctor approval. Do not use real medical data.

### v0.5 availability and restricted admin
Doctors can publish future availability intervals; booking now requires a containing interval. Admin can list and verify existing doctor accounts after independent credential checks. Basic portal controls added. Doctor account provisioning, availability editing, patient slot selection UI, audit logs, migrations and runtime tests remain pending. Syntax transpilation is not type checking or integration testing.
