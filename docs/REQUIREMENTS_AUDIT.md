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
| Account recovery and external reminders | No email/SMS provider or password-recovery policy is configured. Unsupported phone/biometric controls were not copied from the reference |

Externally delivered recovery/reminders, consent/retention policy, independent privacy/security/accessibility/translation reviews and deployment approval remain release gates. Do not label these complete based on visual work or synthetic tests.

