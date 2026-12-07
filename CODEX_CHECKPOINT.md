# AyurAI checkpoint

Backend milestone: 76354c9. Patient chat reads session-scoped records, cites their IDs and hands changes off to existing confirmation forms. Prescription course dates are optional.

Verified on the final frontend bundle: installed Chrome displayed the synthetic prescription and its citation, then opened both confirmation workflows. Both targeted backend tests passed. Prisma validated the schema and reported all 17 migrations current in development and test. Frontend type checking, zero-warning lint and the production build passed.

Next release gate: independent clinical and Hindi-language review of the educational entries. Live Ollama inference remains unverified and optional.
