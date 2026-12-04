# AyurSutra 2.0 Final Review

**Assessment date**: 2026-11-28. This assessment covers a local, synthetic-data release candidate, not production certification.

**Recovery and design update, 2026-11-28**: Inspected the supplied Figma site in installed Chrome, restored the local services, and implemented a complete botanical landing, split authentication and role workspaces with mobile navigation and live charts. The persistent launcher serves compiled assets and checks their availability. Frontend build, TypeScript, zero-warning lint, 22 PostgreSQL checks and the expanded Chrome journey passed. Both full dependency audits reported zero vulnerabilities. See `DEVELOPER_HANDBOOK.md` for management and `docs/REQUIREMENTS_AUDIT.md` for requirements and policy-dependent gaps.

## Release rehearsal update, 2026-12-04

The earlier results below are historical. The current baseline includes 11 migrations, the HTTPS packaging and restore rehearsal, a scoped dependency fix, account email transport, and rollout checks in TESTING.md. A clean GitHub-hosted run, provider credentials and sender verification, consent/retention decisions, real infrastructure and independent reviews remain open.

## Completed Features

- Patient self-registration, verified doctor and admin access, scoped profiles and dashboards, admin invitations and doctor verification.
- Real appointment availability, booking, approval, rescheduling, and cancellation. Clinic catalog, rooms, resources, and therapy types feed shared conflict checks.
- Three-phase treatment plans, completion milestones, therapy scheduling, patient symptom reports, clinician-authored observations and prescription records.
- Owner-scoped in-app notifications and patient-set medication reminders. No SMS, email, or external delivery service is configured.
- Botanical editorial landing, split login/register/invitation screens, responsive patient/doctor/admin workspaces, swipeable live summary cards, reduced-motion-aware animations, bilingual labels, keyboard focus, practitioner account lifecycle controls and admin audit panel.
- Session-bound CSRF, exact-origin CORS, expiring and revocable sessions, input validation, authentication throttling, and append-only security audit events.

## Verification

- PostgreSQL 16 stayed on loopback. The dedicated test database reported all nine migrations applied. Prisma schema validation and the backend TypeScript build passed.
- All 22 API/integration tests passed on synthetic fixtures, including clinical-data boundaries, room/resource checks, and concurrent scheduling.
- The installed Chrome workflow tests registration, all three role logins, doctor verification, availability, booking, rescheduling, cancellation, plans, milestones, scheduling, symptoms, prescriptions, reminders, role restrictions, logout, expiration, and the Hindi mobile shell.
- The browser suite captures synthetic screenshots and checks console output, network responses, desktop and mobile viewport behavior, keyboard focus order, and axe rules on representative screens.
- The frontend production build, TypeScript check and ESLint with a zero-warning limit passed. The final expanded Chrome run took 62 seconds with empty unexpected console/network/axe diagnostics. Its screenshots are in `frontend/test-results/42721358-cb3f-41d9-8925-2e75a977bb17/`.
- Live synthetic three-role login/logout, navigation targets, desktop/mobile layouts and managed Prisma Studio model browsing passed separately. Six dashboard captures and empty diagnostics are in `frontend/test-results/demo/`.
- All nine applied migration checksums match, with no pending migrations. A private dump restored into a new isolated database passed fifteen table counts, nine migrations and the audit immutability check. The development database was not overwritten.
- The local portal returned HTTP `200` and reported PostgreSQL up through the frontend proxy.

## Remaining Limitations

- The automated browser and axe run samples important routes and one installed browser. Manual assistive-technology, cross-browser, device, and native Hindi review remain outstanding.
- Hindi covers primary workflows and navigation. Clinician-authored content remains as entered. Date-widget localization depends on the browser. A professional clinical terminology review is still needed.
- Clinical records and prescriptions are in-app records. There is no external prescription exchange or regulatory certification. Notifications are in-app and require the portal to be active to see new updates.
- Production password recovery/email verification, approved consent/retention policy, independent security review, off-device encrypted backup recovery and CI evidence remain release gates. No separate consent-preference model or delivery provider is claimed.

## Security Findings

- Both final full npm audits reported zero vulnerabilities after reviewed upgrades/scoped overrides. The bounded source secret-pattern scan passed. These results do not replace independent security review. Keep Vite and Studio loopback-only.
- Rate limiting is process-local and uses the socket address plus normalized account identity. Public deployments need trusted ingress controls and cross-instance rate limiting.
- Admin analytics expose operational aggregates; medical records remain participant-scoped. Production must use a restricted database application role so schema changes and disabling audit triggers require a separate privileged role.

## Local Startup

1. In the existing configured checkout, run `START_AYURSUTRA.bat`; open `http://localhost:8080/portal` after readiness. Dependencies and working environment files are already present.
2. Use `CHECK_STATUS.bat` and `STOP_AYURSUTRA.bat`. The on-demand Windows supervisor survives its launcher; start again after Windows sign-out/reboot. Logs remain in `.ayursutra-local/`.
3. Use `SETUP_DEMO_ACCOUNTS.bat` for isolated synthetic accounts and read their generated private file locally. `OPEN_PRISMA_STUDIO.bat` manages Studio at `http://127.0.0.1:5555`; close it with `STOP_PRISMA_STUDIO.bat`. See the handbook for storage and backup details.
4. To rerun browser QA, first build both apps and migrate `ayursutra_test`, then run `npm run test:e2e` in `frontend/`. The runner uses installed Chrome or Edge. Set `E2E_BROWSER_PATH` when the executable is in a different location.

## Production Prerequisites

- Run a supported Node.js release. Build immutable artifacts with verified lockfiles, exclude development dependencies where possible, and remediate dependency findings.
- Serve compiled frontend assets behind HTTPS. Proxy `/api` to the private backend, set the exact HTTPS application origin, and store database credentials and `CSRF_SECRET` in protected configuration.
- Use separate migration and restricted runtime database roles. Apply migrations in staging, verify backups and restoration, and establish monitoring, incident response, and privacy and retention controls.
- Complete independent security and accessibility reviews. Obtain explicit release approval before any production deployment or real patient data.

## Release verification follow-up, 2026-12-04

The suspension regression now covers password reset and email-verification links, including successful confirmation for a separate account. The packaged liveness endpoint remained healthy during a controlled outage of the isolated rehearsal database. Readiness reported a sanitized 503 and recovered after PostgreSQL restarted. The backup helper produced a private archive that restored into a separate database with matching migration checksums and representative profile data. The audit trigger remained enabled.

Installed Edge passed the synthetic role suite and 390-pixel keyboard and axe checks on all three dashboards. The checks caught and confirmed the fix for keyboard access to horizontal metric lists. Broader assistive-technology and device coverage remains open.

## Product iteration review, 2026-12-04

The public landing and sign-in use responsive local Ayurvedic artwork. The patient, practitioner and administrator portals have distinct shortcuts, a shared visual hierarchy and named bars built from existing counts. Appointment filters and counterpart names make visits easier to identify. Therapy options, records, notifications and profiles use consistent loading, empty or error feedback where applicable. The browser and PostgreSQL regressions passed. See docs/REQUIREMENTS_AUDIT.md for before-and-after details and uncovered states.

CMS encryption and synthetic restore have been exercised locally. Production key custody, off-device transfer and scheduling, monitoring and alert routing, hosted CI, approved mail credentials and consent/retention decisions remain open. Independent accessibility, security, privacy and clinical language reviews are also still required before release.

### Portal follow-up, 2026-12-04

The portal now includes a patient profile greeting, a daily therapy calendar for care participants, and administrator consultation and patient totals. The remaining product gaps are listed in ROADMAP.md. The changes add no database migration or production service dependency.
