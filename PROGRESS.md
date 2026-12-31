# AyurSutra 2.0 — Project Progress

## Windows launcher verification, 2026-12-03

Both independent launches passed. Installed Chrome rendered both loopback addresses and all three synthetic role dashboards. Scoped shutdown and persistence of the existing synthetic care journey passed. The final status check reported healthy services. See TESTING.md for the checks performed.

## CI checkpoint, 2026-12-03

- Added a GitHub Actions workflow for pull requests and pushes to `main` and `Main)`. It installs dependencies from the locks, audits dependencies, scans source, builds both apps, and runs migrations, integration tests, and the browser journey against a disposable PostgreSQL database.
- The browser runner now accepts an explicit test database URL without a local `.env` and can use Playwright Chromium on Linux. The first hosted run is pending.

**Last Updated**: 2026-11-28 (local recovery and responsive experience verification)
**Current Phase**: Phase 6–7 — Local experience verification and production readiness

## Recovery on 2026-11-28

- Premium iteration: replaced the minimal landing page with a complete botanical editorial design, rebuilt the authentication layout, added role-specific sidebar/mobile navigation and live count charts. Frontend build, typecheck and zero-warning lint passed with Vite 6.4.6 and Router 7.18.7; lazy route/chart bundles avoid the initial oversized bundle warning.
- Dependency maintenance: both npm installs reported zero vulnerabilities after reviewed upgrades and scoped overrides. Prisma validate and backend compilation passed. A temporary esbuild cleanup warning involved an old in-use binary; package installation itself succeeded.
- Created unique synthetic three-role accounts and a three-phase demonstration plan without changing existing accounts. The private credential file is ignored and owner-restricted. Its first ACL wrapper used an unavailable PowerShell module; the corrected native .NET ACL call passed.
- Added DEVELOPER_HANDBOOK.md and managed loopback Prisma Studio scripts. Confirmed the Studio HTTP endpoint is ready. Verified the physical Docker VHDX and named-volume paths.
- Completed missing practitioner account suspend/reactivate UI and assigned-doctor consultation rescheduling, preserving ownership checks, notifications, transaction checks and audit events. Expanded PostgreSQL assertions passed all 22 tests. The final Chrome workflow also passed with both new operations, followed by live synthetic logins/logouts and desktop/mobile navigation for all roles and actual Studio model-browser rendering.
- Final frontend build, TypeScript and zero-warning lint passed. Final full npm audits in both apps exited 0 with no vulnerabilities. A bounded source secret-pattern scan passed for 119 source/document files. Nine migration checksums match and no migration is pending.
- The isolated restore drill passed: fifteen table counts and nine restored migrations matched, and the restored audit trigger rejected mutation. Backup artifacts and the separate restore database were retained privately; the development database was never reset.
- Final controlled Windows shutdown/startup passed after browser tests completed. The supervisor reached Ready on the compiled preview at 20:59 local time, with healthy preserved PostgreSQL and the current frontend/backend artifacts. No push or deployment occurred.
- Browser verification caught and resolved password/slot label ambiguity and admin mobile chart overflow. One test run overlapped a local bundle build and failed to load the replaced index; the browser runner now snapshots its assets. The final connected workflow passed in 62 seconds with empty diagnostics in `frontend/test-results/42721358-cb3f-41d9-8925-2e75a977bb17/`; live demo screenshots and empty diagnostics are in `frontend/test-results/demo/`.

- Evening recovery: Chrome initially returned connection refused, with no active frontend listener and a stopped Docker engine. Restarted the existing supervisor. After readiness, Chrome rendered landing, login and registration; the initial probe during startup saw a transient auth proxy 500, while the subsequent backend returned the expected unauthenticated 401 and database health 200. Added a sanitized React error boundary. No database or migration changes were needed.

- Confirmed stopped app listeners and a stopped Docker engine after the prior interactive Windows session. The on-demand Windows task was restarted and reached Ready with owned backend and frontend processes.
- Confirmed nine applied migrations in the development database, one existing patient, and no existing appointment or plan records. Record inspection logged counts only.
- The reference site was rendered with installed Chrome. The UI adopts its teal/green palette and rounded card direction while retaining existing authentication and role authorization.
- Added a cold-engine wait to the local supervisor and a developer management guide in `docs/DEVELOPER_GUIDE.md`.
- All 22 backend tests passed. The first new browser run overlapped a controlled stop/start test and lost its database connection. The sequential rerun after the completed restart passed.
- Verified controlled stop/start of the task-owned application processes and the project's existing PostgreSQL container. The Windows task reached Ready again. Backend builds, frontend production build, TypeScript, and zero-warning lint passed.
- Implemented the reference-inspired sign-in and dashboard shell, rounded clinical cards, gradient actions, responsive bottom navigation, native swipeable summary cards, reduced-motion-aware transitions, and milestone progress bars. Existing backend features and migrations were preserved.
- Sequential Chrome verification passed the full synthetic patient, doctor, and admin workflow, including actual logins, doctor verification, therapy scheduling, symptoms, prescriptions, reminders, logout, and expiration. Representative axe checks and keyboard navigation passed. Five screenshots and empty diagnostics are in `frontend/test-results/b9f55eec-3ec3-4930-9f66-3dd72189816e/`.
- Final independent status check passed: Windows task Running, owned backend/frontend processes, healthy PostgreSQL, landing and portal reachable through both localhost and 127.0.0.1, and working API proxy. Services remain running under the Windows supervisor.

> **Status Legend**:
> - **Implemented (Unverified)**: Source code exists on disk, but compilation, migrations, and runtime tests have **not** been executed.
> - **Verified**: Independently built, migrated, and tested at runtime in this workspace.
> - **Partially Implemented**: Core scaffold exists, but required capabilities are missing.
> - **Pending**: Not yet implemented.

---

## 1. Feature Status Matrix

### Documentation & Workspace Memory (Phase 1)
- [x] **Verified**: Project root located at `AyurSutra-2.0/` and full codebase inspected.
- [x] **Verified**: `AGENTS.md`, `PROJECT_CONTEXT.md`, `ROADMAP.md`, `PROGRESS.md`, `SECURITY.md`, `TESTING.md` created.
- [x] **Verified**: Workspace rules configured in `.agents/rules/ayursutra.md`.
- [x] **Verified**: Existing reference files (`database/original-mysql.sql`, `docs/PORTALS.md`, `docs/reference/*`) preserved untouched.
- [x] **Verified**: Recovered Antigravity's installed dependencies, backend lockfile, local Compose setup, and subsequent source changes. Added the lead developer's operating instructions to `AGENTS.md` while retaining the existing engineering requirements.

### Backend (`backend/`)
- [x] **Build verified**: NestJS and TypeScript compile with the generated Prisma client on Node.js `v20.19.5`. Runtime status is tracked in `TESTING.md`.
- [x] **Verified**: Initial Prisma migration applies to local PostgreSQL. The migrated test schema matches the Prisma models. Direct database tests verify both overlap exclusions and positive appointment/availability intervals.
- [x] **Verified**: API health, patient registration, login, session lookup, logout and unauthenticated session rejection.
- [x] **Verified**: Admin lists and verifies a doctor, a verified doctor publishes availability, and a patient can book, receive approval, cancel, and rebook. The API rejects booking outside availability, patient access to admin operations, and admin access to appointment listings.
- [x] **Verified**: Simultaneous overlaps for either a doctor or a patient result in one booking success and one `409` response per pair.
- [x] **Verified**: New password hashes use versioned scrypt with explicit parameters. Legacy users can sign in with their existing passwords, and successful sign-in upgrades the stored hash.
- [x] **Verified**: Startup validates the database URL, mode, origin, and port. Global DTO validation rejects unknown fields and invalid types. Invalid JSON and unexpected server errors return sanitized responses.
- [x] **Verified**: Authentication requests are rate limited by socket address and normalized login account. The test suite verifies denial and that unrelated accounts remain usable.
- [x] **API and build verified**: Exact-origin CORS and signed, session-bound CSRF tokens are required for mutations. Missing, invalid, mismatched, and wrong-origin requests are rejected. The frontend token integration builds and type checks.
- [x] **API and build verified**: All-device sign-out revokes the authenticated user's sessions and leaves other users' sessions intact. Expired-session cleanup has a dedicated index and a 30-minute scheduler. The portal exposes both sign-out options.
- [x] **Verified**: Admin-only, one-time invitations for doctors and admins. Invitations expire, can be reissued, and are revoked when the issuer is suspended. New doctors remain unverified. Suspension revokes sessions, and reactivation does not restore them.
- [x] **Verified**: Append-only audit events for sensitive operations. The admin-only audit API exposes event types, identifiers, and timestamps. PostgreSQL rejects audit mutation.
- [x] **Verified**: Unrelated patients and doctors cannot list or change the status of another appointment. Unverified doctors cannot manage appointments or availability.
- [x] First-admin bootstrap verified on 2026-12-03. The documented CLI created the sole admin after nine migrations on an empty PostgreSQL database. That admin signed in, invited a synthetic doctor and approved the account. See TESTING.md.
- [x] **API verified**: Patient and doctor profile reads and writes are self-scoped. Admin-only clinic, room, resource, therapy, and affiliation configuration uses audited transactions. The profile/catalog migration is applied to both local databases.
- [x] **API verified**: Real slots, rescheduling, and availability editing use the existing scheduling service. PostgreSQL rejects conflicts for doctors, patients, rooms, and resources. The scheduling migration is applied to both local databases.
- [x] **API and build verified**: The v0.9 treatment journey uses appointment-scoped plans, three-phase milestones, progress tracking, and patient symptom reports.
- [x] **API and build verified**: Therapy sessions use the existing doctor, patient, room, and resource reservations. Clinicians choose the minimum gap and the scheduler enforces phase order. Room and resource choices derive from the practitioner's published availability.
- [x] **API and build verified**: Shared clinical observations and digital prescription records are authored by the assigned practitioner and exposed only to the appointment participants.
- [x] **API and build verified**: In-app notifications for appointment changes, therapy sessions, and new prescriptions. Only the assigned patient can set a reminder, and only its owner can cancel it or mark it read.
- [x] **API and build verified**: Patient and practitioner dashboards show scoped clinical counts. The admin dashboard shows operational counts only. A practitioner awaiting verification sees no practice aggregates.

### Frontend (`frontend/`)
- [x] **Build verified**: The home page links to the portal's verified practitioner directory. The scheduling UI includes real slots, availability editing, rescheduling, and closure reasons.
- [x] **Chrome verified**: Responsive portal navigation and styled landing page. Synthetic users completed patient, doctor, and admin workflows with English labels, and the Hindi mobile landing and sign-in were exercised.
- [x] **Build verified**: Vite build, frontend TypeScript check, and ESLint with zero warnings. Shared variant definitions are in component-independent modules.
- [x] **HTTP smoke verified**: `/portal` responds through Vite. Its `/api` proxy reaches the NestJS health endpoint and local PostgreSQL. The proxied auth endpoint returns `401` without a session.
- [x] **Build and proxy verified**: The portal includes invitation issuance and acceptance, session-bound CSRF requests, and all-device sign-out. Vite serves the updated portal, proxies the token request, and preserves the `403` response when a mutation omits the token.
- [x] **Source verified**: The recovered frontend no longer contains the Supabase integration, its package, or the Lovable tagger dependency.
- [x] **Implemented**: English/Hindi localization across primary workflows, appointment forms, profiles, catalog, notifications, audit, and the treatment journey. The emergency disclosure directs visitors to their own local emergency services.
- [ ] **Pending**: Native Hindi terminology review and full manual accessibility and browser-matrix verification.

### Testing (`tests/`)
- [x] **Verified on 2026-11-26**: All 22 integration and security tests passed. The booking race cases passed in three additional targeted runs. The local portal and PostgreSQL health were reachable via Vite, and unauthenticated care, notification, and dashboard requests returned `401`.
- [x] **Verified**: Playwright ran the complete synthetic care journey using installed Chrome against `ayursutra_test`. Representative desktop and mobile axe scans and a keyboard focus check passed.
- [ ] **Pending**: Independent security review and release approval.

---

## 2. Historical Claims Requiring Independent Verification

- Previous reports claimed 70 TypeScript files passed static syntax checks without syntax errors, and described v0.1–v0.5 features as implemented.
- The historical count was not independently reproduced. Current build and runtime evidence is recorded separately in `TESTING.md`.

---

## 3. Known Code Observations

1. `frontend/tsconfig.app.json` has `strict: false` and `noImplicitAny: false`.
2. The logout handler accepts a missing cookie. All-device revocation requires an active session.
3. The legacy `GET availability/:id` endpoint still returns raw windows. The portal uses the separate calculated slots endpoint for booking.
4. Emergency guidance is location-neutral. The app does not dispatch alerts.

---

## 4. Current Blockers

1. The Windows sandbox blocks Node's filesystem resolution. Authorized validation outside the sandbox allowed build and package tooling to run.
2. Docker's engine was initially unavailable. Restarting Docker Desktop recovered a healthy PostgreSQL 16 container.
3. This workspace has no Git history to inspect. The recovered source and build artifacts are the available handoff evidence.

---

## 5. Remaining Release Gates

1. Review the outstanding dependency findings, test backups and restoration, and prepare production isolation and monitoring.
2. Complete independent privacy, security, accessibility, and translation reviews. Obtain explicit approval before release.

## Password recovery, 2026-12-03

Implemented and verified English/Hindi password recovery with local email pickup, single-use links and session revocation. Backend and frontend builds, frontend type check, lint, 23 database integration checks and the Chrome journey passed.

## Email verification, 2026-12-03

Implemented English/Hindi email confirmation and resend using the local pickup inbox. Existing accounts retain access. Doctor credential approval remains independent. Both forward migrations applied to the development and isolated test databases. Prisma validation, builds, frontend type check, lint, 24 integration checks and the full Chrome suite passed. Production email delivery and future access policy remain open.

## Packaged production rehearsal, 2026-12-04

Built the NestJS API and Caddy frontend, and used a separate migration tools image and PostgreSQL volume. The final clean rehearsal applied 11 migrations, provisioned the first administrator, verified three role dashboards over HTTPS and restored a synthetic PostgreSQL backup. The packaged API signed in and read the saved patient profile from the restore. The Docker network exposed only the loopback frontend port. See TESTING.md and the handbook for the exact commands and remaining release checks.

## Frontend dependency remediation, 2026-12-04

Scoped ESLint's cross-spawn to 7.1.2 and advanced the existing glob override to 14.0.7. The lockfile changed only those package entries. A clean install reported zero vulnerabilities, and strict lint, type checking, and the production build passed.

## Release engineering and workflow audit, 2026-12-04

Pinned the GitHub Actions dependencies and corrected Vite production mode in the workflow. The CI steps were exercised locally with an ephemeral PostgreSQL database. Hosted execution remains pending. Added optional production account email, retained the local inbox, and added guarded process/readiness probes, structured production response logs, and a private backup job.

Audited the active frontend routes, backend controllers and persistence workflows. Improved bilingual recovery and fallback screens, keyboard focus and appointment/treatment feedback. Fixed the pending practitioner shortcut and removed sign-in email addresses from the booking directory. See docs/REQUIREMENTS_AUDIT.md for coverage and remaining consent, provider and manual review work.

## Checkout and release verification, 2026-12-04

The three reported files were already included in local commit 2047165. Extended the database regression to cover both reset and verification links and confirm an unrelated account retains its own link. Verified packaged readiness through a deliberate outage of the isolated rehearsal database, and restored an archive produced by the backup helper into a new synthetic database.

Fixed keyboard access for horizontal mobile dashboard metrics and landing-page phase cards. The expanded Edge checks passed for the patient, doctor and admin workspaces.

## Product workflow and design iteration, 2026-12-04

Reviewed the running public and signed-in workflows, then shipped the photographic landing/sign-in refresh, distinct role workspaces, contextual shortcuts, labeled live dashboard metrics, appointment filters and accessible loading/empty states. Added participant-scoped consultation display names and verified the encrypted backup handoff. Broader scope and release decisions are recorded in docs/REQUIREMENTS_AUDIT.md and FINAL_REVIEW.md.

## Patient signup and account verification, 2026-12-04

Reproduced the form error on a duplicate synthetic address and verified that a fresh address already created one account. Replaced address-dependent responses with neutral 202 acknowledgments, preserved uniqueness and elevated invitation rules, and added atomic patient-profile creation. The bilingual signup form now has full name, validated email, password feedback and confirmation, visibility controls, inline errors, loading feedback and an account-data notice acknowledgment.

Password recovery now confirms and can reveal the new password before submitting. Chrome verified that a mismatch leaves the link usable and matching passwords complete the reset.

## Windows connectivity and automatic recovery, 2026-12-04

Chrome reproduced connection refusal because both application listeners were down. The previous supervisor timed out waiting for the Compose command, although the project PostgreSQL container was healthy. Startup now reuses the healthy container and checks it again after a Compose timeout. Command output waits are bounded, the Vite portal reports temporary API unavailability, and the supervisor restarts exited owned services independently.

## Participant therapy calendars and operational metrics, 2026-12-04

The patient welcome uses the saved profile display name, with a generic welcome when no profile exists. Patient and verified practitioner journeys have a daily therapy calendar using their existing scoped sessions. The admin overview now shows active patients, requested consultations, and upcoming confirmed consultations. These additions reuse the existing profile, care and summary endpoints and require no migration.

## Signed-in email verification codes, 2026-12-04

The portal account panel supports bilingual email code verification through the existing account mail adapter. It preserves verification links, password recovery and invitation-only elevated onboarding. The forward migration adds a persistent attempt counter to AccountLink. Google linking, SMS, OTP sign-in and MFA are still open.

## Windows showcase and accessible registration, 2026-12-05

Added SHOWCASE_MODE.bat around the existing supervisor. Windows startup now logs distinct readiness checks and retries once after a frontend build timeout. Restarted the existing stack and verified that a second showcase launch reused both application processes. The reviewed motion rules from PR #1 are incorporated with an additional signup-hover contrast fix.

## Doctor-managed phase instructions
Assigned clinicians can save instructions independently for each treatment phase. Patients see the saved text in their journey and matching calendar sessions. Migration 20261205000100_phase_instructions adds three nullable text columns to TreatmentPlan.

## Daily activities and adherence
Clinicians can assign dated activities. Patients can record completion and clinicians see the same saved progress. The additive DailyActivity migration was applied to development and isolated test databases.

## December 6 · Smart care reminders

The machine booted at 11:04 local time after the previous supervisor run. The on-demand task was idle, its recorded child PIDs were gone, and PostgreSQL was healthy. START_AYURSUTRA restored both listeners. Installed Chrome rendered the landing heading on localhost and the portal on 127.0.0.1. Browser QA uses its own API and preview ports.

Patients can opt in by category, set quiet hours and language, schedule personal wellness messages, postpone or cancel pending reminders, and view their in-app history. Assigned doctors can schedule and revise reminders against plan records, edit patient-facing reminder notes, and set care restrictions. The daily care view shows local-date activities, progress, upcoming therapies and medication reminders. Admin queue health exposes aggregate counts.

## AyurAI patient MVP

Added a bilingual patient chat for prescription history, active courses, medication reminder times, therapy stages, approved instructions, appointments and activities. Answers identify their source records. The optional local classifier can select only existing topics. Migration 20261207000100_prescription_course adds two nullable timestamps and a paired-interval constraint. No historical course dates were inferred. The existing local startup workflow passed at the beginning of this change.


## Premium portal design

Unified the visual design and simplified access to staff notifications, account and clinic settings. Kept the existing care data, workflows and patient wellness features. Added a bilingual connection retry control. The candidate passed frontend checks and 18 staged Chrome checks with synthetic data at three viewport widths.

## AyurGyan-01

Completed the patient learning library and the separate draft and clinical review workflow on `feature/ayurgyan`. The first reviewed content depends on an authorized clinician and real cited sources. See `CODEX_CHECKPOINT.md` for verification and `DEVELOPER_HANDBOOK.md` for reviewer configuration. Quizzes, audio and AI integration are subsequent milestones.

## Interview staging freeze

AyurGyan is deployed with eight unpublished drafts. The existing SOS dialog now persists patient-owned contacts and offers explicit location sharing or copying via the device. Synthetic PostgreSQL and focused Chrome checks passed. Clinical publication still requires a designated reviewer.

## Transactional account mail

Verification links and codes and password reset reuse the existing local inbox and Resend adapter. Admins can now opt to email a doctor invitation through the configured transport. Private code sharing remains available, and doctor clinical access still requires approval. The Render and DNS setup is documented. Live credentials and production configuration were left untouched.

## Requirements audit after the doctor invitation release

The local candidate adds mandatory date of birth on profile save, age in assigned doctor views, audited plan-title edits, linked follow-up reminders and explicit emergency routing in AyurAI. Cancelled medication reminders no longer reappear in the inbox. Today’s Care uses a smaller response and Home preserves cards whose requests succeeded. The [requirements audit](REQUIREMENTS_AUDIT.md) records each workflow, its coverage and decisions still open.

## Booking eligibility and registration verification

New online bookings require a saved birth date and essential profile details. Incomplete patients retain the portal. A minor booking hold stays in place while guardian proofing and consent are designed and reviewed. Assigned verified clinicians can schedule condition reminders with saved instructions and patient opt-in. Existing medical history remains scoped and collection is frozen pending the governance decisions. [Patient data governance](PATIENT_DATA_GOVERNANCE.md)

The deployed registration route returned 202 without invoking verification mail. The local candidate now requests verification only after a newly created patient commits, while keeping the response generic. Duplicate signup and send failures preserve the same public response. Sanitized mail warnings can identify the request source and provider HTTP status without recording addresses or codes. No corresponding logs were returned by the filtered 24-hour Render query. This does not establish provider delivery for any separate resend attempt.
