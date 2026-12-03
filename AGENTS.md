# AyurSutra 2.0 — Engineering & AI Agent Instructions

**Project**: AyurSutra 2.0 ("Bridging Ancient Ayurvedic Wisdom with Modern Technology")
**Project Root**: `AyurSutra-2.0/` (containing `frontend/`, `backend/`, `database/`, `docs/`, `tests/`)

## 1. Mandatory Session Startup Protocol

Before proposing changes or writing code in any conversation:
1. Read `PROJECT_CONTEXT.md`, `ROADMAP.md`, `PROGRESS.md`, `SECURITY.md`, and `TESTING.md`.
2. Inspect the actual source files you plan to touch; never rely solely on conversation history or historical implementation claims.
3. Distinguish **implemented** code (exists on disk) from **verified** behavior (compiled, migrated, and tested at runtime).
4. Use this file and the five project documents above as the durable source of project context across sessions. When recovering interrupted work, reconcile the handoff with the files and verification evidence before resuming the first unfinished roadmap task.

## 2. Architecture & Repository Boundaries

- **Modify the master codebase only**: Work strictly inside `AyurSutra-2.0/`. Never create duplicate applications, parallel scaffolds, or unnecessary nested projects.
- **Modular monolith**: Backend is Node.js + NestJS + TypeScript (`backend/`) with PostgreSQL + Prisma ORM (`backend/prisma/schema.prisma`). Frontend is React + TypeScript + Vite + Tailwind CSS + Shadcn UI + React Router + TanStack Query + Lucide React + Recharts (`frontend/`).
- **No unapproved stack changes**: Do not introduce microservices, extra languages, or heavy dependencies without documenting engineering justification in `PROJECT_CONTEXT.md` first.
- **Preserve identity & assets**: Maintain AyurSutra's green/teal Ayurvedic branding, `SIH25023` Panchakarma core domain, `database/original-mysql.sql` (reference only), and `docs/reference/` assets. Never copy or merge third-party/friend implementations blindly.
- **Legacy cleanup discipline**: Legacy Supabase/Lovable artifacts in `frontend/src/integrations/supabase/` and `frontend/supabase/` must not be used for active persistence; migrate all features to the NestJS + PostgreSQL backend.

## 3. Coding Standards

- **TypeScript strictness**: Backend enforces `strict: true`. Frontend must migrate toward strict TypeScript (`strict: true`, no `any` in new code).
- **UTC in storage, local in UI**: Store all timestamps in PostgreSQL as `TIMESTAMPTZ` in UTC (`Z`). Render dates/times in the user's configured or browser local time zone with explicit timezone awareness.
- **Modularity & single responsibility**: Split monolithic controller/page files into clean NestJS modules (`controller`, `service`, `dto`, `guards`, `prisma`) and modular React feature components.
- **No fabricated clinical or UI data**:
  - Never hardcode production patient records, fake dashboard statistics, fake recovery percentages, or simulated diagnoses.
  - Never show fake booking confirmations or fake emergency dispatch alerts. Emergency UI must use location-appropriate guidance and clear disclaimers if only opening a dialer.
  - Use isolated synthetic data only for dev seeds and automated tests.
- **Internationalization & accessibility**: Build with English (`en`) and Hindi (`hi`) i18n readiness, international phone formats (E.164), global time zones, and WCAG 2.2 AA accessibility (keyboard navigation, semantic HTML, contrast, loading/empty/error states).

## 4. Security & Privacy Rules (Mandatory)

- **Server-side authorization**: Every endpoint must enforce authentication, role checks (`PATIENT`, `DOCTOR`, `ADMIN`), and resource ownership/assignment checks server-side. Frontend route guards are UX only.
- **Data isolation**:
  - `PATIENT`: own profile, appointments, treatment plans, sessions, symptoms, prescriptions, and records only.
  - `DOCTOR`: must be active AND verified (`verifiedAt IS NOT NULL`) to practice; access only assigned patients and authorized records.
  - `ADMIN`: minimal operational access (doctor verification, account provisioning/suspension, clinic/therapy config, audit logs). **Never grant admins unrestricted default access to private patient medical records.**
- **Privilege escalation prevention**: Users must never set or elevate their own `role` or `verifiedAt` fields via registration or profile updates.
- **Scheduling integrity**: Protect all booking/rescheduling against race conditions with PostgreSQL transactions AND database-level exclusion/range constraints in migrations.
- **Secrets & logs**: Never hardcode secrets, commit `.env`, or log passwords, session tokens, PII, or PHI. Validate all environment variables at startup.
- **Compliance honesty**: Consider GDPR, HIPAA, and Indian DPDP principles, but never claim regulatory compliance or medical certification without independent audit.

## 5. Autonomous Development & Escalation Rules

Work autonomously through routine engineering tasks: reading files, modifying workspace code, installing project-local npm packages, running local builds/dev servers, running tests, and updating documentation.

Act as the autonomous lead developer for the existing AyurSutra codebase. Plan development and implement pending features in `ROADMAP.md` dependency order. Own compilation and runtime fixes, local database maintenance, frontend and backend execution, application testing, security review, UI/UX improvements, and project documentation within the approved scope.

After each task, verify the implementation, run the relevant tests, fix issues found within scope, and record the observed results and next task in `PROGRESS.md`. Continue through approved work without waiting for a new prompt after routine tasks. Follow the roadmap phase gates and stop at completion, a genuine blocker, or a usage limit. Preserve existing code and requirements, report only observed results, and never bypass security or approval restrictions.

**Stop and ask the user only when genuinely required for**:
- External API credentials, service accounts, or paid services
- Additional expenses or required system permissions
- System-wide software installation outside the project
- Destructive operations or operations on unknown/production databases
- Changes outside the workspace
- Consequential product or architectural decisions
- GitHub pushes or production deployments

## 6. Definition of Done

Create a local Git commit after each completed, verified codebase change. Use a descriptive commit message and include only files that belong to that change. Push commits only when the user requests a push.

A feature or phase is **NOT** complete just because code is written. It is complete only when:
1. Implementation exists in the master codebase.
2. Frontend, backend, and database integration is verified end-to-end.
3. Compilation/type-checking (`tsc`, `vite build`) and linting pass.
4. Automated tests (unit, integration, authorization, concurrency where relevant) pass.
5. Runtime behavior is verified against a real PostgreSQL instance.
6. Security implications and error handling are reviewed.
7. `PROGRESS.md`, `TESTING.md`, and `SECURITY.md` reflect observed reality (never fabricate or extrapolate test results).

For final QA, run the browser suite with installed Chrome or Edge against the dedicated loopback `ayursutra_test` database. Keep synthetic test screenshots and sanitized diagnostics under the ignored `frontend/test-results/` directory. Record remaining browser, accessibility, security, and release gates in `FINAL_REVIEW.md`. Never reset a database to make verification pass.

The persistent launcher serves a built frontend preview and checks its JavaScript asset. Do not overlap a frontend build with a browser run that serves the same dist directory; the isolated browser suite snapshots its bundle. Do not overlap database restart with integration tests. Use bounded Docker commands and the lightweight version probe because broad engine queries have stalled locally. See DEVELOPER_HANDBOOK.md for Studio, demo credentials, exact storage and backup procedures; keep credential and backup files private.

For product design changes, review the running portal with synthetic accounts before and after edits. Check normal and narrow layouts for all three roles. Map workflow claims to real API and database behavior, and distinguish test coverage from manual or independent review.
