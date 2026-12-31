# Patient booking and data governance

## Booking and guardian review

Self-service booking requires a saved name, valid calendar date of birth and profile time zone. Phone remains optional and uses the existing international format. Incomplete and minor profiles can sign in, see their dashboard, use SOS, and manage existing appointments under their existing permissions. The new booking check applies to creating a consultation. The application currently applies a conservative under-18 hold using UTC for the booking decision. Display age uses the patient's saved time zone. The hold is an operational rule and cannot establish legal status. A self-reported birth date is not proof of age. Once recorded, the patient cannot change it to bypass the hold. Take correction requests through a clinic review, with identity verification and an audited, narrowly authorized correction procedure approved before enabling a correction tool.

### Proposed guardian workflow

Enablement requires approval of the proofing and consent process.

1. The clinic opens a case after an age hold, records the applicable jurisdiction and verifies the adult's identity and legal authority through an approved process. Keep proof requests out of email and chat. Record the outcome and approved reference. Collect identity documents only if policy and necessity justify them.
2. Use a separate verified guardian identity and a short-lived, single-use claim. Present the versioned notice and the scope of authority, purposes, who can see the data, withdrawal process, and expiry in accessible language. Require an affirmative signature or equivalent approved verifiable action tied to the verified guardian, the specific patient, the version, scope and timestamp.
3. An authorized reviewer confirms evidence, authority and scope. Use explicit states such as pending, rejected, approved, expired and revoked. Audit state changes and link them to the reviewed consent record. Apply booking eligibility server-side only while a relevant approval is current. Account opt-ins and registration acknowledgements cannot satisfy this gate.
4. Provide revocation and dispute channels, delegated-authority expiry, re-verification when authority changes, and a transition when the patient reaches the applicable age. Withdrawal blocks future processing that depends on consent. Route existing appointments and legally required records to the clinic for review. Preserve emergency-help access.

Approve jurisdiction, applicable age and authority rules, proofing provider/process, consent wording and evidence, authorized reviewer roles, correction procedures and retention before enabling this workflow. For India, have the responsible legal and privacy owners review the applicable law, implementing rules and effective dates. [Digital Personal Data Protection Act, 2023](https://www.meity.gov.in/static/uploads/2024/02/Digital-Personal-Data-Protection-Act-2023.pdf)

## Medical history and retention

Structured intake remains disabled. Existing care history includes plan-bound symptoms, notes and prescriptions. Patients see their own data, verified practitioners see records for their assigned visits and plans, and administrators manage accounts and audit metadata. Preserve these boundaries in any new endpoint. Do not generalize historic assignment into cross-clinic patient search. Audit authorized clinical reads and corrections without logging the data itself. No browser storage, public exports or hosted AI transfer of records is added.

Before expanding collection, assign an owner and approve a schedule by data family. Include clinical notes and prescriptions, birth dates and contact information, consent evidence, reminders, security audits, temporary links, logs, exports and backups. The policy must cover the following decisions.

- Purpose, approved fields and access roles, trigger dates and retention period for each record type. Set legal hold, clinical continuity and correction exceptions, with reasons and periodic review.
- A verified request process for access, correction, withdrawal and deletion. Record the authorized reviewer, scope and outcome, and use the minimum identifiers needed for the audit trail.
- How deletion affects PostgreSQL, cached or derived data, third-party systems and backups. Establish backup expiry and restoration controls so a restore cannot silently reactivate deleted data. Test those controls with synthetic records.
- Enforce the approved schedule with narrowly scoped deletion, dry-run counts, immutable audit metadata, and failure monitoring. Avoid cascading deletes until dependencies and obligations have been checked.

No retention durations are assumed here and no deletion process is enabled.

## Date-of-birth migration and recovery

- Migration `20261231000100_patient_date_of_birth` adds a nullable PostgreSQL `DATE` column with no default or backfill. Existing records and migrations are preserved. Legacy accounts become incomplete for new bookings until they save a date. No existing visit is cancelled or reclassified by the migration.
- Before a release, confirm an encrypted verified recovery copy, the current migration status and existing runtime permissions. Rehearse on an isolated restore with old profile rows and verify that the old app still reads and updates its existing fields after the DDL. Use the migration operator role, a bounded lock wait and the approved release window. Apply the additive migration before rolling the new backend and frontend together. Verify database readiness and use synthetic legacy, adult and minor accounts to check profile and booking behavior.
- If application rollback is needed, redeploy the last compatible API and frontend together and leave the nullable column and migration record in place. This preserves saved dates. That rollback also removes the new online booking gate, so obtain operator approval before restoring that traffic or keep new booking unavailable through an approved operational control. A failed migration requires diagnosis and Prisma history reconciliation by the migration owner. Never edit an applied migration or drop the date column as part of rollback. Recover individual data from the approved backup if necessary, without overwriting unrelated production changes.

## Clinical and emergency boundaries

Condition reminders require patient opt-in and instructions entered by the assigned, verified clinician on an eligible plan. The worker checks eligibility again before placing a message in the authenticated inbox. The application does not generate a condition protocol. Keep unreviewed clinical recommendations and guided breathing instructions disabled. SOS opens the phone dialer, supports patient-owned contacts, and only shares approximate coordinates through device actions with confirmation. It does not contact emergency services or a clinic itself.
