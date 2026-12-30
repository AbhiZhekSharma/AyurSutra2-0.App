# AyurSutra developer handbook

Last updated: 2026-11-28. This handbook describes the current modular application. Verification evidence belongs in TESTING.md; release limitations belong in FINAL_REVIEW.md and SECURITY.md.

## Local operation

The master checkout is `C:\Users\ani12\Downloads\AyurSutra-2.0-v0.5\AyurSutra-2.0`.

| Entry point | Purpose |
| --- | --- |
| START_AYURSUTRA.bat | Start the existing database and owned application task, compile current source, check readiness, open the portal |
| CHECK_STATUS.bat | Check owned process identities, listeners, database-backed health and frontend assets |
| STOP_AYURSUTRA.bat | Stop owned app processes and this checkout's PostgreSQL container; preserve volume |
| SETUP_DEMO_ACCOUNTS.bat | Add isolated synthetic demo accounts and a three-phase sample journey |
| OPEN_PRISMA_STUDIO.bat | Start managed loopback-only Prisma Studio |
| STOP_PRISMA_STUDIO.bat | Stop only the owned Studio process |

Web: http://localhost:8080/ and http://localhost:8080/portal. API: http://127.0.0.1:3000/api/v1/health. Studio: http://127.0.0.1:5555. The 127.0.0.1 web URL can check connectivity; use localhost for normal login because APP_ORIGIN and session cookies are host-specific.

The Windows task is on demand, under the current interactive user's limited account. It survives the launching terminal, but requires Start again after sign-out or reboot. It is not a Windows service and has no automatic boot trigger. Avoid starting another server on the same ports.

Persistent frontend uses Vite preview of the built bundle, avoiding cold module transformation and mid-edit HMR failures. Restart to publish local source edits. For active frontend development, stop the managed app first, start the existing database/API, then run `npm run dev` in frontend. Vite's default development configuration is loopback 8080 with the same API proxy.

The startup supervisor checks PostgreSQL-backed health and the referenced JavaScript asset, not HTML alone. A React boundary presents a sanitized retry screen if rendering fails. Authentication initialization is bounded, and protected API 401 responses return the user to sign-in.

## Database: exact storage and models

| Setting | Observed local value |
| --- | --- |
| Engine/container | PostgreSQL 16 / ayursutra-postgres |
| Development database | ayursutra |
| Isolated automated test database | ayursutra_test |
| Host listener | 127.0.0.1:5432 |
| Docker volume | ayursutra-20_ayursutra_pgdata |
| Container data directory | /var/lib/postgresql/data |
| Docker Linux volume path | /var/lib/docker/volumes/ayursutra-20_ayursutra_pgdata/_data |
| Windows Docker data disk | C:\Users\ani12\AppData\Local\Docker\wsl\disk\docker_data.vhdx |

The Linux path lives inside Docker Desktop's managed Linux VM, not directly on C:. The Windows VHDX contains Docker-managed data shared with other workloads. Never edit or copy live PostgreSQL files or manipulate the VHDX as a logical database backup. The separate `wsl\main\ext4.vhdx` is also present but is not the named PostgreSQL volume.

Verify storage after moving Docker Desktop: `docker inspect ayursutra-postgres --format "{{json .Mounts}}"` and `docker volume inspect ayursutra-20_ayursutra_pgdata`. Keep backend/.env private. Run `node src/scripts/check-local.cjs` from backend to inspect aggregate counts and applied migration names without printing patient values or credentials.

Prisma maps these models directly to quoted PostgreSQL tables in public:

| Model/table | Purpose and relationships |
| --- | --- |
| User | Email, password hash, role, activation and verification; owns sessions/profiles |
| Session | SHA-256 opaque token digest, user relation and expiration |
| AccountInvitation | Specific email/role invitation, digest, issuer, expiry and acceptance |
| AuditLog | Immutable security action, actor/subject IDs and timestamp |
| PatientProfile | One per user; display name, timezone, optional E.164 phone |
| DoctorProfile | One per user; credentials, specialties, language tags, clinic, duration and fee |
| Clinic | Clinic name/timezone, practitioner affiliations, rooms/resources |
| ClinicRoom | Named capacity, unique within clinic |
| ClinicResource | Named capacity, unique within clinic |
| TherapyType | Named therapy, Panchakarma phase and duration |
| Availability | Doctor time window, timezone and optional room/resource |
| Appointment | Patient/doctor interval, status, closure reason and capacity |
| TreatmentPlan | One plan per authorized consultation, related milestones and clinical records |
| TreatmentMilestone | Phase-specific title and completion timestamp |
| TherapySession | Plan and therapy; reserves a shared Appointment row for conflict protection |
| SymptomReport | Patient-authored report scoped to treatment plan |
| ClinicalObservation | Assigned doctor-authored title and narrative shared with patient |
| Prescription | Plan-specific medication, dose and instructions recorded by doctor |
| Notification | Owner-scoped event/read marker or scheduled prescription reminder |
| _prisma_migrations | Prisma migration checksums and execution history |

All clinical timestamps use TIMESTAMPTZ. Store UTC; convert explicitly for local forms and display. Appointment half-open interval exclusions protect doctor, patient, room and resource conflicts. Therapy shares the same reservation table. Serializable transactions handle concurrent conflicts and return a sanitized conflict response.

Nine migrations were verified before this iteration. Never edit applied SQL, run migrate reset, or use `docker compose down -v`. Add reviewed migrations, apply first to ayursutra_test, compare schema, test, then apply to ayursutra.

## Prisma Studio

Use OPEN_PRISMA_STUDIO.bat. The managed task binds only 127.0.0.1:5555 and uses backend/.env via Prisma's normal configuration. The launcher refuses unrelated occupied ports. Do not expose Studio on the network. Close it with STOP_PRISMA_STUDIO.bat when finished.

Manual alternative from backend: `npx prisma studio --hostname 127.0.0.1 --port 5555 --browser none`; leave its terminal open and stop with Ctrl+C. Studio has direct database privileges and bypasses application role checks. Viewing real patient data or changing existing user roles is not part of synthetic testing. Prefer application workflows for clinical changes.

## Synthetic demonstration

Run SETUP_DEMO_ACCOUNTS.bat after app/database readiness. It creates unique @example.test accounts for PATIENT, DOCTOR and ADMIN, a clearly synthetic profile/clinic, availability, a confirmed appointment, a three-phase milestone plan and demonstration therapy types. The practitioner is explicitly a local fixture, not a professionally credentialed person.

A generated password and account identifiers are stored only in ignored `.ayursutra-local/demo-accounts.json`, with access restricted to the current Windows user by the batch wrapper. Read that file privately in a local editor to sign in. Do not paste it into chat, screenshots, source files, tickets or logs. Existing accounts and passwords are never overwritten. Rerunning verifies the same file/accounts instead of creating duplicates. Do not delete the file casually: losing it loses those generated credentials; it does not delete database records.

This development fixture path is intentionally separate from real elevated onboarding. Production has no demo seed endpoint. Automated browser tests use randomly generated synthetic credentials in memory and the dedicated test database.

## Frontend module map

| Source | Responsibilities |
| --- | --- |
| main.tsx / App.tsx | React root, sanitized rendering boundary, query/tooltips/toast providers and declarative routes |
| pages/Index.tsx | Responsive public landing, care approach, Panchakarma explanation and real portal links |
| pages/Portal.tsx | Session initialization, login/register/invite forms, role workspace composition, session controls |
| pages/Appointments.tsx | Real practitioner directory, date/slot selection, booking, status, rescheduling and closure |
| pages/Management.tsx | Availability create/edit/delete and administrator doctor verification/filtering |
| components/BotanicalArt.tsx | Original self-contained decorative botanical SVG with stable per-instance gradient IDs |
| components/RenderBoundary.tsx | Sanitized recovery view for React rendering failures |
| components/DashboardSummary.tsx | Refreshable role-scoped database counts and Recharts count visualization |
| components/ProfileEditor.tsx | Patient and practitioner validated profile editing |
| components/TreatmentJourney.tsx | Plans, all three phases, milestones, symptoms, observations, prescriptions and reminder forms |
| components/TherapyScheduler.tsx | Real eligible therapy times, gap settings, scheduling and status changes |
| components/NotificationInbox.tsx | Owner-scoped notifications, read markers and reminder cancellation |
| components/CatalogManager.tsx | Clinic, room, resource, therapy and practitioner-affiliation forms |
| components/AccountInvitationForm.tsx | Admin elevated invitation creation and private one-time-code display |
| components/AuditPanel.tsx | Restricted security event review |
| components/LanguageSwitch.tsx / lib/language.ts | Persistent en/hi language selection and document language |
| lib/workflow-copy.ts | Workflow/error label translations |
| lib/api.ts | Same-origin requests, per-session signed CSRF token, timeouts, mutation refresh and session expiry events |
| components/medical/SosBar.tsx | Location-neutral emergency guidance, no automatic dispatch |
| components/medical/* | Preserved legacy doctor/booking presentation components; not the active portal data path |
| components/ui/* | Shared Radix/Shadcn accessible UI primitives |
| index.css / premium.css | Existing tokens plus editorial botanical visual system, role frame, forms, responsive layouts and reduced motion |

Routes: / is the public page, /portal contains the authenticated role workspace, and unknown paths use NotFound. Role navigation targets mounted sections, opens relevant disclosure panels, and switches to a fixed mobile navigation bar. Metrics/phase cards use native horizontal swipe with scroll snapping. Gestures supplement ordinary links and controls. No remote font or image request is required for the new artwork.

Keep every actual action connected to API state; avoid fake reviews, efficacy percentages, static dashboard counts, unsupported phone/biometric authentication or inactive settings controls. Charts describe counts, never treatment effectiveness.

## Backend module map

| Source | Responsibilities |
| --- | --- |
| main.ts | Application/module assembly, prefix, global validation, security middleware and PostgreSQL health |
| config.ts | Validates mode, database URL, exact application origin, port and production CSRF secret |
| http-errors.ts | Sanitized client errors and generic unexpected-error logging |
| auth/auth.ts | Prisma lifecycle, credential authentication, sessions, current-user role and session cleanup |
| auth/password.ts | Versioned scrypt, constant-time verification and legacy hash upgrade |
| auth/cookies.ts | Host-only HTTP-only session cookie parsing/configuration |
| auth/csrf.ts | Signed session-bound CSRF token issuance and mutation checks |
| auth/throttle.ts | Bounded process-local account/address authentication throttles |
| admin/admin.ts | Administrator doctor verification, security audit and suspension/reactivation |
| admin/invitations.ts | Elevated invitation acceptance and atomic account creation |
| audit.ts | Identifier/action-only security audit insertion |
| appointments/appointments.ts | Participant-scoped appointments, practitioner discovery, availability and status mutations |
| scheduling/scheduling.ts | Validated capacity, real slot construction, editable windows and reservation checks |
| scheduling/slots.ts | Pure interval subtraction and available slot calculation |
| domain/domain.module.ts | Profile/catalog dependency assembly |
| domain/profiles.ts / domain.dto.ts | Role-owned profiles and validated catalog/profile DTOs |
| domain/catalog.ts | Administrator clinic, resource, therapy and doctor affiliation operations |
| care/care.ts | Assigned clinical plans, phase/gap scheduling, observations, symptoms, prescriptions and audit reads |
| notifications/notifications.ts | Event insertion, scoped inbox, future medication reminders and read/cancel |
| dashboard/dashboard.ts | Scoped appointment/milestone/session counts and admin operational aggregates |
| request.dto.ts | Shared UUID, UTC interval, credentials, availability and status validation |
| scripts/provision.ts | First administrator bootstrap; refuses existing administrator/account |
| scripts/seed-dev.ts | Preserved development-only optional fixtures |
| scripts/setup-demo.cjs | New isolated private-credential synthetic demonstration |
| scripts/check-local.cjs | Counts-only local database/migration inspection |

## API reference

All paths below have prefix /api/v1. Responses containing accounts or clinical data are no-store. Mutation bodies use validated DTOs; unknown properties are rejected. Ordinary API requests use JSON and same-origin credentials.

| Method/path | Caller and effect |
| --- | --- |
| GET health | Database-backed readiness, no record values |
| GET auth/csrf | Issue signed session-bound CSRF token |
| POST auth/register | Patient-only signup with email, password, displayName, privacyAcknowledged and optional timeZone |
| POST auth/login | Authenticate existing account, issue session cookie |
| GET auth/me | Active current account, otherwise 401 |
| POST auth/logout / auth/logout-all | Revoke current/all own sessions |
| POST auth/invitations/accept | Redeem one-time elevated invitation with a new password |
| GET admin/doctors / admin/audit | Administrator practitioner review and security event list |
| POST admin/invitations | Administrator invites a specific email as doctor/admin |
| POST admin/doctors/:id/verify | Administrator confirms independently reviewed doctor |
| POST admin/users/:id/suspend / reactivate | Administrator account lifecycle; suspension revokes sessions/invitations |
| GET/PUT profiles/patient | Own patient profile |
| GET/PUT profiles/doctor | Own practitioner profile |
| GET catalog/clinics / catalog/therapies | Authenticated catalog lookup |
| POST catalog/clinics; PUT catalog/clinics/:id | Administrator create/update clinic |
| POST catalog/clinics/:id/rooms or resources | Administrator add capacity |
| PUT catalog/clinics/:clinicId/rooms/:id or resources/:id | Administrator rename capacity |
| POST catalog/therapies; PUT catalog/therapies/:id | Administrator therapy duration/phase configuration |
| PUT catalog/doctors/:id/clinic | Administrator doctor affiliation |
| GET appointments/doctors | Active verified practitioner directory |
| GET appointments/doctors/:id/slots | Patient eligible slots; assigned verified doctor requires own doctor ID and an owned consultation ID |
| GET appointments/availability/options | Verified doctor's affiliated capacity options |
| GET/POST appointments/availability | Verified doctor's windows and publishing |
| PUT/DELETE appointments/availability/:id | Own future unreserved availability editing/removal |
| GET appointments/availability/:id | Legacy public-to-authenticated verified-doctor window lookup |
| GET appointments | Own patient/doctor consultation list; admin denied |
| POST appointments | Patient booking from eligible availability |
| POST appointments/:id/reschedule | Patient or assigned verified doctor reschedule; resets requested status and notifies the other participant |
| POST appointments/:id/status | Authorized participant approval/rejection/cancellation/completion |
| GET/POST care | Participant plans / assigned verified doctor creates plan |
| POST care/:id/milestones | Assigned doctor adds phase-specific milestone |
| POST care/:id/milestones/:milestoneId/complete | Assigned doctor marks completion |
| POST care/:id/symptoms | Plan's patient submits symptom narrative |
| GET care/:id/therapy-slots | Assigned doctor eligible phase/gap/capacity session times |
| POST care/:id/sessions | Assigned doctor creates shared reservation atomically |
| POST care/:id/sessions/:sessionId/status | Assigned doctor completes/cancels therapy |
| POST care/:id/observations / prescriptions | Assigned doctor clinical entry |
| GET notifications | Own current events and upcoming reminders |
| POST notifications/medication-reminders | Patient future reminder for own prescription |
| POST notifications/:id/read | Own read marker or future reminder cancellation |
| GET dashboard/summary | Real role-scoped aggregate counts |

API errors: 400 invalid DTO; 401 missing/expired session; 403 forbidden role/origin/CSRF; 404 inaccessible resource; 409 concurrent conflict or closed workflow; 429 authentication throttle. Unexpected failures return sanitized responses.

## Authentication and authorization flow

1. Patient signup validates the name, mailbox and account-data notice acknowledgment, then creates the patient profile and account together. The public 202 response is identical for new, existing and invitation-reserved addresses.
2. Login validates the password using scrypt N=16384/r=8/p=1. Valid legacy hashes upgrade conditionally.
3. Backend generates a 32-byte random opaque session token, stores only SHA-256 digest, and sends the HTTP-only SameSite=Strict host-only cookie. TTL is eight hours. Production requires Secure cookies.
4. The frontend obtains a signed CSRF token, bound to its session, for each mutation. It sends X-CSRF-Token and same-origin credentials. Backend enforces the exact APP_ORIGIN and signature.
5. Every module obtains the active user server-side and checks role plus patient/doctor assignment. Frontend role tabs are descriptive; selecting Admin never grants permissions.
6. Unverified practitioners can prepare a profile but cannot practice. Administrators have operational access, not clinical chart access.
7. Logout revokes the session; all-device logout revokes all own sessions. Suspension invalidates live sessions and invitations. Expired records are periodically cleaned.

Account recovery and email verification use explicit, expiring links. Production account email is opt-in. Authentication rate counters are process-local. Production needs trusted edge controls.

## Configuration

backend/.env is private; backend/.env.example is documentation only. DATABASE_URL is PostgreSQL, NODE_ENV is development/test/production, PORT defaults to 3000, APP_ORIGIN defaults to http://localhost:8080 locally. CSRF_SECRET is a 32-byte hex secret and required in production. Never copy database URLs into shell output, command arguments, screenshots or reports.

docker-compose.yml manages the existing local PostgreSQL service. Existing environment values must be preserved. Frontend has no database credentials; Vite routes /api to loopback 3000. Production reverse proxy/TLS is a release concern.

Prisma schema and additive migrations are in backend/prisma. Backend is strict TypeScript; frontend's legacy TypeScript settings are less strict. New code should remain typed. Package locks are authoritative; scoped overrides remediate CLI/transitive advisories. Keep runtime versions and CI supported.

## Logs, backups and recovery

Runtime logs and process identity files live in .ayursutra-local, including supervisor.log, backend/frontend timestamped stdout/stderr, backend-build.log, frontend-build.log and Docker probe logs. Studio has separate logs/state. Never log passwords, cookies, tokens or medical narratives.

Before changing schema, back up using the existing container's environment without printing it:

```powershell
docker exec ayursutra-postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d ayursutra -Fc -f /tmp/ayursutra-backup.dump'
docker cp ayursutra-postgres:/tmp/ayursutra-backup.dump .ayursutra-local/ayursutra-backup.dump
docker exec ayursutra-postgres pg_restore --list /tmp/ayursutra-backup.dump
```

Use unique timestamped backup names, restrict access and encrypt off-device backups. The dump contains private records. Do not commit it or print its contents. Verification by pg_restore --list checks readability, not successful restoration. Full restore validation requires a separately named disposable database and count/constraint checks. Never restore over ayursutra or reset it to pass tests.

If a service fails, check status and the latest logs, confirm Docker engine health, check listeners, then rerun Start. Stale Ready state alone is insufficient. A stopped VM/engine can leave connection refused even though no React code changed. A new origin/IP needs its own cookie and must match configured CORS/CSRF origin for mutations.

The local backup drill, `node test/backup-local.cjs` from backend, successfully restored a dump into a new isolated database, compared fifteen table counts and nine migrations, and verified the restored audit trigger. Private artifacts and the retained restore database name are recorded under .ayursutra-local/backups. The source database was not reset or overwritten. This is a local restore drill; off-device encryption and recurring production backup monitoring still require configuration.

## Testing and release boundaries

From backend: `npm run build`, `npx prisma validate`, `node test/run-local.cjs`. From frontend: `npm run build`, `npx tsc --noEmit -p tsconfig.app.json`, `npm run lint -- --max-warnings 0`, `npm run test:e2e`. Run npm audit in both directories. Never overlap database stop/restart with integration/browser tests.

Browser suite uses installed Chrome/Edge and a dedicated test origin/database. It exercises synthetic three-role login, doctor verification, booking/rescheduling/cancellation, care plans, therapy, prescriptions, symptoms, reminders, role denial, logout/expiration, Hindi/mobile and representative axe/keyboard checks. Ignored screenshots and diagnostics are test artifacts, not evidence for every possible user path.

Record exact passes, failures and timeouts in TESTING.md. Manual full usability, independent accessibility/privacy/security review, production account recovery, backup restore drills, ingress/TLS, least-privileged database roles, monitoring and approved deployment remain separate gates. No push or deployment is authorized.


## Local password recovery

From the portal choose **Forgot password?**. Enter a synthetic account address and open its newest matching message in the local pickup inbox. On Windows open `%USERPROFILE%\.ayursutra-inbox\development` in Explorer under the backend process owner. Open the .eml as text privately and paste the complete link into the browser. The isolated suite uses the sibling test directory and removes messages that it reads. Restrict profile access and remove expired messages from the local inbox. Each file contains a private link. Never copy it into logs or tickets.

POST /api/v1/auth/reset/request accepts email. POST /api/v1/auth/reset/confirm accepts token and password. Both require the usual Origin and CSRF protection and return 204 on success. The recipient opens /account/reset and explicitly submits the new password. The token travels in the URL fragment and is removed from the address bar. Production email configuration is described below.

## Email ownership verification

Choose **Get a verification link** on the sign-in page or **Verify email** in the signed-in account section. Enter your account email. To resend, choose **Request another link**. Open the newest local message using the pickup instructions above. Select **Verify email** to confirm. Returning to the portal loads the saved status. Both flows have English and Hindi screens and bilingual email bodies.

POST /api/v1/auth/verify/request accepts email. POST /api/v1/auth/verify/confirm accepts token. AccountLink holds one digest per user and purpose. User.emailVerifiedAt records confirmation. User.verifiedAt still records practitioner approval. Existing users begin with a null email verification timestamp. The open product decision is which actions, if any, should require email ownership verification. Production delivery requires an approved sender and provider credential.

## Local production rehearsal

From the workspace root in PowerShell run the steps below on a fresh rehearsal volume. The build uses the npm lockfiles and separate runtime and migration images.

```powershell
.\ops\rehearsal.ps1 Build
.\ops\rehearsal.ps1 Start
.\ops\rehearsal.ps1 Restore
.\ops\rehearsal.ps1 Check
.\ops\rehearsal.ps1 Stop
```

Start provisions synthetic users and writes a synthetic patient profile through the packaged API. Restore creates a second database and switches the packaged API to it. Both commands are intended for one run per fresh source and target. Stop preserves the rehearsal databases and TLS CA. The existing development launcher has its own Compose project and ports.

The rehearsal publishes only https://localhost:8443. PostgreSQL and NestJS use the Compose network. The internal TLS CA certificate is copied to .ayursutra-local/rehearsal-root.crt. The browser check validates the TLS connection against that root before pinning the leaf key for its own Chrome session. Set E2E_CHROMIUM_CHANNEL to msedge to use installed Edge. The tool generates disposable secrets in .ayursutra-local/rehearsal.env. Keep that directory private. PostgreSQL stores the synthetic dump at /tmp/ayursutra-rehearsal.dump in the rehearsal container.

The ayursutra_owner database role runs migrations and first-admin provisioning. The ayursutra_api role receives explicit application table grants and append-only audit access. When adding a table, review its privileges and update ops/grant-runtime.sql if the API needs access. For an actual release, configure trusted TLS, ingress rate limiting, production secret delivery, backup retention and monitoring. The supplied TLS configuration is for loopback rehearsal.

## Production account email

The API defaults to disabled email delivery in production. Keep the Windows development and test inbox providers on synthetic data. To enable production delivery, inject ACCOUNT_MAIL_MODE=resend, ACCOUNT_MAIL_API_KEY and ACCOUNT_MAIL_FROM through protected runtime configuration. Set the sender to a verified address on your own sending domain. Use a sending-only credential and set APP_ORIGIN to the exact public HTTPS origin. Keep link rewriting and click tracking disabled for account emails because the links carry a one-time browser fragment.

### Set up account mail on Render

| `ACCOUNT_MAIL_MODE` | Delivery |
| --- | --- |
| `disabled` | Production default. Verification and reset requests return 503. Admins can share doctor or admin invitation codes privately. |
| `inbox` | Development and test default. Writes private local `.eml` files for a loopback origin and rejects production use. |
| `resend` | Sends via the Resend HTTPS API. This is the only hosted provider implemented. |

1. In Resend, open **Domains → Add Domain** and enter a sending subdomain you control, such as `mail.example.com`. Publish the SPF and DKIM records shown by Resend in your DNS provider. Click **Verify DNS Records** and wait for **Verified**. Keep open and click tracking disabled on this subdomain. A DNS domain you control is required to reach arbitrary recipients. The Resend test sender can only send to the email associated with the Resend account. [Resend verified domains](https://resend.com/docs/dashboard/domains/introduction), [test-sender restriction](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)
2. In **Resend → API Keys → Create API Key**, choose **Sending access**, select the verified domain, and save the key in your secret manager. Resend's free transactional plan allows 3,000 emails per month and 100 per day. [Permissions](https://resend.com/docs/dashboard/api-keys/permissions), [pricing](https://resend.com/pricing?product=transactional)
3. In **Render → AyurSutra backend → Environment → Edit**, set `ACCOUNT_MAIL_MODE=resend`, `ACCOUNT_MAIL_API_KEY=<private sending key>`, and `ACCOUNT_MAIL_FROM=no-reply@mail.example.com` using your verified domain. Enter a bare email address. Confirm `APP_ORIGIN=https://ayur-sutra2-0-app.vercel.app` with no trailing slash on this deployment. Keep the key on Render only. With approval, choose **Save and deploy** for configuration-only changes. Doctor invitation email also requires a build that includes the checkbox and API support. No Supabase migration, Vercel secret, or SMTP port is required. [Render environment settings](https://render.com/docs/configure-environment-variables)
4. With controlled mailboxes and synthetic accounts, request a verification link and a signed-in verification code, complete both flows on separate unverified accounts, and request and redeem a password reset. In Admin → Invitations, select Doctor and choose **Email the doctor invitation**. The message contains the portal address and a one-time code valid for 24 hours. In the portal, select Doctor → Accept doctor invitation. Check that clinical features stay locked until an admin approves the practitioner. If the provider rejects or times out, the existing private code handoff remains available. Admin invitations continue to use private manual handoff.

Public recovery and verification accept requests without revealing whether the address exists or whether the provider delivered the message. Check Resend's delivery events if mail is missing. The in-process queue is bounded and can lose pending work if the service restarts. Request a new link when needed. Avoid pasting account codes or provider payloads into logs or tickets.

The provider sends only account links and bilingual instructions. No medical record or appointment content is sent. Requests use a short bounded in-process queue so eligible and unknown addresses receive the same response before provider contact. This queue is transient. A process restart can lose pending messages, and users can request a new link. Watch sanitized account_mail_failed events and provider delivery metrics after activation. Real provider delivery still needs an approved sender, credentials, and an acceptance check.

## Health, structured logs and scheduled backups

GET /api/v1/health/live checks process liveness. GET /api/v1/health checks that the running database role can reach the application schema. A schema/database failure yields 503. In production, standard output uses JSON for request method, status and duration and excludes paths, request bodies, cookies and identifiers. Configure platform log retention and alert routing. Monitor 5xx rates, readiness and provider failures. Keep access to runtime logs restricted.

Run ops/backup-postgres.sh with an existing private archive directory on encrypted storage and standard PostgreSQL client configuration. Use a dedicated backup role and a private PGPASSFILE or a managed credential. Configure PGDATABASE and the necessary host, TLS and identity options in the scheduled job environment. The script takes a custom-format dump, checks its table of contents, and publishes a timestamped file with private permissions. A successful archive listing is a preliminary check. Restore to a separate database on a recurring schedule to verify recoverability. Production retention, off-device storage and scheduling remain operator configuration.

### Encrypted off-device backup handoff

Set BACKUP_RECIPIENT_CERT to the approved public X.509 recipient certificate before invoking ops/backup-postgres.sh. The job needs OpenSSL 3 with CMS and AES-256-GCM support. Keep its temporary working directory on private encrypted storage. The published .dump.cms file is the artifact to transfer. The backup host needs only the public certificate. Keep the corresponding private key in the designated recovery environment and retain old recovery keys as required by the approved retention schedule.

In a private recovery environment, decrypt with the approved key and restore into a separately named database:

```sh
umask 077
openssl cms -decrypt -binary -inform DER -in backup.dump.cms -recip recipient.pem -inkey recovery.key -out recovery.dump
pg_restore --list recovery.dump
pg_restore --exit-on-error --single-transaction --dbname "$RESTORE_DATABASE" recovery.dump
```

Run recovery with the appropriate database credentials. Verify the migration history, runtime grants and representative account-scoped data before switching a service. Configure the scheduler, off-device destination, access controls and alert delivery in the production environment.

### Consent and retention design choices

Once policy is approved, version notices independently of application releases and record the exact version presented and any required acknowledgment. If the approved workflow calls for consent by purpose, record grant and withdrawal events independently for each purpose. Keep these records separate from authentication and clinical content. A retention job should take its schedules and hold rules from approved configuration and support a dry run. Acknowledgment wording, applicable purposes, retention periods, withdrawal effects and deletion exceptions require owner decisions before implementation.

### Dashboard navigation and consultation cards

WorkspaceWelcome defines shortcuts by role and verification status. Sidebar and shortcut anchors remain ordinary links with controlled focus and disclosure handling in Portal. The consultation list adds counterpartName to its existing response. It is a display name scoped to the authenticated visit participant. Upcoming and History are views over the same loaded records, and keep the existing bounded-list behavior.

### Patient registration response

Send displayName, email, password and privacyAcknowledged set to true. timeZone is optional and defaults to UTC. Public registration can create only PATIENT accounts. A valid request returns HTTP 202 with status accepted, regardless of whether the address is new, already registered or reserved for an active invitation. Use the normal sign-in or account recovery flow after submission. The data-use acknowledgment is informational. Clinical and legal consent require separate policy and workflow decisions.

### During a local API restart

Start AyurSutra through the Windows launcher in the signed-in desktop session. Startup reuses a healthy local PostgreSQL container. An already healthy container can satisfy the readiness check if Docker Compose was slow to return. The supervisor restarts an exited checkout-owned app process independently with a bounded retry budget. After restart it checks the live frontend and the database-backed API proxy before reporting Ready.

During the brief API outage, the local Vite proxy can return HTTP 503 with a short JSON message. The frontend can retry safe reads and CSRF setup once. It leaves sign-in, registration, reset and other writes to explicit user submission. Check .ayursutra-local/supervisor.log and the per-process startup logs if recovery takes longer than expected. The launcher runs on demand and should be opened again after Windows sign-out or reboot.

### Portal calendar and operational counts

The treatment journey daily calendar uses the participant-scoped sessions from GET /api/v1/care. It groups by the start date in the browser time zone and shows the reservation status. The patient greeting uses the existing own-profile response and updates after a profile save. The admin dashboard returns active patient accounts, requested consultations, and future confirmed consultations from GET /api/v1/dashboard/summary. Consultation counts exclude therapy reservations, and the response contains aggregate values only.

### Email verification codes

Open Account in the portal and expand Verify email with a code. Use the existing ACCOUNT_MAIL_MODE configuration. In local inbox mode, open the synthetic email in the private development inbox and enter its eight-digit code. Production uses the same account mail sender configuration and sends only the verification message. The signed-in request endpoint is POST /api/v1/auth/verify/code/request. Submit the code to POST /api/v1/auth/verify/code/confirm with the existing CSRF header. Migration 20261204000100_email_code_attempts adds the attempt counter to AccountLink.

### Showcase launcher and private staging

Run SHOWCASE_MODE.bat from File Explorer after signing into Windows. It uses the regular supervisor, checks Docker and the existing database, and opens the portal only after readiness. On failure it displays the supervisor log path. Use CHECK_STATUS.bat to inspect listeners and both direct and proxied readiness. Use STOP_AYURSUTRA.bat for shutdown. Showcase mode uses the existing database and never seeds or signs in an account.

Private staging uses a separate Neon database, a Render API, and a protected Vercel frontend. Keep migration and runtime credentials separate in hosting secret settings. Run Prisma migrate deploy as the migration role and provision synthetic users only. The frontend must proxy /api/v1 to the API and use its protected HTTPS origin as APP_ORIGIN. Verify the browser receives same-origin Secure cookies and that direct API access cannot bypass the staging perimeter. Validate anonymous denial, authorized access, readiness and origin/CSRF checks before sharing a staging address. No staging project URL has been verified.

## Phase instructions and daily activities
GET /api/v1/care returns the signed-in participant's plans with phase instructions and dated activities. Assigned doctors use POST /api/v1/care/:id/instructions with phase and description, or POST /api/v1/care/:id/activities with title and localDate (YYYY-MM-DD). The participating patient uses POST /api/v1/care/:id/activities/:activityId/complete. The interface preserves the assigned calendar date across time zones. Apply forward migrations and refresh ops/grant-runtime.sql for packaged runtime access.

## Smart notification operations

Apply the Prisma migrations as the owner and refresh ops/grant-runtime.sql for the restricted API role. CarePreferences stores language, IANA zone, quiet hours and allowed categories. CareReminder stores one row per scheduled occurrence, its source, original instant, next attempt, status and optional patient-facing note. Notification.reminderId uniquely identifies a delivered occurrence. Migration 20261206000200_care_reminders adds the queue and preferences. Migration 20261206000300_reminder_instructions adds the private note.

The Nest worker polls every 15 seconds, handles up to 30 rows per pass, and claims a due row using FOR UPDATE SKIP LOCKED. Inbox creation and job completion commit together. A rollback leaves the row eligible for retry. Failed attempts back off in minutes and stop after five failures. Use the admin queue check for due and failed counts. Investigate persistence or configuration before rescheduling a failed item. Polling pauses while the API is down and resumes on startup. The test environment drives the worker explicitly.

Patients use My daily care reminders. Choose categories before creating personal reminders or requesting a doctor schedule. Device time determines the first instant. Subsequent occurrences use the patient's stored time zone and local clock. Each series contains 1–14 occurrences. Equal quiet-hour times disable the quiet window. Future zone changes affect quiet-hour evaluation; an already scheduled series retains its booked instants. Postponing adds 30 minutes. Existing explicitly requested prescription reminders remain available through the treatment journey.

GET /api/v1/notifications/care returns participant schedules and history. Doctors may filter by planId. POST to the same route schedules occurrences. POST /preferences under that route stores patient choices. POST /:id/adjust cancels, postpones or reschedules a pending occurrence. POST /:id/instructions edits clinical reminder notes. GET /health is admin-only. DailyActivity skip and plan restrictions are under /api/v1/care/:planId.

Only in-app delivery is enabled. The adapter contract and bilingual local previews are in backend/src/notifications/delivery.ts. Email requires an approved sender and provider credentials, SMS requires a registered sender and provider credentials, and browser push requires approved VAPID keys and authenticated subscriptions. Each external channel needs separate consent, verified destinations, idempotent dispatch and provider receipt testing before activation.

## AyurAI patient assistant

Open AyurAI in patient navigation. POST /api/v1/ayurai/ask accepts only question and language (en or hi). The session supplies the patient identity. Results include a record type and ID. Calendar times include UTC and activity dates use the assigned local date. Queries return bounded lists. Active prescriptions must be within a clinician-entered course interval; use “My prescriptions” to include records with unknown dates. Treatment stages come from recorded milestones and sessions. The assistant can open the existing appointment or reminder form; submission there confirms a change. Chat history is held in the current patient component and can be cleared.

Optional local inference: install Ollama separately and provision an approved local model. Set AYURAI_OLLAMA_MODEL to its installed tag in the backend environment and restart. The API calls only http://127.0.0.1:11434/api/chat from its own network namespace. Leave the variable unset for deterministic-only operation. Local inference classifies ambiguous vocabulary; it receives only predefined public terms. Database records, identifiers and free text stay out of model requests. Timeout, invalid output or an unavailable provider use the record lookup or topic chooser.

The English and Hindi educational entries summarize the NCCIH public resource “Ayurvedic Medicine: In Depth” (https://www.nccih.nih.gov/health/ayurvedic-medicine-in-depth). These are educational summaries. Independent clinical and Hindi-language sign-off for production remains open.
## AyurGyan learning library

Patients open AyurGyan from Home on any screen or from the desktop sidebar. Search covers both content languages. The portal renders English or Hindi using the account's existing language preference. Bookmarks and reading state belong to the signed-in patient.

To configure clinical review, add comma-separated user UUIDs to `AYURGYAN_REVIEWER_IDS` in the backend environment and restart the API. Use accounts of verified doctors who are authorized to review both translations and clinical references. Remove a UUID and restart to revoke that editorial privilege. With the setting empty, admins can save drafts and the publication workflow remains closed. Admins cannot approve articles through the draft editor.

In **AyurGyan editorial**, the admin enters an English and Hindi title, summary, traditional perspective and clinical evidence section, with at least one HTTPS reference. The reviewer checks both versions, follows the source links, verifies the distinction between tradition and clinical evidence, and checks for unsupported claims and self-treatment instructions before approval. Withdraw unsafe or obsolete articles from the reviewer desk. Withdrawn content returns to draft and must be approved again after any edits. Publication and withdrawal are recorded in the existing audit log.

The new routes are grouped under `/api/v1/learning`. Patients use `GET articles`, `GET articles/:id`, and `PUT articles/:id/bookmark` or `PUT articles/:id/progress`. Admin and reviewer operations are under `editor`, with capability discovery at `GET capabilities`. Migration `20261209000100_ayurgyan` adds the article and patient reading-state tables and three audit actions. Run migrations before starting this version, and rerun `ops/grant-runtime.sql` if using the restricted runtime database role. The migration supplies no content. Review and approve each initial article through the editorial workflow.
