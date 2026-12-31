# AyurSutra requirements audit

The audit covers the local checkout based on deployed release `e43ac19`. Status describes the local candidate. Automated verification uses synthetic records and isolated PostgreSQL.

| Area | Requirement | Status and evidence |
| --- | --- | --- |
| Patient | Appointment booking, cancellation and rescheduling | **Implemented.** Appointment routes and their UI use authenticated participants and real slots. PostgreSQL regression tests exercise concurrent booking, ownership, cancellation and rescheduling. Consultations with a treatment plan preserve the existing rescheduling safeguard. |
| Patient | Treatment plans, therapy calendar and progress | **Implemented.** Phase instructions, sessions, milestones and activity outcomes come from the care API. PostgreSQL tests cover plan visibility, session conflicts, phase sequencing and progress updates. |
| Patient | Profile, mandatory birth date, age and phone | **Implemented for profile completion and new booking.** The API requires a saved name, time zone and valid date of birth for a new consultation. The migration leaves past records nullable. Incomplete profiles retain access. Minors are held from new online bookings while the guardian workflow awaits approval. Phone is optional and normalized to an international number. |
| Patient | Medical history and records | **Partial.** Own symptoms, clinician notes, prescriptions and prior treatment plans are displayed. There is no structured intake for prior conditions, allergies or surgery. |
| Patient | Medicine, water, yoga and condition-specific reminders | **Implemented for clinician-directed reminders.** A verified, assigned clinician must enter the condition reminder instructions. The patient opts in and the worker rechecks eligibility. Yoga and Pranayama reminders can reference clinician-assigned activities. A clinical protocol catalog and guided exercises remain outside this implementation. |
| Patient | Notifications | **Implemented for the portal inbox.** Inbox, read state, clinician reminder text, cancellation and periodic refresh use the API. SMS, push and care-reminder email remain inactive. Account mail is a separate flow. |
| Patient | SOS | **Implemented for device handoff.** India’s 112 link, patient-managed contacts and consent-based location sharing exist. Local browser tests use device API simulations. |
| Patient | Wellness and breathing exercises | **Partial.** Mood and hydration persist, with a restriction guard. Assigned yoga, Pranayama, diet and daily routine activities support completion and skipping. A guided breathing exercise player is missing. |
| Doctor | Patient and appointment management | **Partial.** The doctor handles own visits and associated care records. A separate searchable patient panel and a consolidated history across visits are missing. |
| Doctor | Patient age and records | **Implemented for assigned visits and plans.** APIs return derived age in doctor views. The original birth date stays in the patient’s own profile response. The doctor sees treatment history, symptoms and prescriptions scoped to assigned visits. |
| Doctor | Treatment planning and scheduling | **Implemented for creating plans, renaming them, and editing instructions and restrictions.** Planned therapy, phase order, bookings and progress have persistence and role checks. Clinical notes and prescriptions remain append-only in the portal. |
| Doctor | Prescriptions and follow-ups | **Partial.** The doctor can record prescriptions, and can now attach a follow-up reminder to a confirmed consultation for the same patient and practitioner. A dedicated follow-up worklist and prescription amendment or withdrawal workflow are missing. |
| Admin | Invitations, approval and account management | **Implemented.** Admin-only issuance, doctor approval, display-name editing, audited reset requests and activation/suspension are backed by APIs. Suspension revokes sessions. Account administration excludes clinical records. Live invitation email delivery is outside this audit. |
| Admin | RBAC and audit | **Implemented in the application.** Integration tests cover role and ownership denial, immutable audit operations at the application boundary, and recorded clinical/account changes. Production database grants were outside this audit. |
| AyurAI | Floating chat, languages, context and states | **Implemented for saved-record mode.** The drawer requests authenticated access and answers from the backend. English and Hindi, topic follow-ups, record citations, loading and retry are present. Staging access is limited to enrolled synthetic patients. |
| AyurAI | Medical boundaries and emergency escalation | **Partial.** Explicit urgent phrases route to localized emergency guidance before model or record lookup. The app can open the India 112 dialer. Broader clinical triage and comprehensively reviewed multilingual emergency coverage are missing. |
| UI | Responsive design, alignment and accessible controls | **Implemented with bounded automated coverage.** The local Chrome suite checks role dashboards, keyboard focus, basic accessibility and width. Physical-device and assistive-technology review remain open. |
| UI | English and Hindi localization | **Partial.** Core account and care controls are bilingual and the audit fixed untranslated fallbacks and appointment time formatting. Clinician-entered text is preserved as entered. A complete screen-by-screen clinical language review remains open. |
| UI | Loading, empty, success, error and interaction states | **Partial.** Core screens cover these states. Home keeps successfully loaded cards available on a partial API failure. Content and state coverage varies by screen. |
| Backend | Frontend integration, consistency and validation | **Implemented for the audited workflows, with pending release review.** Checks cover Prisma schema, migration history, request validation, RBAC and data isolation locally. A lightweight home endpoint response omits reminder history. Full role-screen cold-load profiling and an independent security review remain open. |

## Decisions before expanded use

- Confirm jurisdiction-specific guardian authorization, proofing, reviewer roles, age and correction policies. The candidate holds new bookings for profiles missing a date of birth and for minors awaiting review. Phone remains optional.
- Age is displayed in completed years in the patient’s time zone. For a 29 February birth, the display increments on 1 March in non-leap years. It is not used for legal or clinical eligibility.
- Agree on what belongs in structured patient history, who can view it across clinics, how corrections are recorded and how long it is retained.
- Obtain clinician approval for condition-specific reminders, guided breathing and any broader safety routing. Approve a source and review owner for clinical English and Hindi copy.
- Confirm the deployment order for the additive birth-date migration, API and frontend before releasing. Approve separately any external notification channel, wider AyurAI access, or replacement credentials.

See [patient data governance](PATIENT_DATA_GOVERNANCE.md) for the guardian design, medical data requirements, compatibility and rollback plan.

## Files changed for this audit

- Data and API. `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261231000100_patient_date_of_birth/migration.sql`, `backend/src/domain/{patient-age,profiles,domain.dto}.ts`, `backend/src/appointments/appointments.ts`, `backend/src/care/care.ts`, `backend/src/notifications/{care-reminders,care-worker,notifications}.ts`, and `backend/src/ayurai/ayurai.ts`.
- Portal. `frontend/src/components/{ProfileEditor,PatientOverview,TreatmentJourney,NotificationInbox,AyurAi}.tsx`, `frontend/src/pages/{Appointments,Management,Portal}.tsx`, and `frontend/src/lib/workflow-copy.ts`.
- Dependencies and checks. `frontend/package.json`, `frontend/package-lock.json`, `backend/test/baseline.test.cjs`, and `frontend/test/{portal.e2e,rehearsal}.mjs`.
- Evidence. `REQUIREMENTS_AUDIT.md`, `PROGRESS.md`, `SECURITY.md`, and `TESTING.md`.
