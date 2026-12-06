# AyurSutra 2.0 — Development Roadmap

Development follows strict sequential verification: **never accumulate unverified features**. Each phase must meet the Definition of Done in `AGENTS.md` before moving to the next.

---

## Phase 1: Project Context Transfer & Memory Initialization (Complete)
- **Objective**: Inspect existing `v0.5` codebase, preserve existing docs/assets, capture complete context, identify missing materials and blockers, establish permanent project memory and Antigravity workspace rules.
- **Acceptance Criteria**:
  - `AGENTS.md`, `PROJECT_CONTEXT.md`, `ROADMAP.md`, `PROGRESS.md`, `SECURITY.md`, `TESTING.md` created in `AyurSutra-2.0/`.
  - `.agents/rules/` workspace rules configured.
  - Historical v0.1–v0.5 claims recorded as unverified.
  - No duplicate app or unnecessary code rewrite performed.

## Phase 2: Environment, Dependency & Database Baseline Verification (Complete)
- **Objective**: Make the existing `v0.5` codebase installable, compilable, migratable, and verifiable end-to-end.
- **Tasks**:
  - Install `backend` and `frontend` dependencies (`npm install` / `npm ci`) and generate `backend/package-lock.json`.
  - Provide local PostgreSQL development setup (e.g., `docker-compose.yml` for isolated dev/test DB) without touching any external/production DB.
  - Create initial Prisma migration(s) including PostgreSQL `btree_gist` extension and `EXCLUDE USING gist` constraints preventing overlapping active bookings for doctors and patients, plus positive interval `CHECK` constraints (`endsAt > startsAt`).
  - Fix any TypeScript compilation, Prisma client generation, ESLint, or Vite build errors in the existing `v0.5` code.
  - Verify `GET /api/v1/health`, auth register/login/me/logout, availability creation, appointment booking/approval/cancellation, and admin doctor verification against real PostgreSQL.
  - Add initial automated integration & concurrency tests in `tests/` or `backend/test/`.
- **Acceptance Criteria**:
  - `tsc --noEmit` / `npm run build` passes in both `backend` and `frontend`.
  - Prisma migrations apply cleanly on a fresh PostgreSQL instance.
  - Core v0.5 API workflow and double-booking concurrency tests run and pass.

## Phase 3: Security Hardening, Auth Upgrades & Admin Provisioning (Complete)
- **Objective**: Close foundational security gaps identified in `v0.5` before expanding clinical modules.
- **Tasks**:
  - Upgrade password hashing (`Argon2id` or explicitly parameterized `scrypt` with `N >= 16384`, `r = 8`, `p = 1` + hash format versioning).
  - Add DTO validation (`class-validator` / `zod` + global `ValidationPipe`), strict environment variable validation at startup, and safe global exception filtering (no stack traces or PII/PHI in responses/logs).
  - Implement authentication rate limiting / brute-force lockout, CSRF protection hardening, strict CORS configuration, and graceful session revocation (`logout` + `logout-all` + session cleanup).
  - Implement secure admin-only account provisioning for `DOCTOR` and `ADMIN` accounts (invite/onboarding token or temporary credential reset flow), account suspension/revocation (invalidating active sessions), and immutable `AuditLog` recording.
  - Add automated authorization, IDOR, CSRF, and rate-limiting tests.
- **Acceptance Criteria**:
  - Unauthenticated, cross-role, and cross-user (IDOR) requests are rejected and verified by tests.
  - Security audit logs record sensitive auth, verification, and suspension events without logging secrets or PHI.

## Phase 4: Core Domain Model, Profiles, Clinics & Constraint-Based Scheduling (Verified by build and API tests)
- **Objective**: Bridge the gap between the minimal `v0.5` schema (`User`, `Session`, `Availability`, `Appointment`) and a global Panchakarma clinical platform.
- **Tasks**:
  - Expand Prisma schema: `PatientProfile`, `DoctorProfile` (credentials, specializations, languages, bio, clinic affiliation, consultation fee/duration), `Clinic`, `ClinicRoom`, `ClinicResource`, `TherapyType` (linked to `PURVAKARMA`, `PRADHANAKARMA`, `PASCHATKARMA`), and enhanced `Availability` (edit/delete, recurring or block windows, timezone metadata).
  - Build real slot-calculation API (`GET /appointments/doctors/:id/slots`) subtracting existing active appointments/sessions and room/resource conflicts from doctor availability.
  - Support appointment rescheduling (atomic transaction with constraint checks) and rejection/cancellation reasons.
  - Remove hardcoded fictional doctor directory from `/` or clearly separate public verified-doctor search powered by real API data (with empty states when none exist).
  - Remove unused Supabase client/dependencies (`@supabase/supabase-js`, `lovable-tagger`, `frontend/src/integrations/supabase/`) once confirmed unused.
- **Acceptance Criteria**:
  - End-to-end verified doctor discovery, real slot calculation, booking, rescheduling, approval/rejection, and cancellation work with database concurrency guarantees.

## Phase 5: Panchakarma Treatment Plans, Therapy Sessions & Clinical Records (Verified locally)
- **Objective**: Implement the full SIH25023 clinical workflow across Patient and Doctor portals.
- **Tasks**:
  - Implement `TreatmentPlan` (doctor-authored, patient-assigned, covering `PURVAKARMA`, `PRADHANAKARMA`, `PASCHATKARMA`), `TherapySession` (scheduled intervals, therapy type, room/resource, completion status), `TreatmentMilestone`, `ClinicalObservation`, `Prescription`, `MedicationReminder`, `SymptomReport`, and `Notification`.
  - Implement constraint-based therapy scheduling engine respecting therapy durations, required intervals between phases/sessions, doctor/patient availability, and room/resource availability.
  - Enforce strict doctor-patient assignment authorization for all clinical records, prescriptions, observations, and symptom logs.
  - Enforce that admins cannot read private clinical records.
- **Acceptance Criteria**:
  - Full connected workflow (register -> book -> approve -> treatment plan -> therapy sessions -> completion -> clinical observation -> symptom log -> progress view -> follow-up) verified via API integration and E2E tests.

## Phase 6: Premium Multi-Portal UI/UX, Internationalization & Accessibility (Local quality assurance)

The 2026-11-28 iteration includes a complete botanical landing, split authentication, dedicated role navigation, live count charts and responsive mobile controls. Requirements reconciliation and remaining policy/provider-dependent work are recorded in docs/REQUIREMENTS_AUDIT.md. Practitioner rescheduling and the missing admin lifecycle UI were implemented without schema changes. Final browser evidence belongs in TESTING.md.
- **Objective**: Elevate the minimal `/portal` shell into a production-grade healthcare interface preserving AyurSutra's green/teal identity.
- **Tasks**:
  - Build dedicated, responsive Patient Portal, Doctor Portal, and minimal Admin Portal with clean navigation, loading/empty/error states, and real-data Recharts visualizations (no fabricated metrics).
  - Implement English (`en`) and Hindi (`hi`) i18n architecture, timezone-aware scheduling UI, and international phone number formatting (E.164).
  - Audit and achieve WCAG 2.2 AA targets (contrast, keyboard navigation, focus states, ARIA labels).
  - Replace the location-hardcoded SOS dialer with localized guidance to contact the visitor's own emergency service.
  - Update `frontend/index.html` branding metadata (remove Lovable placeholders).
- **Acceptance Criteria**:
  - Responsive E2E flows pass across desktop and mobile viewports in `en` and `hi`.
  - Accessibility checks pass without critical violations.

## Phase 7: DevOps, CI/CD, Observability & Production Readiness Verification

The local rehearsal verified separate database roles and HTTPS restore recovery. The workflow uses pinned GitHub Actions and a fresh PostgreSQL service. Hosted execution, provisioned email, operational scheduling and independent reviews remain release gates.

Local management, a complete DEVELOPER_HANDBOOK.md, checksum verification, dependency remediation and an isolated backup/restore drill are implemented. GitHub execution, production infrastructure and independent review remain release gates; no push or deployment has been performed.
- **Objective**: Prepare repeatable builds, security scanning, backups, and deployment readiness.
- **Tasks**:
  - Multi-stage Dockerfiles for `backend` and `frontend` + production-ready reverse-proxy/TLS guidance.
  - GitHub Actions CI pipeline (lint, typecheck, build, Prisma migrate/test, unit/integration/E2E tests, `npm audit`, secret scanning).
  - Documented PostgreSQL backup/restore runbook and health/readiness probes (including DB connectivity check).
  - Independent security review and final pre-release verification checklist.
- **Acceptance Criteria**:
  - CI pipeline passes cleanly on a clean environment; backup/restore tested; all items in `PROGRESS.md` and `SECURITY.md` verified.

### Current release gates

Local production packaging, restricted database permissions, deliberate database outage recovery and synthetic archive restoration have passed. Hosted CI awaits push authorization. Production account delivery requires an approved sender and platform credentials. Consent, retention, accessibility, security and clinical language reviews require the responsible owners. Monitoring alerts, encrypted off-device backup storage and scheduled recovery exercises depend on the production environment.

### Product workflow refinement

The living requirements audit records the running-browser review and the role-workspace redesign. Continue to verify participant, staff and administrator workflows with synthetic records. The encrypted backup handoff has been exercised locally. Production storage and key custody, hosted CI, approved email configuration and policy decisions remain release gates.

## Portal completion follow-up

- Completed the participant-scoped daily therapy calendar, patient profile greeting, and aggregate admin consultation and patient counts.
- Remaining product work includes practitioner amendments to saved plans, patient account lifecycle management, item-level appointment oversight for authorized operators, and a unified resource occupancy calendar.
- Release gates remain hosted CI, configured production email and monitoring destinations, off-device backup storage and restore rehearsal with the chosen destination, policy decisions, and independent reviews.

## Expanded patient access and daily care roadmap

1. Add signed-in email codes first. Continue with Google OIDC, SMS verification, international number validation, risk-controlled OTP login and privileged MFA. Keep invitations and staff approval authoritative. Require proof of control of the existing account before linking.
2. Add resumable onboarding and derive age and completion from stored data. Product and legal owners must settle guardian authorization, privacy wording and which treatment actions require verified contact details.
3. Add Easy Care Mode, including accessible non-speech input. Obtain approval for any processing of health information by a speech service.
4. Add clinician-authored daily plans and database-backed adherence. Deliver reminder preferences, quiet hours, retries and delivery tracking before enabling external notification channels.
5. Add region-aware emergency calling, secure patient uploads and consent-scoped caregiver access. Exercise role, ownership, mobile and failure cases before releasing each workflow.

The owner authorized publishing completed, reviewed milestones to AyurSutra2-0.App. Deployment remains a separate approval.

### December 5 continuation

Restore and verify Windows operation first, then continue authentication and progressive onboarding. Ayurvedic assessments and journals feed clinician-approved daily care, which in turn feeds persistent notifications and optional wellness activities. Clinical content and privacy decisions precede using patient data for AyurAI or sharing it with voice, caregiver, or emergency-contact services. Publish each verified milestone independently. Private staging is approved and requires tested access restrictions before sharing its URL.

### Phase 2 implementation checklist

- [x] Extend assigned-doctor treatment planning with editable preparation and recovery instructions. Test patient read access, unrelated-doctor denial and persisted edits after reload.
- [x] Add clinician-approved daily activities linked to the plan, patient-local dates and persisted adherence. Derive the patient timeline and doctor progress view from the same activity records.
- [ ] Add opt-in reminder delivery with quiet hours, snoozing, deduplication and restart-safe retries. Verify delivery histories using synthetic recipients.
- [ ] Expose minimum necessary patient-scoped read tools to AyurAI. Exercise source citations, unavailable inference and cross-patient isolation before enabling an inference provider.
- [ ] Connect AyurQuest timers and accessible activity controls to approved activities. Verify pause, resume, completion and weekly history without assigning clinical goals automatically.
- [ ] Exercise the resulting patient, doctor and admin journeys on desktop and mobile, including Hindi, keyboard and reduced motion settings.
