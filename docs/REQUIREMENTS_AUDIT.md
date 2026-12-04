# Requirements reconciliation — 2026-11-28

Reviewed PROJECT_CONTEXT.md and ROADMAP.md against current source.

| Requirement | Current implementation and disposition |
| --- | --- |
| Patient, doctor and admin boundaries | Existing server role/assignment checks preserved; PostgreSQL tests cover denial and isolation |
| Authentication and elevated onboarding | Connected registration/login/invitation forms, sessions and revocation retained |
| Profiles, timezone, E.164 phone | Existing validated role-specific forms |
| Availability, capacity and races | Existing block windows and shared reservation exclusions; block windows satisfy recurring-or-block roadmap wording |
| Practitioner rescheduling | Gap found and implemented: verified assigned-doctor rescheduling with participant notification, audit and the existing transaction/capacity checks |
| Account lifecycle | Gap found and implemented: admin practitioner suspension/reactivation UI connects to the existing secure endpoints |
| Three-phase journey and clinical records | Existing plans, phase milestones, sessions, symptoms, observations, prescriptions and reminders preserved |
| Therapy ordering and intervals | Existing assigned-doctor phase/gap/capacity slot engine retained |
| Dashboard analytics | Real scoped counts and a count chart; no fictional trends or efficacy scores |
| Premium interface | Botanical landing, split authentication, role workspace/navigation, mobile bottom bar, native swipe, transitions and reduced-motion support |
| Languages and accessibility | New visible content has en/hi copy; representative axe/keyboard checks do not constitute full WCAG certification |
| Privacy controls | Data minimization, role isolation and session revocation exist. A separate consent/retention preference model needs product/legal policy before implementation |
| Synthetic demo | Unique privately stored credentials and isolated clearly marked fixtures, never overwriting existing accounts |
| Database management | Loopback Studio, exact volume/VHDX inventory, local dump/restore verification and handbook |
| Dependencies | Reviewed package updates and scoped overrides; installs reported zero vulnerabilities |
| CI and production | Local preparation and release review remain; no GitHub execution, deployment or independent certification claimed |
| Account recovery and external reminders | Password reset and email verification support local pickup and optional provider delivery. Medication reminders run in the portal. External reminder delivery remains a separate workflow. |

Externally delivered recovery/reminders, consent/retention policy, independent privacy/security/accessibility/translation reviews and deployment approval remain release gates. Do not label these complete based on visual work or synthetic tests.


## Workflow coverage, 2026-12-04

The frontend route inventory includes the public landing, portal, reset, email verification and unknown-route fallback. The backend inventory includes platform health, auth and invitations, admin, profiles/catalog, booking/availability, care, notifications and dashboard routes. The decorated controllers expose 59 routes, and CSRF issuance is also registered directly. The Prisma schema has 20 models with 11 applied migrations in the isolated rehearsal. Review evidence is grouped below.

| Surface | Coverage and finding |
| --- | --- |
| Landing and unknown routes | Portal links and section anchors, Hindi mobile landing, not-found recovery and keyboard checks. Native horizontal phase scrolling remains available. |
| Sign-in, reset and verify | Registration, role routing, sessions, logout and explicit email-link confirmation are exercised with synthetic accounts. Recovery and verification now share the portal visual language and announce errors without putting provider details in the UI. |
| Patient and doctor workspace | Doctor profile, availability, real slots, appointment actions, treatment records and inbox use live APIs. Repaired the pending-doctor welcome link, which previously targeted an unmounted appointments section. Portal section links now move keyboard focus. Patient directory results omit practitioner sign-in emails. |
| Admin workspace | Credential approval and account status transitions, operational summaries, invitation, audit and catalog boundaries are covered by browser or PostgreSQL integration tests. |
| Persistence, readiness and recovery | Fresh migrations, concurrency, isolation, append-only audit behavior, private archive creation and the existing isolated restore drill. Process liveness and database readiness have separate probes. |

Automated coverage samples important workflows and accessibility states. It does not exhaust every individual control, input combination, device, or assistive technology. Product and legal owners still need to establish when consent or notice acknowledgments are required, which policy version to record, withdrawal and export workflows, and retention/deletion rules. Account email ownership and doctor credential approval are independent of those decisions.

## Product design and workflow audit

The starting point was the running Windows preview at localhost:8080. Chrome opened Landing, Portal, Reset Password, Verify Email and the unknown-route fallback, then authenticated each existing synthetic role. Every desktop sidebar target resolved for the patient, practitioner and administrator. The review also traced the existing Nest controllers and Prisma models for the workflows below.

| Surface | Observed gap | Change and verification |
| --- | --- | --- |
| Public site and auth | Botanical identity was established, with limited visual distinction between public and authenticated spaces. Auth conflicts could surface HTTP status text. | Added responsive local WebP artwork, a stronger sign-in surface and bilingual registration/invitation recovery copy. Reset and verification remain connected to the existing account APIs. |
| Patient dashboard | Large welcome surface made common care actions less direct. Numbered bars required looking up labels in separate cards. | Added shortcuts to booking, treatment and records, and profile. Compact labeled bars use the same PostgreSQL counts as the metric cards and keep the card list available to screen readers. |
| Practitioner dashboard | Availability and treatment tools were below the fold. Pending practitioners must await administrator approval. | Added direct availability and treatment links for approved clinicians and profile/account shortcuts while approval is pending. |
| Administrator dashboard | Invitations and audit tools had no direct links. | Added shortcuts for invitations and audit. Existing role restrictions, approval, suspension and catalog APIs remain in place. |
| Consultations | Visit cards showed a time and state with weak distinction between history and planned care. The clinical appointment picker relied on an ID. | Added role-scoped counterpart display names, a labeled state and filters for all visits, upcoming care and history. Verified both participant views without exposing either profile object or contact data. |
| Therapy, treatment and records | Loading and no-configured-therapy states were difficult to distinguish. | Added loading and empty states and configuration retry. Preserved live therapy slot search, schedule conflict checks, milestones, symptom submission, observations and prescription forms. |
| Notifications and profile | Loading and empty states used inconsistent presentation. | Added shared loading feedback, notification empty state and accessible profile save errors. Owner checks and existing reminder behavior remain in place. |
| Production preparation | Existing HTTPS rehearsal, CI, Resend support, structured logs and restore check needed an encrypted off-device handoff. | Verified certificate-based CMS archive encryption, private-key decryption and restore to a separate synthetic database. Documented operator configuration and options for consent/retention design. |

Current limits include the bounded appointment and admin list sizes, in-app reminder delivery, provider credentials, hosted CI, legal policy, and independent device, accessibility and security reviews. This audit covers the active flows and code inventory. It does not claim every possible control state, deployment or integration combination was exercised.

Patient signup now creates the full name in the patient profile in the same transaction as the account. Public responses have the same status and body for new, duplicate and reserved addresses. The form exposes inline validation, password confirmation and an account-data notice acknowledgment. Clinical or legal consent workflows remain separate release decisions.

### Calendar and operational follow-up

Patient and verified practitioner sessions can now be browsed by local date across treatment plans, while the underlying plan and phase controls retain their existing actions. The admin overview includes aggregate consultation and patient volumes. Item-level appointment oversight, patient lifecycle controls, treatment-plan amendments and a unified resource calendar remain separate from this implementation.

## Resumption checklist, 2026-12-05

| State | Scope |
| --- | --- |
| Implemented and previously verified | Password login and recovery, email link and signed-in code verification, invitations, staff approval and suspension, session revocation, appointments, three-phase plans, therapy scheduling, symptoms, clinical notes, prescriptions, in-app notifications, and role-based dashboards. |
| Partial | Patient profile and signup, participant and operational calendars, medication reminders, bilingual accessibility, clinician and administrator workflows, and local Windows readiness and recovery. |
| Missing | OIDC and explicit linking, email OTP login, SMS verification, enforced privileged MFA, resumable onboarding and guardian handling, clinician-approved My Daily Care and adherence, persistent multichannel jobs, Ayurveda assessment and journals, AyurQuest, AyurAI, assisted care, and expanded emergency workflows. |
| Reproduced or logged failure | Historical Windows startup readiness timeout, and hosted Chromium registration contrast failure. A fresh local readiness check succeeded before changes. |
| External dependencies | Approved Google and SMS configuration for live testing, approved clinical content, guardian/consent/retention decisions, speech and AI data processing decisions, and access-controlled Render/Vercel staging configuration. |
