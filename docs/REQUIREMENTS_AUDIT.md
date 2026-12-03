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
