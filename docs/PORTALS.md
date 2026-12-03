# Portal boundaries
Patient: own appointments and records only. Doctor: verified practitioners and assigned patients only. Admin: account and verification operations, no default clinical record access. All authorization must be enforced server-side; frontend navigation is not a security boundary.

Scheduling must enforce positive intervals and prevent overlapping active bookings for both doctor and patient using PostgreSQL exclusion constraints in a migration. Schema indexes alone do not prevent conflicts.

Current implementation is a scaffold only: no authentication, clinical APIs, migrations or database connectivity yet. Do not deploy or use real patient data.
