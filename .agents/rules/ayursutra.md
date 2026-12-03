# AyurSutra 2.0 Workspace Rules

These workspace rules apply to all work inside `AyurSutra-2.0/`:

1. **Context Recovery**: Before making code changes, read `AGENTS.md`, `PROJECT_CONTEXT.md`, `ROADMAP.md`, `PROGRESS.md`, `SECURITY.md`, and `TESTING.md`.
2. **Single Master Codebase**: Modify only the existing `AyurSutra-2.0/` codebase (`frontend/`, `backend/`, `database/`, `docs/`, `tests/`). Never create duplicate apps or restart from scratch.
3. **Architecture**: Keep the Node.js + NestJS + TypeScript + PostgreSQL + Prisma modular monolith and React + Vite + Tailwind + Shadcn UI frontend. Never re-introduce Supabase client persistence.
4. **Honesty & Verification**: Never claim code compiles, migrations work, or tests pass unless you executed them after your final edit and observed the output. Clearly separate implemented code from verified behavior.
5. **Security & Clinical Safety**:
   - Enforce authentication, role checks (`PATIENT`, `DOCTOR`, `ADMIN`), and resource ownership server-side.
   - Admins must never receive unrestricted default access to private patient medical records.
   - Protect scheduling against double-booking using PostgreSQL transactions and database exclusion/check constraints.
   - Never fabricate patient data, diagnoses, clinical outcomes, dashboard stats, or fake emergency dispatch alerts.
   - Never commit `.env` files, hardcode secrets, or log credentials/PHI.
6. **Definition of Done**: Update `PROGRESS.md` and `TESTING.md` after every verified milestone.
