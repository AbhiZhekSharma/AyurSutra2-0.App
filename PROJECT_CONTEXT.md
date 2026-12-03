# AyurSutra 2.0 — Project Context

**Project Name**: AyurSutra 2.0
**Tagline**: Bridging Ancient Ayurvedic Wisdom with Modern Technology.
**Origin**: Smart India Hackathon 2025 — Problem Statement `SIH25023` (Panchakarma therapy scheduling and patient treatment management).
**Original Repository**: https://github.com/AbhiZhekSharma/AyurSutra.App
**Original Handover Version**: `v0.5`. Current verification lives in PROGRESS.md and TESTING.md.
**Handover Context Captured**: 2026-11-25

---

## 1. Project History & Evolution

1. **Original SIH 2025 Prototype (`AyurSutra.App`)**:
   - Included a React/Vite/Tailwind/Shadcn/Supabase frontend (`frontend/`), HTML mobile/desktop prototypes (`docs/reference/page1.html`–`page6.html`), UI screenshots (`docs/reference/ayursutra-dashboard.png`, `ayursutra-mobile.png`), and a MySQL schema (`database/original-mysql.sql`).
   - A friend's separate AyurSutra implementation was previously inspected for ideas only; no code was merged, and AyurSutra's original identity and `SIH25023` scope are preserved.
2. **Version 0.1 (Consolidation & Safety Baseline)**:
   - Consolidated original React frontend under `frontend/`.
   - Preserved original MySQL schema and HTML/PNG design references.
   - Removed misleading appointment confirmation toast and fake emergency dispatch alert (`BookingModal.tsx` now states booking is unavailable; `SosBar.tsx` opens `tel:112` with an explicit no-auto-alert disclaimer).
   - Excluded environment credentials.
3. **Version 0.2 (Backend Scaffold)**:
   - Added NestJS + TypeScript + Prisma (`backend/`) with PostgreSQL `User`, `Session`, and `Appointment` models, `helmet`, origin check, and `GET /api/v1/health`.
4. **Version 0.3 (Auth Foundation — Unverified)**:
   - Added patient self-registration, login, `me`, and logout with `scrypt` password hashing, SHA-256 hashed opaque session tokens, HTTP-only `strict` cookies, 8-hour session TTL, and basic `/portal` UI shell.
5. **Version 0.4 (Appointments — Unverified)**:
   - Added verified doctor directory, patient booking, doctor approval/completion, patient/doctor cancellation, and `Serializable` Prisma transaction overlap checks.
6. **Version 0.5 (Availability & Restricted Admin — Unverified)**:
   - Added `Availability` model, doctor availability publishing endpoints, availability containment check during booking, and minimal `/api/v1/admin` doctor listing and verification endpoints.

> **Historical Caveat**: The original handover reported static syntax checks across 70 TypeScript files. Antigravity subsequently installed dependencies and made local setup and implementation changes. Use `PROGRESS.md` and `TESTING.md` for independently observed verification results.

### v0.9 Archive Reconciliation

The current workspace remains the master. The separate v0.9 ZIP was extracted for read-only comparison. Of 156 paths in the combined source inventory, 87 matched after newline normalization, 21 differed, 15 were archive-only, and 33 were master-only. The source checkpoint and full inventory are in the workspace's `.dist` directory.

- **Reuse selectively**: v0.9's pure slot suggestion logic and patient rescheduling flow belong in Phase 4. Its care plans, phase milestones, and symptom reports are Phase 5 inputs. Port the behavior into the existing API and portal, with typed DTOs, participant scoping, `PanchakarmaPhase`, and the shared CSRF client.
- **Retain master implementations**: Authentication and throttling, elevated invitations, session revocation, audit logging, profile and catalog schema, dependency lockfiles, and loopback configuration are already stronger or more current in the master. Supabase files and the archive's provisioning script are excluded from integration.
- **Migration policy**: Keep applied master migrations byte-for-byte. The archive's initial and booking migrations overlap master definitions. Reconcile archive-only database changes through new additive migrations and test locally before applying to the development database.

---

## 2. Actual Repository Structure & Inspected Reality

Actual project root: `C:\Users\ani12\Downloads\AyurSutra-2.0-v0.5\AyurSutra-2.0`

| Path | Observed Contents & Notes |
| :--- | :--- |
| `README.md` | Root overview and local startup guidance. |
| `.gitignore` | Ignores `node_modules/`, `dist/`, `.env`, `.env.*` (except `!.env.example`), `*.log`. |
| `backend/` | NestJS 11 + Prisma 6 + TypeScript API with a lockfile, local setup guidance, database migration, and PostgreSQL-backed baseline tests. |
| `frontend/` | React 18 + TypeScript 5.8 + Vite 5.4 + Tailwind 3.4 + Shadcn UI + React Router 6 + TanStack Query 5 + Recharts 2.15 + Lucide React. Contains `package-lock.json` and `bun.lockb`. Preserves AyurSutra green/teal CSS variables (`src/index.css`). |
| `database/original-mysql.sql` | Reference-only SIH MySQL schema (`Patients`, `Doctors`, `Treatments`, `Appointments`, `Prescriptions`, `Reminders`, `EmergencyAlerts` + synthetic sample rows). |
| `docs/PORTALS.md` | Defines portal boundaries and notes PostgreSQL exclusion constraints are required in migrations. |
| `docs/reference/` | `ayursutra-dashboard.png`, `ayursutra-mobile.png`, `page1.html`–`page6.html`. |
| `tests/README.md` | Local setup and commands for the baseline suite in `backend/test/`. |

### Missing Original Reference Materials
Compared against the project background, the following items are **not** present in the workspace:
- Project presentation recordings (video/slides).
- Application demonstration recordings.
- Original Figma design files, links, or exported design tokens (only `ayursutra-dashboard.png` and `ayursutra-mobile.png` are present).
- `docs/reference/style.css` referenced by `docs/reference/page1.html`.
- Font Awesome kit script (`https://kit.fontawesome.com/yourkit.js`) referenced by `docs/reference/page4.html`.
- Friend's separate AyurSutra implementation (intentionally excluded).
- Git repository history (`.git/` directory is not initialized).

---

## 3. Target Technology Stack & Architecture

### Design Reference and Local Management

The 2026-11-28 premium iteration adds local vector botanical artwork, an editorial landing page, split authentication, dedicated role navigation, and database-backed visual summaries. Security maintenance moves Vite from 5 to its patched 6 line and React Router from 6 to patched 7 using the same declarative BrowserRouter API and React 18. These are dependency maintenance changes within the existing architecture. Prisma remains on 6; scoped overrides update vulnerable CLI-only transitive packages. Verification and residual findings are recorded in TESTING.md and SECURITY.md.

On 2026-11-28 the supplied public reference `https://reply-point-94997374.figma.site` was inspected with installed Chrome. It shows a teal/green banner, rounded sign-in card, role options, and generous form spacing. The local redesign applies that visual direction to existing workflows. Authentication remains server-derived, and phone/biometric sign-in controls were not added because corresponding backend support does not exist.

Local development is managed by the existing on-demand Windows task through `START_AYURSUTRA.bat`, `STOP_AYURSUTRA.bat`, and `CHECK_STATUS.bat`. See `docs/DEVELOPER_GUIDE.md` for database, API, session, record, and backup management.

- **Architecture**: Modular Monolith (single NestJS backend + single React SPA + single PostgreSQL database). No microservices.
- **Backend**: Node.js, NestJS (`@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express`), TypeScript (`strict: true`), Prisma ORM (`@prisma/client`), `helmet`.
- **Frontend**: React, TypeScript, Vite, Tailwind CSS, Shadcn UI (Radix UI), React Router, TanStack Query, Lucide React, Recharts.
- **Database**: PostgreSQL with Prisma ORM + raw SQL migrations for PostgreSQL-specific constraints (`btree_gist` + `EXCLUDE USING gist` for non-overlapping active appointments).
- **Authentication**: Server-side opaque sessions in PostgreSQL, SHA-256 token hashing, HTTP-only cookies, `Argon2id` or properly tuned `scrypt` (`N >= 16384` / OWASP-recommended parameters).

---

## 4. Target Product Scope & Role Portals

All three portals connect to the same NestJS backend and PostgreSQL database:

1. **Patient Portal** (Primary Product Experience):
   - Secure registration & auth, patient profile, verified doctor directory, real slot availability viewing, appointment booking/rescheduling/cancellation, therapy calendar, personalized Panchakarma treatment journey & milestones, medical records, prescriptions, medication reminders, symptom reporting, treatment progress, notifications, privacy preferences.
2. **Doctor Portal** (Primary Product Experience):
   - Secure practitioner auth, professional verification status, availability management, appointment approval/rejection/rescheduling/completion, assigned patient management, authorized patient medical records, personalized Panchakarma treatment planning, therapy scheduling, prescriptions, clinical observations, treatment progress monitoring, clinical analytics.
3. **Admin Portal** (Minimal & Restricted):
   - Doctor verification, authorized doctor/admin account provisioning, account suspension/reactivation, clinic & room/resource management, Panchakarma therapy configuration, operational statistics, security audit logs.
   - **Strict boundary**: No unrestricted default access to private patient medical records.

### Connected Core Workflow
1. Patient registers and logs in.
2. Patient searches verified doctors and views real available slots (availability minus active bookings).
3. Patient books appointment -> backend validates availability & auth -> PostgreSQL prevents double-booking.
4. Doctor receives request -> approves or rejects -> patient sees updated status.
5. Doctor creates authorized Panchakarma treatment plan (**Purvakarma**, **Pradhanakarma**, **Paschatkarma**) with therapy sessions, durations, intervals, milestones, clinic rooms/resources.
6. Patient views scheduled therapy sessions -> doctor records completed sessions & clinical observations -> patient reports symptoms & sees real treatment progress -> follow-ups scheduled when needed.

---

## 5. Panchakarma Domain & Global Requirements

- **Three Panchakarma Phases**: `PURVAKARMA` (Preparation), `PRADHANAKARMA` (Main treatment), `PASCHATKARMA` (Post-treatment care).
- **Constraint-Based Scheduling Engine**: Must account for doctor availability, patient availability, existing active appointments/sessions, therapy duration, required treatment intervals, clinic rooms, clinic resources, time zones, concurrent booking races, rescheduling, and cancellation.
- **Global Readiness**: Multi-timezone (`UTC` storage, local display), international date/time & phone formats (E.164), English (`en`) and Hindi (`hi`) i18n architecture, WCAG 2.2 AA accessibility, low-bandwidth optimization, future multi-clinic schema readiness, location-appropriate emergency information (never assuming India-only users, never fake SOS dispatch).
- **Clinical Safety**: Medical decisions remain with qualified practitioners; never fabricate diagnoses, clinical recommendations, recovery percentages, or treatment effectiveness.
