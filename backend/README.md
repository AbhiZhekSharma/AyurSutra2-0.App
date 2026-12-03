# AyurSutra 2.0 Backend API

NestJS + TypeScript + Prisma + PostgreSQL modular monolith API (`api/v1`).

## Setup
1. Set local PostgreSQL credentials in a project-root `.env` for Docker Compose, then run `docker compose up -d --wait` from the project root. The database binds to loopback.
2. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` to the local development database using the same credentials. URL-encode the username and password if necessary.
3. From `backend/`, run `npm ci`, `npm run db:generate`, and `npm run db:deploy` to apply the checked-in migrations to a fresh local database. Use `npm run db:migrate` when developing new migrations. Stop and inspect an existing database without migration history before applying the initial migration.
4. Start with `npm run dev` (listens on `127.0.0.1:3000`). Use `http://localhost:8080/portal` through the frontend proxy when developing with the example `APP_ORIGIN`.

See `../tests/README.md` for the isolated PostgreSQL integration suite.

## Browser Requests

Frontend mutations obtain a token from `GET /api/v1/auth/csrf` and send it in `X-CSRF-Token` with the CSRF cookie and configured `Origin`. Request a fresh token after signing in or out. For production, set `APP_ORIGIN` to the exact HTTPS origin and set `CSRF_SECRET` to a securely generated 32-byte key encoded as 64 hex characters.

## Elevated Accounts

Bootstrap the first admin from a trusted backend shell with `npm run provision`. Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` temporarily in that shell, then clear them. The command only creates a new account when the database has no admin. Keep bootstrap passwords out of command-line arguments and persistent config.

An authenticated admin can use the invitation form in `/portal` or `POST /api/v1/admin/invitations` with `email` and `role` (`DOCTOR` or `ADMIN`). Share the returned code privately with the intended recipient. The recipient uses **I have an invitation** in the portal or calls `POST /api/v1/auth/invitations/accept` with `token` and `password`. A token expires in 24 hours, is replaced when an invitation is reissued, and can only be redeemed once. Invited doctors still require independent verification.

For disposable local data, set `DEV_SEED_PASSWORD` before running `npm run db:seed` in development. This command never resets passwords or restores privileges for existing fixture accounts.
