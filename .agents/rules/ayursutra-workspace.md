# AyurSutra 2.0 Workspace Rules

These rules apply to the AyurSutra 2.0 master codebase (`AyurSutra-2.0/`).

- Always read `AGENTS.md`, `PROJECT_CONTEXT.md`, `ROADMAP.md`, `PROGRESS.md`, `SECURITY.md`, and `TESTING.md` in `AyurSutra-2.0/` at the start of work, and keep `PROGRESS.md` and `TESTING.md` updated.
- Never create duplicate or nested applications; continue modifying `AyurSutra-2.0/`.
- Preserve `database/original-mysql.sql` and `docs/reference/` as historical references.
- Never fabricate clinical diagnoses, recovery percentages, fake appointment confirmations, fake dashboard statistics, or fake emergency dispatch confirmations.
- Enforce all authentication, RBAC, ownership, and scheduling conflict checks server-side and in PostgreSQL (`EXCLUDE USING gist` + transactions).
- Never claim tests pass or a feature is complete until dependencies are installed, compilation/build succeeds, and automated tests pass after the final edit.
- Never hardcode or commit credentials or real patient data.
