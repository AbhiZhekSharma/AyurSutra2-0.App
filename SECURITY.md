# AyurSutra 2.0 — Security Architecture & Policies

This document defines AyurSutra 2.0's security requirements, source observations, and verification procedures. See `TESTING.md` for the scope and results of runtime checks.

> **Compliance Notice**: Do **not** claim regulatory compliance (HIPAA, GDPR, DPDP), medical certification, or complete production security without independent verification and audit.

---

## 1. Access Control & Data Isolation Model

| Role | Permitted Scope | Prohibited Scope |
| :--- | :--- | :--- |
| `PATIENT` | Own user profile, own appointments, own treatment plans, therapy sessions, clinical observations shared with patient, prescriptions, reminders, symptom reports, privacy preferences, public verified doctor directory & free slots. | Other patients' records/appointments; modifying doctor availability; confirming/completing appointments; verifying or provisioning accounts. |
| `DOCTOR` | Active + admin-verified (`verifiedAt IS NOT NULL`) only. Manage own profile & availability; view/approve/reject/complete assigned appointments; create/manage treatment plans, sessions, observations, prescriptions for assigned patients. | Unverified doctors must be blocked from practicing/appearing in directory. Cannot access unassigned patients' medical records or admin endpoints. |
| `ADMIN` | Minimal operational scope: verify doctors after credential review, provision doctor/admin accounts, suspend/reactivate accounts, configure clinics/rooms/therapies, view aggregate operational metrics and security audit logs. | **No unrestricted default access to private patient medical records, clinical observations, prescriptions, or symptom logs.** |

- **Privilege Escalation Prevention**: Public registration (`POST /api/v1/auth/register`) must hardcode `role: 'PATIENT'` and ignore any client-supplied `role`, `active`, or `verifiedAt` fields.
- **IDOR Prevention**: Every single-resource query/mutation must scope `WHERE` clauses by the authenticated user's ID and role relationship (`patientId`, `doctorId`, or verified assignment), never trusting client-supplied user IDs.

---

## 2. Authentication & Session Architecture

### Current Baseline Implementation
- **Password Hashing**: `backend/src/auth/password.ts` uses versioned `scrypt$v1` hashes with `N=16384`, `r=8`, `p=1`, a 16-byte random salt, a 64-byte key, and constant-time digest comparison. Password length is 12–128 characters. Unknown accounts incur a dummy derivation. Valid legacy hashes are upgraded after successful login using a conditional write.
- **Sessions**: 32-byte CSPRNG hex token; stored hashed with SHA-256 (`tokenHash`) in PostgreSQL `Session` table; 8-hour TTL (`expiresAt`); `ayursutra_session` cookie with `httpOnly: true`, `sameSite: 'strict'`, `path: '/'`, `secure: NODE_ENV === 'production'`.
- **Session lifecycle**: `/auth/logout` clears the current session, and authenticated `/auth/logout-all` revokes every session of the current user. A periodic cleanup purges expired sessions on an indexed timestamp. Login and session lookup responses are marked `no-store`.
- **Origin Guard**: `backend/src/main.ts` rejects non-`GET`/`HEAD`/`OPTIONS` requests if `req.headers.origin !== APP_ORIGIN` (`http://localhost:8080` default).
- **CSRF and CORS**: Mutations also require a signed double-submit token bound to the current session cookie. `/api/v1/auth/csrf` issues it with `Cache-Control: no-store` and an HTTP-only `SameSite=Strict` cookie. Production requires a dedicated `CSRF_SECRET` and uses a secure host-only CSRF cookie. CORS allows credentialed requests only from `APP_ORIGIN`.
- **Headers**: `helmet()` middleware enabled; backend binds to `127.0.0.1` by default.
- **Input and startup validation**: The global NestJS `ValidationPipe` rejects extra or wrongly typed DTO properties. Startup validates the PostgreSQL URL, port, environment, and a single exact application origin. Production requires HTTPS for that origin.
- **Error handling**: The global exception filter redacts malformed input and unexpected runtime errors. It logs a generic message for unexpected server errors without attaching the raw error or request payload.
- Password reset requests return HTTP 204 for eligible and unknown addresses. PostgreSQL stores a SHA-256 digest of a random 32-byte token bound to account, email and purpose. Issuing another replaces it. Reset links expire after 30 minutes. The transaction locks the active account, claims the link, updates the hash and revokes all sessions. The existing login lock rechecks the password hash before issuing a session.
- Link requests allow five per normalized email per 15 minutes and 30 per socket address per minute per purpose. Confirmation allows 60 per socket address per minute. Messages are private bearer credentials until redeemed or expired. Local pickup is disabled in production.
- **Authentication limits**: Registration allows 12 requests per minute per socket address. Login allows 60 attempts per minute per socket address and five attempts in five minutes per normalized account, resetting the account counter on success. Counters are bounded and process-local. A reverse proxy shares its upstream socket address unless per-client limits are enforced at the edge.
- **Elevated onboarding**: Admins issue 24-hour invitations for a specific email and role. PostgreSQL stores the token digest, and token redemption and account creation commit together. Issuer suspension cancels live invitations and revokes sessions. The first-admin command cannot overwrite an account or create an additional admin.
- **Audit trail**: Security events store event types, identifiers, and timestamps. PostgreSQL rejects update, delete, and truncate statements on the audit table. The deployment must use a separate restricted application role so the application cannot change schema objects or disable triggers.
- **Local services**: Vite, NestJS, and the Compose PostgreSQL port bind to loopback. Use dedicated local test credentials and synthetic records. Review the recovered developer scripts before any use outside a disposable environment.
- **Database integrity**: The initial migration adds `btree_gist`, half-open timestamp range exclusions for each doctor and patient on non-cancelled appointments, and positive intervals for appointments and availability. Serializable booking transactions still check availability and overlaps.
- **Profiles and catalogs**: Profile operations derive identity and role from the session and use `no-store`. Only admins configure the clinic/therapy catalog and manage doctor affiliations. Catalog audits store action and identifiers without profile values. An unverified doctor can prepare their own profile and cannot publish availability or see patients.
- **Treatment records**: Only the appointment's patient and active, verified practitioner can see its treatment plan. The assigned practitioner creates and completes milestones, and the patient submits symptoms. Existing participants retain read access after cancellation and clinical writes are closed. Audit events store identifiers and actions without clinical text. Admins cannot use treatment endpoints.
- **Clinical observations and prescriptions**: The assigned practitioner records observations for patient sharing and records prescriptions explicitly. Both appear inside the scoped treatment plan response with `Cache-Control: no-store`. Patients have read-only access to these records.
- **In-app notifications and reminders**: Notification queries and read markers are scoped to the session owner. Medication reminders require a prescription from that patient's plan. The inbox exposes event kinds and timestamps without medication names or clinical text.

### Remaining Security and Release Work
1. **Rate Limiting & Brute-Force Protection**: Add booking throughput limits and verify per-client controls at the production reverse proxy before public exposure.
2. **Account Lifecycle**:
   - Production email delivery and a product decision on which actions require verified email.
3. **Database Concurrency & Integrity**: Shared consultation/therapy exclusions are implemented and tested. Preserve them in future additive migrations and verify production database roles cannot disable constraints.
4. **Audit Logging**: Clinical record reads are audited. Deployment-level audit retention and restricted database permissions still require independent review.
5. **File Uploads (Future)**: If medical document uploads are added later, enforce strict MIME/magic-byte validation, size caps, randomized storage keys, private object storage, and malware scanning.
6. **Supply Chain & Secrets**: Never commit `.env`; run `npm audit` and secret scanning in CI; maintain documented PostgreSQL backup/restore procedures.

---

## 3. Security Verification Checklist

Every release milestone must test and record results in `TESTING.md`:
- [ ] Unauthenticated requests to protected endpoints return `401`.
- [x] Public registration rejects privileged role fields with `400`. Patient access to admin routes and unverified doctor availability writes return `403`.
- [x] Appointment ownership tests verify that unrelated patients and doctors cannot list or change another appointment (`404` on mutation). Add clinical record coverage when implemented.
- [x] Mutating requests with invalid/missing `Origin` or CSRF token are rejected (`403`). Tests include reuse after the session changes and CORS preflights from untrusted origins.
- [x] Concurrent double-booking tests verify at most one booking succeeds per slot for a doctor or patient. Direct PostgreSQL tests also verify both exclusion constraints.
- [x] Repeated failed login attempts trigger `429`. Socket address limits are tested separately from account limits.
- [ ] Production build errors return sanitized messages with zero stack traces.
- [ ] Dependency audit (`npm audit`) and secret scan show no unresolved critical issues.

The Phase 3 audits historically reported four high backend and fifteen frontend findings. The 2026-11-28 remediation upgraded Vite to 6.4.6, Router to 7.18.7 and TypeScript ESLint, and applied scoped patched transitive dependencies. Both package installations reported zero vulnerabilities. Prisma remains on 6 and its schema validation, backend build and 22 PostgreSQL tests passed after these changes. See TESTING.md for final audit results.

## Final Local QA

- The 22-test PostgreSQL suite covers session revocation, credential throttling, CSRF/CORS, role isolation, append-only audit events, input validation, concurrent appointment/therapy reservations, and ownership checks. The Chrome journey additionally checks ordinary login/logout, expiration, and cross-role access through the browser origin.
- The browser reports contain route patterns and status codes for unexpected responses. Synthetic screen captures contain only test data. Do not collect browser recordings, tokens, request bodies, or screenshots from real patient sessions.
- The formerly reported Vite and Prisma CLI advisories were remediated locally. Keep development tooling loopback-only, re-run audit against the exact release lockfiles, and require independent security review.
- Before production use, require HTTPS, a fixed application origin, privately managed secrets, separate database roles, backup/restore verification, centralized rate limiting at the trusted ingress, privacy and retention policies, and independent security and accessibility review.

### Local management verification on 2026-11-28

- Demo fixtures create unique synthetic accounts, never overwrite existing credentials, and store generated credentials only in the ignored owner-restricted local file. No demo bypass exists in the API.
- Managed Prisma Studio binds only 127.0.0.1:5555. It has direct database privileges, so stop it after maintenance and do not publish it.
- Applied migration checksums match all nine source migrations; no migration is pending. Existing records were retained.
- A private local pg_dump was restored into a separately named database. Fifteen table counts, migration history and the audit mutation trigger were verified. Neither the source database nor its volume was reset.
- A bounded source scan checked private-key and API-key patterns without printing matched values. It does not replace an independent secret/security audit.
- Practitioner rescheduling requires a verified assigned doctor and the existing transaction/exclusion rules; it audits the action and notifies the patient. Admin lifecycle controls use the existing session-revoking API.

Email verification binds the purpose-specific digest to an active user ID and the current normalized email. Resending replaces the previous link. Link opening is read-only until explicit form submission. Confirmation persists only emailVerifiedAt. Login and current access remain available to existing accounts. Practitioner approval remains admin-controlled. Suspension revokes previously issued reset and verification links. Product policy on future email verification gates is open.

## Rehearsal evidence, 2026-12-04

The source and restored databases passed checks for separate schema ownership and API access. The API role can insert and read audit events. PostgreSQL denies audit edits and schema changes by that role. The audit trigger also blocked a mutation statement issued as the owner. The published TLS endpoint is loopback-only and uses a rehearsal CA.

The frontend install audit reported advisories for cross-spawn and glob on the rehearsal lockfile. They are build-tool dependencies and Caddy serves the compiled assets. Review and remediate the lockfile before a release build. Hosted CI, independent security review, a trusted ingress and certificate, production email delivery, backup operations and monitoring remain release gates.

## Account delivery and data minimization, 2026-12-04

Resend delivery is opt-in and validates its configuration at startup. The local file inbox remains available for development and tests. Production sends from a bounded transient queue after the public response, using HTTPS with a timeout and rejecting redirects. The provider status, response body and recipient are excluded from logs. Raw links are never persisted in the database. The practitioner booking directory no longer discloses account email addresses. Administrator practitioner management retains its role-scoped contact lookup.

Consent and notice requirements, legal bases, policy versions, withdrawal, retention and record deletion need decisions from responsible product and legal owners. Independent privacy, security and accessibility reviews remain release gates. The two noted frontend package advisories were resolved in the current lockfile.

### Suspension regression and recovery drill, 2026-12-04

The suspension check covers both outstanding account-link purposes and confirms another account keeps its valid link. The packaged API reports sanitized database unavailability while process liveness remains available. Readiness returned after the isolated PostgreSQL container restarted. The scheduled backup helper produced a private archive that restored into a distinct synthetic database with matching migration history and the append-only audit trigger.

## Product audit follow-up

Appointment lists return the counterpart display name only for the already authorized participant relationship. The response excludes counterpart contact details and sets Cache-Control to no-store. The backup helper can encrypt the published archive using the restore team's public certificate. Keep private keys out of the backup job and treat encrypted archives as sensitive.

### Patient signup account disclosure

Registration hashes the submitted password before checking address eligibility. New, existing and invitation-reserved addresses receive the same HTTP 202 body, with no account or profile values. Unavailable addresses cannot overwrite credentials or profiles. The account, patient profile and audit event are created in one transaction. Registration rejects client-supplied roles, and single-use elevated invitations remain the only public route into elevated onboarding. The data-use acknowledgment is distinct from any future consent policy.

### Portal calendar and operational metrics

The calendar uses the existing participant authorization on treatment plans. The profile greeting reads only the signed-in patient's own saved name. Additional operational counts require the existing administrator session and expose no appointment, patient, or treatment record details.

### Signed-in email verification codes

Code issue and redemption use the existing session and CSRF controls. The destination is the signed-in account email. Challenges expire in ten minutes and have five attempts and a one-minute resend cooldown. A purpose- and account-bound HMAC protects the stored code digest. Request and confirmation throttles also apply. The account row lock serializes issuance and redemption. Successful confirmation consumes both verification methods and changes only email ownership status. Password recovery and account suspension clear pending codes. Production delivery uses the configured provider and a required secret. Development pickup is a private, loopback-only email simulation.

### Showcase and private staging boundaries

Showcase mode starts the same loopback services and does not seed, reset or automatically sign into the database. The existing process ownership check still gates shutdown. Private staging remains pending an access perimeter for both frontend and API. The identified Neon project exists, and the connected Vercel and Render inventories showed no AyurSutra frontend project or API service. No staging secrets, deployment, or local data transfer were performed.

## Treatment instructions and daily activities
Only the verified doctor assigned to a writable plan can change phase instructions or assign an activity. The participating patient can record completion. Repeated completion preserves the original timestamp. Plan reads remain participant-scoped. Audit events contain actor and plan identifiers and omit clinical text.

## Care reminder boundaries

Personal engagement starts off. Clinical schedules require a verified assigned doctor, an existing plan source and patient category opt-in. Delivery rechecks the source and patient account. Completed or skipped activities and changes to plan restrictions cancel pending reminders. Self-scheduled hydration is suppressed when a recorded care restriction exists. The clinician remains responsible for assessing combined conditions before approving an activity. The app does not infer contraindications or generate clinical recommendations.

Patient-facing clinical notes are available inside the authenticated portal. External channel contracts accept a generic preview and opaque identifiers. The local preview adapter never contacts a provider. Approval of essential-message policy, external consent, retention and escalation is still open. Existing appointment and prescription inbox events continue under their existing behavior.

## AyurAI authorization and data flow

The patient-only question endpoint enforces session and existing Origin/CSRF protections. Every clinical query scopes the record to the authenticated patient. Model output is restricted to predefined topic identifiers and cannot select another patient, provide clinical prose, run queries or perform mutations. Clinical record reads are rendered as text. The API does not persist chat messages. Access to retrieved treatment plans uses the existing audit event without storing the question or clinical text. Optional Ollama requests use a fixed loopback address, bounded concurrency and a short timeout. Reminder and appointment changes remain in the existing authenticated confirmation workflows.
## AyurGyan editorial boundary

The patient API authenticates every request, returns only approved articles and derives bookmark and reading-state ownership from the session. The responses use private, no-store caching. Article text is rendered as plain text. References must be HTTPS and are never fetched by the API.

Admins save drafts. Clinical publication and withdrawal require an active, verified doctor explicitly listed in the backend environment. Publication checks the exact draft version and is committed with an append-only audit event. A reviewer must validate the underlying references, English and Hindi claims, evidence limitations and patient safety before approval. The library contains no seeded medical articles.

## SOS contact and location boundaries

Only the authenticated patient can read or write their own named contacts. The separate table holds at most three validated numbers and is outside general profile responses. Staging restricts table access to the existing application runtime role and keeps RLS enabled. The API receives no coordinates. Geolocation is held in memory until the dialog closes, and copying or device sharing requires a separate user confirmation.

## Date of birth and reminder boundaries

The birth date is stored as a calendar date. The patient may view and update it through their own profile. Requests for another patient’s profile are denied, and assigned doctors get age in years through their own visit and care queries. Age is calculated on read. Existing profiles without a date remain valid records. The migration has no backfill and has only been exercised locally.

Follow-up reminders are limited to confirmed consultations for the same practitioner and patient within the plan chronology. The worker rechecks eligibility before delivery. AyurAI handles explicit emergency phrases before provider calls or care-record lookups. It provides a local-emergency-service prompt and links India’s 112 dialer. [Emergency Response Support System](https://www.mha.gov.in/emergency-response-support-system-erss)

The frontend lockfile updates `minimatch` 11 to 11.0.25 and `postcss-selector-parser` to 6.1.6. Clean install, type checks, lint, build and both repository dependency audits passed. [Matcher advisory](https://github.com/advisories/GHSA-p9q2-3w37-w9wr), [selector parser advisory](https://github.com/advisories/GHSA-67xj-gfww-g738)

The booking API applies the profile and age hold before checking or reserving a slot. Existing patient access and emergency controls are independent of booking eligibility. A saved birth date is protected from self-service changes pending an approved correction process. Medical history expansion, guardian evidence collection, access and deletion policy remain pending approval. [Guardian and retention design](PATIENT_DATA_GOVERNANCE.md)

Automatic registration verification uses the existing hashed single-use link mechanism. Account creation and audit commit before mail is requested. Only the new account is eligible for the automatic attempt. Provider errors do not disclose account existence through the public endpoint. Allowlisted failure metadata excludes identities, content, tokens and provider response bodies.
