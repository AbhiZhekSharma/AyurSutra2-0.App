# AyurSutra 2.0 — Testing & Verification Log

This file records **actual** test commands, observed outputs, failures, and environment limitations.
**Rule**: Never fabricate, extrapolate, or mark tests as passing without running them after the latest code change.

Latest local readiness check (2026-11-28): `CHECK_STATUS.bat` exited 0. The on-demand Windows task was Running with both application processes still owned. PostgreSQL was healthy on loopback port 5432; backend health, landing, portal through localhost and 127.0.0.1, and the frontend API proxy passed.

## Premium iteration, 2026-11-28 evening

- Final controlled `STOP_AYURSUTRA.bat` followed by `START_AYURSUTRA.bat -NoBrowser` exited 0. The persistent supervisor reached Ready at 20:59 local time after compiling current source; PostgreSQL records/volume were preserved. Database-dependent tests had already finished before this cycle.
- Post-restart `CHECK_STATUS.bat` confirmed owned processes, healthy PostgreSQL, landing/portal through localhost and 127.0.0.1 and a working API proxy. Chrome rechecked landing, login and registration with an empty diagnostics array. The local portal was opened in installed Chrome.

- Backend compilation and Prisma schema validation passed after dependency changes. `node test/run-local.cjs` passed all 22 PostgreSQL integration/security/concurrency checks, including expanded assigned-doctor rescheduling ownership and notification assertions.
- Frontend production build, TypeScript and zero-warning ESLint passed after final responsive/accessibility changes. Lazy portal/chart bundles are below the 500 kB warning threshold.
- Both final `npm audit --json` commands exited 0 with zero vulnerabilities. `node scripts/check-secrets.cjs` passed for 119 bounded source/document files; this limited pattern scan is not an independent security audit.
- `npm run test:e2e` passed the expanded installed-Chrome connected workflow in 62 seconds, including administrator suspension/reactivation, doctor rescheduling, patient registration/booking/rescheduling/cancellation, treatment planning/therapy/milestones, symptoms/prescriptions/reminders, isolation, logout/expiration, Hindi, keyboard and representative axe checks. Empty diagnostics and screenshots: `frontend/test-results/42721358-cb3f-41d9-8925-2e75a977bb17/`.
- `node test/demo.e2e.mjs` then passed actual local synthetic PATIENT, DOCTOR and ADMIN logins, password visibility, all role navigation targets, 390px mobile overflow checks and logout. It verified the managed Studio model browser at 127.0.0.1:5555. Six dashboard screenshots and empty diagnostics: `frontend/test-results/demo/`.
- Live `inspect-local.mjs` rendered landing, login and registration. Unauthenticated me=401 is expected. Public reference and final screenshots were visually inspected.
- `check-local.cjs` verified all nine applied migration checksums and no pending migrations. Existing development records were retained; only unique synthetic demonstration records were added.
- `backup-local.cjs` dumped the development database and restored it into a new isolated database, checked fifteen table counts and nine migrations, and verified restored audit immutability. Private backup/verification artifacts remain under `.ayursutra-local/backups`.
- Retained failures: early cold-start connection refusal and transient proxy failure; stalled broad Docker probes; initial password/slot exact-label ambiguity; initial admin chart overflow; a browser run served while the startup build replaced dist. These were diagnosed and corrected before the final passes. Earlier three-second health probes occasionally timed out under build/browser load; ten-second bounded probes now distinguish this from actual service failure.

Remaining review boundaries: no exhaustive claim for every possible button/state, no independent accessibility/privacy/clinical translation certification, and no GitHub or production execution.

---

## 1. Environment Snapshot (Observed 2026-11-25)

| Component | Observed Status | Notes |
| :--- | :--- | :--- |
| OS | Windows | Workspace: `C:\Users\ani12\Downloads\AyurSutra-2.0-v0.5\AyurSutra-2.0` |
| Node.js | `v20.19.5` | `README.md` recommends Node.js 22; `backend/package.json` uses `@types/node: ^22.0.0`. |
| npm | `10.8.2` | Available. |
| PostgreSQL (`psql`) | Not installed locally | Command `psql` not found. |
| Docker | `29.1.5` | Engine initially unavailable. Verified the server version after starting Docker Desktop. |
| Git | `2.55.0.windows.3` | Installed; `.git` not initialized in `AyurSutra-2.0/`. |
| `backend/node_modules` | Present | Recovered with `backend/package-lock.json`. |
| `frontend/node_modules` | Present | Recovered with `package-lock.json` and `bun.lockb`. |
| `backend/prisma/migrations` | Present | Checked-in initial migration. |

---

## 2. Verification Matrix

| Check Area | Planned Command | Status | Last Run | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Dependency install | `npm ci` in each app | Recovered | Not rerun | Existing lockfiles and installed packages used for successful builds. |
| Prisma client and schema | `npm run db:generate`, `prisma validate` in `backend/` | Pass | 2026-11-25 | Prisma `6.19.3`. |
| Backend TypeScript build | `npm run build` in `backend/` | Pass | 2026-11-25 | TypeScript build passes with Node `v20.19.5`. |
| Frontend TypeScript and Vite build | `tsc --noEmit -p tsconfig.app.json`, `npm run build` in `frontend/` | Pass | 2026-11-26 | Production bundle and frontend TypeScript passed. |
| Frontend ESLint | `npm run lint -- --max-warnings 0` in `frontend/` | Pass | 2026-11-26 | Zero errors and warnings. |
| PostgreSQL migrations | `npm run db:deploy` in `backend/` | Pass | 2026-11-25 | Initial migration applied to `ayursutra`. On `ayursutra_test`, deploy reports no pending migrations and Prisma schema diff reports no differences. |
| Integration and concurrency | `npm run build` and `node --test --test-reporter=dot --test-timeout=135000 test/baseline.test.cjs` in `backend/` | Pass | 2026-11-26 | All 22 checks passed, including booking conflicts, role-scoped dashboards, clinical records, reminders, audit, and authentication. |
| Frontend and API smoke | `curl` through `http://localhost:8080` | Pass | 2026-11-25 | Portal HTML, PostgreSQL health, CSRF issuance, and `403` for tokenless mutation verified with both apps running. |
| E2E browser tests | `npm run test:e2e` in `frontend/` | Pass | 2026-11-26 | Installed Chrome, synthetic role workflows, keyboard check, and representative axe scans on desktop and mobile. |

---

## 3. Observed Limitations & Test Rules

1. **No synthetic data in production**: All test fixtures must use clearly synthetic, isolated records (`@example.test` emails, fictional names) and run against an isolated test database.
2. **Concurrency testing requirement**: Appointment booking and therapy scheduling must be tested using concurrent `Promise.all` requests hitting PostgreSQL simultaneously to prove database-level exclusion/transaction protections work under race conditions.
3. **Test run logging**: Every future phase must append dated test run entries below with exact commands, pass/fail counts, and any skipped cases.

## 4. Run Log

- **2026-11-28**: Found the app listeners and Docker engine stopped after the prior Windows session. Restarted the existing on-demand task. Development inspection confirmed nine migrations, one existing patient, and zero appointments/plans. The PostgreSQL volume remained `ayursutra-20_ayursutra_pgdata`.
- **2026-11-28**: `node test/run-local.cjs` passed all 22 PostgreSQL regression tests. The runner reads the database configuration internally and does not emit credentials. Auto-review rejected an earlier shell setup because its output could contain the database URL; that command did not execute.
- **2026-11-28**: The controlled stop/start cycle returned Ready, with the frontend and backend owned by the Windows supervisor. The initial concurrent browser run was interrupted by this cycle; it is retained as a failed run. The redesigned frontend passed production build, TypeScript, and zero-warning lint.
- **2026-11-28**: After the restart completed, `npm run test:e2e` passed in 52 seconds using installed Chrome. Patient registration/login, doctor/admin login and dashboards, verification, appointment booking/rescheduling/cancellation, treatment plans, therapy sessions, clinical records, notifications, logout, and expiration passed against synthetic test records. Representative accessibility checks passed. The diagnostics JSON is an empty array. Screenshots were visually inspected.

- **2026-11-25**: Sandboxed Node tooling failed with `EPERM` resolving the Windows user directory. Authorized runs confirmed Prisma generation/validation, backend build, frontend build, and frontend type checking. ESLint exited successfully with seven warnings after the appointments hook fix.
- **2026-11-25**: `docker compose up -d --no-recreate --wait postgres` reported a healthy loopback PostgreSQL container. `npm run db:deploy` applied `20261125000000_init` to the local development database. On `ayursutra_test`, `prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code` reported no differences and `npm test` passed all four tests.
- **2026-11-25**: After the password hashing changes, `npm test` rebuilt the backend and passed all five tests. The new test confirmed that a wrong password preserves the legacy hash, a successful login upgrades it, and the same credential continues to work.
- **2026-11-25**: After adding global request validation and a safe exception filter, `npm test` passed eight tests. The backend package install reported four high-severity advisories. The first audit summary parser failed after the tests passed, so advisory details are pending.
- **2026-11-25**: `npm test` passed ten tests after rate limiting. `npm audit --omit=dev --json` reported four high-severity backend entries and twelve high plus two moderate frontend entries. Compatible remediation was started. Neither report included a critical advisory.
- **2026-11-25**: `npm run db:generate` initially failed because the running API held the Windows Prisma engine binary open. After stopping the local app processes, Prisma client generation succeeded and `npm test` passed all eleven tests with CSRF and CORS enabled.
- **2026-11-25**: Removed unused frontend Zod and applied compatible npm audit fixes. The full frontend audit then reported one high and fourteen moderate entries. The full backend audit continued to report four high entries in the Prisma CLI dependency chain. No forced major upgrades were applied. The subsequent frontend build, TypeScript check, and lint completed successfully with seven lint warnings.
- **2026-11-25**: Both local databases report no pending migrations through `20261125000100_session_expiry_index`. Prisma schema diff reports no differences. The backend rebuilt and `npm test` passed twelve tests.
- **2026-11-25**: Applied `20261125000200_account_invitation_audit` to `ayursutra_test` and `ayursutra`. Prisma schema diff found no differences. `npm test` passed fifteen tests. The invitation UI passed Vite build, TypeScript, and ESLint (zero errors, seven existing warnings). Both development servers passed the portal, health, and CSRF proxy smoke tests.
- **2026-11-25**: `docker compose ps postgres` confirmed healthy PostgreSQL `16.16` on loopback. Database queries verified the first three migration records in both local databases. `npm run db:deploy` applied `20261125000300_profiles_and_clinics` to both databases. Prisma schema diff found no differences and `npm test` passed all seventeen tests, including profile data isolation and audited catalog configuration.
- **2026-11-25**: Verified a 141-file source checkpoint by hashing every archived entry against the master. Compared 156 combined source paths with v0.9. Environment files containing working configuration were excluded from the checkpoint and left untouched.
- **2026-11-25**: `npm test` passed 19 tests after applying `20261125000400_scheduling_resources` to the test database and comparing the Prisma schema with no differences. The migration was then applied to development.
- **2026-11-26**: The Phase 4 frontend production build, TypeScript check, and lint passed with seven existing warnings. A targeted concurrency rerun could not connect to local PostgreSQL at `127.0.0.1:5432`; the test setup failed before either race ran.
- **2026-11-26**: After Docker recovered, applied `20261126000100_treatment_journey` to the test database. The first bounded run timed out at 20 seconds. A 60-second rerun passed all 20 tests, and both booking-race cases passed on each of three targeted runs. Prisma applied the treatment-journey and therapy-session migrations to development. Treatment-journey frontend build, TypeScript, and lint passed with the same seven warnings.
- **2026-11-26**: Applied `20261126000200_therapy_sessions` to the test database. A 90-second full run timed out. The targeted care and race run then passed four cases, and the 135-second full rerun exited successfully with all 21 tests. The therapy frontend passed build, TypeScript, and lint with seven warnings. A Vite smoke check confirmed portal HTML, database health, and HTTP `401` for unauthenticated care access after the app processes finished starting.
- **2026-11-26**: Applied `20261126000300_clinical_records` to test and development. The backend rebuilt and all 21 tests passed, including assigned-doctor writes and participant-scoped record reads. The clinical portal passed Vite build, TypeScript, and lint with seven existing warnings.
- **2026-11-26**: Applied `20261126000400_notifications` to test and development. All 21 tests passed, including reminder ownership, idempotence, and cancellation. Frontend build, type checking, and lint passed with seven existing warnings.
- **2026-11-26**: The first dashboard build exposed a Prisma aggregation typing error. After fixing compilation, a full run surfaced a booking race returning `500` and synthetic fixtures exceeding the shared login rate limit. The scheduling service now recognizes PostgreSQL deadlock and serialization conflict codes, and non-auth fixtures seed isolated session rows. Dedicated authentication tests still use the normal login endpoint. The browser webview timed out attaching and no Chrome browser session was available.
- **2026-11-26**: After those fixes, the rebuilt full suite passed all 22 tests. Both booking race checks passed on three additional targeted runs. The final frontend build, TypeScript check, and lint passed with zero errors and seven existing warnings. The updated portal shell and PostgreSQL health passed through Vite, and the care, notifications, and dashboard routes returned `401` without a session.
- **2026-11-26**: Re-ran Prisma schema validation and migration status on `ayursutra_test`. Nine migrations were applied. The backend build and all 22 PostgreSQL tests passed. The refreshed npm audit reported 15 frontend advisories (one high, fourteen moderate) and four high backend advisories, with no critical findings.
- **2026-11-26**: The first locally installed Chrome test timed out while Vite's development server compiled the initial page. Switched Playwright to the verified production bundle and corrected the treatment-plan select locator. The synthetic Chrome workflow passed on the production bundle. Five screenshots and a sanitized diagnostics JSON file were written under ignored `frontend/test-results/`. The checked-in workflow also runs representative axe scans and verifies keyboard focus order on the Hindi sign-in form.
- **2026-11-26**: Final frontend build, type check, and zero-warning ESLint passed. The Chrome workflow, including admin audit display and representative accessibility checks, passed in 23 seconds. The five screenshots and an empty diagnostics array are in `frontend/test-results/af4508df-fc62-4440-82d4-8f1bfb670bfc/`. The running local portal returned HTTP `200`, and its proxied API reported PostgreSQL up.

## First-time setup verification, 2026-12-03

A temporary PostgreSQL 16 container started with an empty public schema on a dedicated loopback port. All nine migrations completed and the user count was zero. From the backend directory, the documented `npm run provision` command created the first administrator using temporary environment credentials. A second invocation with a fresh email exited with status 1 and the administrator count stayed at one.

Through the running NestJS HTTP API, the administrator signed in and invited a synthetic doctor. The recipient redeemed the invitation, signed in and saw the pending-verification dashboard. The administrator approved the doctor. The same doctor session then returned clinical appointment aggregates, and the admin dashboard counted one verified doctor and zero pending doctors. Database queries confirmed one bootstrap audit event and one doctor-verification event with the expected actor and subject. The disposable container was removed after verification.

## Windows launcher lifecycle, 2026-12-03

- Launched START_AYURSUTRA.bat twice as a separate Windows process in the signed-in session. Each launcher exited with code 0. The scheduled task continued serving the app. Direct listener checks on 3000 and 8080 matched the recorded owners, Docker reported a healthy container and PostgreSQL accepted connections.
- Installed Chrome rendered the landing heading and sign-in form on localhost and 127.0.0.1 after each launch. On localhost the existing synthetic patient, doctor and admin signed in, saw their distinct welcome headings and signed out. The first probe timed out waiting for browser-wide network idle after the sign-in heading appeared. The completed checks waited for rendered content and inspected request failures, HTTP errors, console errors and page errors. Only the expected signed-out session probes returned 401.
- Inspected checkout-specific scheduled task selection, child PID/start time/executable checks and the Compose-scoped database stop. After STOP_AYURSUTRA.bat the two owned PIDs and app listeners were gone and the container reported exited. An independent Node process, Explorer and Docker Desktop survived. CHECK_STATUS.bat returned 1 while stopped and 0 when healthy.
- After restart, the synthetic patient signed in again. A fingerprint of the existing care plan ID and all three milestone IDs matched the one read before shutdown through the patient API. Final status confirmed both owned listeners, the API proxy and healthy PostgreSQL. The application was left running. This exercise covered the signed-in desktop session and did not include a Windows reboot.

## Password recovery, 2026-12-03

All 23 PostgreSQL integration checks passed. Synthetic requests covered replacement, expiry, replay, two simultaneous confirmations, rate limits, old and new passwords, and two revoked sessions. Installed Chrome requested a message, opened its link twice before submission, changed the password and signed in. Corrected same-page fragment handling, a colliding browser fixture address and the accessibility scan timing during entrance animations. The full browser journey then passed. Backup verification also passed against a separate restored database after the migration.

## Email verification, 2026-12-03

All 24 PostgreSQL integration checks passed against ayursutra_test. Coverage includes changed email, wrong purpose, replacement, expiry, replay, throttling, concurrent submissions with exactly one winner, persistent confirmation on subsequent login and continued restrictions on an unapproved doctor. Installed Chrome exercised request, resend, stale-link recovery, opening without consumption, explicit Hindi confirmation and status after reopening the portal. Chrome also checked that password reset ended an existing browser session and rejected the old password before accepting the new one. The complete portal browser journey passed.

## Packaged production rehearsal, 2026-12-04

- Built API, migration tools and frontend images with Docker Compose and lockfile installs. Backend TypeScript, frontend type checking and ESLint passed. The PostgreSQL integration rerun passed 24 of 24. An earlier run under concurrent image builds returned a registration 500 and did not pass.
- Started on a fresh isolated volume. The owner role applied all 11 migrations and provisioned the first administrator. Confirmed the migration history table belongs to ayursutra_owner. Rechecked the complete Start and Restore commands in a separate Compose project after fixing SQL input forwarding and browser mode arguments.
- Installed Chrome loaded /portal directly through Caddy over HTTPS, signed in as all three roles, and checked PostgreSQL-backed HTTP health and cookie flags. Missing and incorrect CSRF tokens were rejected, as was an untrusted Origin with a valid token. The runtime role registered a patient, supported admin invitations and doctor approval, and saved the patient profile.
- Restored the synthetic dump into a separate database. Matched 11 migration names and checksums, plus representative user, profile and audit record counts and digests. The API role was denied schema changes and audit updates. The database owner hit the audit mutation trigger in both databases. Chrome signed in again through the packaged API and read the saved profile from the restored database.

## Release engineering and workflow regression, 2026-12-04

Both full npm audits reported zero vulnerabilities. Parsed the GitHub Actions YAML and checked its action pins against the upstream release tags. The local workflow rehearsal applied all 11 migrations to an empty disposable database and passed 25 integration checks. Provider requests were checked with synthetic addresses and a stubbed HTTPS transport, and the existing local inbox drove browser recovery. A private custom-format backup created by ops/backup-postgres.sh passed its archive listing check.

The browser checks cover three synthetic roles, pending practitioner navigation and focus, local recovery/email verification, booking and clinical flows, mobile Hindi, unknown routes and representative axe scans. The initial updated browser run exposed an ambiguous email selector. The selector now uses the exact field label. GitHub-hosted execution, real email delivery, independent review and exhaustive manual device testing remain pending.

The final installed Chrome workflow passed, including the added Hindi recovery accessibility scan and practitioner focus assertion. Strict lint, frontend TypeScript, Vite production build and the backend rebuild passed. The integration rerun also verified sanitized 503 behavior for unavailable account email.

The packaged HTTPS smoke test confirmed the liveness, Prisma readiness and sanitized mail-disabled 503 responses. Structured log output contained the expected method, status and duration fields. The synthetic patient signed in and read the restored profile. A separate 25-test PostgreSQL regression passed after the suspension test was extended to prove an issued reset link stays invalid after reactivation.

## Checkout regression and operations checks, 2026-12-04

- Both npm audits reported zero vulnerabilities. The credential-pattern check, Prisma validation, 11-migration status, backend TypeScript build, frontend TypeScript check, zero-warning ESLint and frontend production build passed.
- All 25 PostgreSQL integration tests passed. The suspension regression checks both account-link purposes after reactivation, no outstanding links for the suspended account, and successful verification on an unrelated account.
- Installed Microsoft Edge passed the full synthetic role and account-flow browser suite. The browser runner now reports the actual executable selected by E2E_BROWSER_PATH.
- Stopped only the PostgreSQL container in the isolated HTTPS rehearsal. GET /api/v1/health/live stayed at 200, readiness returned its sanitized 503 response, and readiness returned to 200 after the same database container restarted. The API process stayed running.
- Ran ops/backup-postgres.sh against the synthetic rehearsal database. Verified private archive mode 0600 and restored into a separate database. All 11 migration checksums and the synthetic profile check matched, and the audit mutation trigger was enabled.

The expanded 390-pixel Edge scan initially flagged scrollable-region-focusable on each signed-in dashboard. After the fix, the full Edge suite passed. It verified keyboard focus for the horizontal metric lists and account navigation on all three dashboards, focus for the Hindi landing phase list, representative axe scans and no page-level horizontal overflow. Frontend type checking, zero-warning lint and the production build passed again.

The optional encryption path in ops/backup-postgres.sh was exercised using OpenSSL on a disposable container and the separate rehearsal database. The publish directory contained one CMS archive. A synthetic recovery key decrypted it and pg_restore loaded it into a separately named database with matching migration checksums. No production keys or off-device service were used.

## Product workspace regression, 2026-12-04

- Captured the running landing, sign-in, recovery, verification, fallback and three role workspaces in installed Chrome before and after the iteration. Reviewed desktop and 390-pixel images. The final Chrome synthetic suite exercised registration, reset/verification, practitioner approval and suspension, invitations, availability, booking and rescheduling, visit filters, therapy scheduling, clinical records, prescriptions, reminders, and mobile keyboard and axe checks.
- The first browser run closed the audit disclosure after the new shortcut had already opened it. The regression now verifies the shortcut and refreshes audit data before reading the verification event. The final run passed. Synthetic artifacts are under frontend/test-results/8dc6908c-1fa3-44f4-8a70-cc2c819cd88b.
- All 25 PostgreSQL integration checks, backend TypeScript build, frontend TypeScript, ESLint with zero warnings, Vite production build and the credential-pattern scan passed. The appointment API regression confirms both authorized display names without returning profile objects. The dashboard lazy chunk decreased from about 380 KB to 6 KB before gzip after replacing the chart dependency on that route.

## Patient signup diagnosis and regression, 2026-12-04

Before the fix, installed Chrome submitted a genuinely new synthetic address through localhost:8080. Registration returned 201 and PostgreSQL contained exactly one matching account. Submitting the same address again returned 409, which reproduced the reported form error, and the matching account count stayed at one. The development backend error log had no entries. The status of the earlier user request could not be recovered from the logs.

After the fix, all 25 PostgreSQL integration checks passed. The updated coverage verifies identical 202 responses for fresh, duplicate, casing-variant and invitation-reserved addresses, concurrent signup safety, atomic profile persistence, and rejection of requested doctor/admin roles and invalid fields. The full Chrome suite passed, including signup form validation, Hindi mobile accessibility, first and repeat login, three-role dashboards, local email verification, password recovery and the clinical regression journey.

After restarting the development preview, installed Chrome submitted a new synthetic patient signup and then repeated it with a different password. Both responses were 202 with identical bodies. PostgreSQL contained one patient, one profile and one registration audit event. The original password still signed in and displayed the patient dashboard. Logout removed the session, and a second login restored access. The existing synthetic doctor and administrator also reached their correct dashboards with persisted accounts and sessions.

The recovery form follow-up was verified with installed Chrome against the test database and local mail provider. A mismatched confirmation produced inline feedback and sent no reset request. The same link accepted matching passwords, revoked the previous session, and allowed sign-in with the new password. Local email verification also passed. The full portal scenario reached its success marker during the earlier run, but its runner timed out during completion. The targeted recovery and verification run exited successfully.

## Live connectivity and restart recovery, 2026-12-04

Chrome reproduced ERR_CONNECTION_REFUSED on the reported localhost portal. Direct probes found the API and frontend ports closed. Docker reported healthy PostgreSQL and the supervisor log recorded a Compose timeout before either application started. A separate Chrome proxy check reproduced ECONNREFUSED on port 3000 and received JSON HTTP 503 from Vite.

The updated Windows launcher started both listeners and reported readiness. A controlled test stopped the checkout-owned API process. Chrome observed HTTP 503, then HTTP 200. The supervisor launched a new backend process and the frontend kept its original PID. The existing patient session survived. Fresh patient, doctor and administrator logins succeeded afterward. No database restart was needed for the API recovery test. PowerShell parsing, frontend TypeScript, Vite config TypeScript, zero-warning lint and the launcher build passed.

### Portal calendar and operational summary, 2026-12-04

Backend TypeScript build and all 25 PostgreSQL integration tests passed against ayursutra_test. The frontend passed ESLint with zero warnings, the application type check, and the Vite production build. Chrome rendered all three role workspaces on the isolated test stack and verified that both clinical roles could see a newly scheduled therapy on its date. The first full Chrome run stopped at mobile metrics focus after a viewport resize. The test now waits for the focusable mobile element. The next Chrome attempt stopped at browser launch timeout.

An Edge rerun started the isolated API but ended without a test result when the local execution session was interrupted. Before-and-after screenshots in .ayursutra-local/workspace-before and .ayursutra-local/workspace-after use synthetic accounts. The before captures use the Windows dev portal, and the after captures use the isolated Chrome workflow with a populated calendar.

### Signed-in email code milestone, 2026-12-04

Migration 20261204000100_email_code_attempts applied successfully to ayursutra_test. All 26 integration tests passed, including account binding, cooldown, expiry, failed-attempt persistence and concurrent single redemption. The first integration attempt failed in setup when PostgreSQL was unreachable. The rerun passed after it was reachable. Backend and frontend builds, frontend TypeScript and zero-warning ESLint passed. Both npm audits returned zero vulnerabilities. PowerShell parsed the rehearsal helper, which now reads the expected migration count from the repository. The packaged restore drill was not repeated for this migration.

Installed Edge passed the full three-role browser suite against ayursutra_test, including verification codes from the simulated inbox, existing link verification and password reset, scheduling, role isolation, and mobile accessibility assertions. The test runner exited successfully. A sanitized API error appeared during shutdown after the success marker. Prisma validation and status confirmed 12 migrations. The verification capture is under frontend/test-results/c1c710a5-b4d8-4b88-8de5-05bf6c19c8ae.

The first hosted run (47309164035) passed the dependency audits, fresh database migration, integration suite, lint and build. Chromium failed the doctor mobile metrics focus assertion. The test now activates each page, waits for the overview to load, and uses Tab to reach the metrics. Installed Chrome passed the full suite with that change.

## Windows and registration accessibility, 2026-12-05

Reviewed PR #1 and retained its motion rules alongside the local registration animation. The PR's hosted Chromium job still found a contrast failure. The signup button now keeps a dark background when hovered so the shared wellness hover rule cannot lighten it. Installed Chrome passed the full isolated portal suite with registration hover included in the Hindi axe scan. The Vite production build passed. Sanitized captures and diagnostics are under frontend/test-results/2feb5a9b-6ec5-4218-b30a-26758279ff61.

Windows checks passed for STOP_AYURSUTRA.bat, SHOWCASE_MODE.bat through START_AYURSUTRA.bat, CHECK_STATUS.bat and OPEN_PRISMA_STUDIO.bat. The first cold start attempt hit the frontend build timeout. The next launch reached readiness. The database retained all 12 migrations. Studio returned HTTP 200 and stopped cleanly. During a controlled API crash the frontend returned 200 and retained its PID, the proxy temporarily returned 503, then database-backed readiness recovered. A second showcase launch reused both process IDs. A Windows reboot and the new automatic build retry path were not exercised.

Hosted run 47401470323 passed migration, integration and build steps but timed out waiting for mobile metrics focus. The keyboard check now tests the metrics before navigating to the Account anchor, which schedules its own focus update. The full installed Chrome rerun passed. Synthetic screenshots are under frontend/test-results/0794f06f-010e-4e92-89cd-90241e4709c7.

## Phase instructions
Local Chrome portal workflow passed, including clinician creation and editing and patient journey and calendar viewing. The PostgreSQL baseline passed 26/26 before the final extension of the phase assertions.

The expanded PostgreSQL suite passed 26/26 with all three phase fields, ownership checks, invalid activity dates, patient completion and repeat submission. Backend and frontend builds, frontend type checking and ESLint passed. The installed Chrome workflow reached its final success assertion after checking assigned activities and clinician visibility of patient completion.

## Personalized in-app reminders — December 6

Both TypeScript builds, frontend type checking and ESLint with zero warnings passed. PostgreSQL regression passed 27/27 on ayursutra_test. Coverage includes category opt-in, scope denial, restrictions, saved reminder instructions, spring and autumn DST boundaries, queue deduplication, transaction rollback on transient failure, backoff, and delivery through a newly initialized application. The source credential-pattern scan passed. The browser suite uses isolated synthetic accounts.
Installed Chrome passed the full portal workflow (1/1). It exercised patient opt-in, a doctor scheduling against the assigned activity and editing the note, patient snooze and cancellation, a Hindi greeting delivered into the inbox, and the admin queue check.

## AyurAI MVP
The full backend suite passed 29/29. The final scoped run passed both AyurAI checks (27 unrelated tests skipped). Prisma validated the schema; development and test each reported all 17 migrations current. The final frontend type check, build and zero-warning lint passed. Installed Chrome passed the portal workflow, including the patient prescription citation and both confirmation links.


## Premium portal acceptance

Frontend type check, ESLint and production build passed. Chrome ran the candidate static bundle with the real staging API. All 18 checks passed, including responsive dashboards, keyboard account navigation, a controlled HTTP 502 session retry, role sign-ins, booking, care, profile and language, and wellness data persistence. Screenshots remain outside Git. Physical mobile devices were outside the run.

## AyurGyan-01

Applied the forward-only library migration to the dedicated `ayursutra_test` database. Both targeted PostgreSQL tests passed. They cover reviewer authorization, stale draft revisions, published and withdrawn visibility, search and filtering, input validation, audit events, patient-owned bookmarks and monotonic reading progress, plus the earlier care read regression.

From `frontend`, run `$env:PATIENT_UX_CAPTURE = 'ayurgyan'; npm.cmd run test:e2e` against built frontend and backend artifacts. Installed Chrome passed with synthetic admin, reviewer and patient accounts, a bilingual synthetic article, and 390, 768 and 1440 CSS pixel viewports. The run verified selected-topic contrast on hover, no horizontal overflow, mobile tab count, desktop keyboard navigation, clinical review status, reference links, bookmarks and progress after reload, and the saved Hindi preference. Browser diagnostics were empty. Screenshots are under `frontend/test-results/20a7de18-ba1a-4d0a-a9b1-93a935f10e28`.

## Interview staging SOS checks

Prisma validation, backend build, two targeted PostgreSQL cases, frontend type check, lint and build passed. The focused Chrome run used PATIENT_UX_CAPTURE=sos and the existing isolated test database. It verified all patient screen entry points, dialog focus, contact persistence, 112 link, denial and timeout, geolocation and sharing consent, share failure and clipboard fallback, plus the automated accessibility check. Browser diagnostics were empty. No emergency number was called.

## Transactional account email

Seven targeted tests passed against the isolated PostgreSQL database, covering reset and verification links, signed-in verification codes, role restrictions, invitation redemption and manual fallback, and the Resend request contract with a simulated endpoint. Backend build, frontend type check, lint and build passed. Installed Chrome with `PATIENT_UX_CAPTURE=accounts` passed the doctor invitation flow from the Admin form through the local inbox, redemption and the doctor approval gate. Live provider delivery was not exercised.

## Requirements audit regression checks

All 23 migrations applied to disposable loopback PostgreSQL, Prisma reported no schema differences, and all 42 regression tests passed. The coverage additions include calendar-date validation, age boundary cases, scoped doctor age and care edits, follow-up ownership, cancelled reminder suppression, and bilingual AyurAI emergency responses. Backend Prisma and TypeScript checks passed.

Installed Chrome with `PATIENT_UX_CAPTURE=audit` passed the local portal suite using synthetic accounts and the local mailbox. The role workspaces fit at 320, 390, 430 and 768 CSS pixels. The patient Home checks included alignment, mobile and desktop navigation, touch targets, visible controls and accessibility. The final run after clean install also verified doctor age display, plan-title editing and the AyurAI emergency link. Screenshots and diagnostics are under `frontend/test-results/0ad688b9-65f9-44b4-bc9f-52bdf401bcae`. The corrected viewport assertion accounts for the desktop-only AyurGyan navigation link.

Clean frontend `npm ci`, TypeScript, lint and build passed after updating the affected transitive dependencies. Full and production-only npm audits returned zero advisories in both packages.

## Booking eligibility and automatic registration verification

A disposable PostgreSQL database ran the first 22 migrations and received a synthetic legacy profile. Migration 23 preserved that profile's original values and left birth date null. Prisma reported no schema differences. All 44 backend tests passed, including incomplete and minor booking denial, date correction protection, registration delivery failure and duplicate handling, owned record access and condition reminder consent and authorization.

The final local Chrome run passed the role and care workflows using synthetic data and the local inbox. It exercised the blocked new-booking UI, profile completion, automatic signup verification email and SOS controls. Evidence is in `frontend/test-results/258e4474-6bdf-4e7d-a1c7-061da96928ba`. No production mail was sent.
