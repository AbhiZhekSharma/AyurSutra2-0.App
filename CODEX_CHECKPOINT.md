# AyurAI checkpoint

Backend milestone: 76354c9. Patient chat reads session-scoped records, cites their IDs and hands changes off to existing confirmation forms. Prescription course dates are optional.

Verified on the final frontend bundle: installed Chrome displayed the synthetic prescription and its citation, then opened both confirmation workflows. Both targeted backend tests passed. Prisma validated the schema and reported all 17 migrations current in development and test. Frontend type checking, zero-warning lint and the production build passed.

Next release gate: independent clinical and Hindi-language review of the educational entries. Live Ollama inference remains unverified and optional.

## Mobile patient UX milestone 01

Installed Chrome baseline captures at 1440, 768 and 390 CSS pixels exposed five problems. Aggregate counts hid the next appointment, daily care sat inside reminder settings, records lacked a distinct destination, the tablet sidebar compressed content, and mobile labels and the metrics carousel were crowded.

The patient home now shows today's care first, then the next appointment, milestone progress and records. The four primary destinations are Home, My Care, Records and Profile. Notifications open from the header. The floating AyurAI panel uses the existing assistant and confirmation links. The backend, API contracts and database schema are outside this milestone.

Verification passed with installed Chrome and synthetic records at 390, 768 and 1440 CSS pixels. At each width the four cards had equal widths and the page fit the viewport. All primary navigation targets were at least 44 by 44 CSS pixels. The full portal suite passed, including account email verification from Profile, booking, reminders, medical records, cited chat answers and both confirmation handoffs. Keyboard tests covered navigation, opening and dismissing chat, and restoring focus. Automated accessibility checks reported no violations. Frontend build, TypeScript and zero-warning lint passed.

Before screenshots are in frontend/test-results/79368975-e55a-4b4e-b8ee-a5ee497c43fd. After screenshots and the mobile chat capture are in frontend/test-results/f52eaef8-66be-4ac5-a430-1bffbcf01c67. These local fixtures are ignored by Git. Physical-device keyboard behavior and manual screen-reader testing were outside this browser run.

## Stitch Patient Home integration

Used the six Patient Home exports in design-reference/stitch_ayursutra_patient_home_screen. The React home now uses the Stitch ivory and forest palette, locally bundled Inter, a personalized greeting, a data-driven Your Next Step card, care and visit rows, and a milestone progress card. The next step routes to profile setup, scheduled therapy, pending daily care or the appointment workflow according to saved data. The four-tab navigation, notifications and the existing floating AyurAI chat remain available.

Frontend build, TypeScript and zero-warning lint passed. Installed Chrome passed the portal suite on the final bundle, including 390, 768 and 1440 CSS pixel alignment, no horizontal page overflow, 44-pixel navigation targets, automated accessibility checks, new and incomplete-profile states, patients in treatment, and the existing booking, records, reminder and chat workflows. Captures are in frontend/test-results/c56ada28-b0ea-4809-b68c-b6141a9317d0. A manual screen-reader and physical-device pass is still pending.

## AyurAI conversation upgrade

The previous assistant used keyword rules, authorized record queries and an optional Ollama vocabulary classifier. The upgraded assistant adds a separate, opt-in Ollama conversation router. The tested HTTP contract targets a locally installed Qwen2.5 7B model. Ollama receives the current user-entered question, language and previous topic only. It returns a validated intent and language. Names, saved records, citations, response text and confirmation links are handled by the protected AyurSutra endpoint. The app displays limited-mode and unavailable messages when appropriate.

To enable live inference, install Ollama with qwen2.5:7b, bind it to 127.0.0.1:11434 and set OLLAMA_NO_CLOUD=1 in the Ollama environment. Set AYURAI_CONVERSATION_PROVIDER=ollama and AYURAI_CONVERSATION_MODEL=qwen2.5:7b in the backend environment and restart. The API and Ollama must share loopback. The adapter tests exercised request encoding, output validation and an unavailable provider using synthetic responses. This machine had no Ollama executable, so live weights and multilingual accuracy remain unverified. Provider references are https://docs.ollama.com/capabilities/structured-outputs and https://docs.ollama.com/faq.

The current chat keeps up to 50 turns in patient-scoped React memory and clears them on reload, logout or explicit reset. For durable history, a future migration could add ChatConversation with patientId and timestamps, and ChatMessage with conversationId, an ordered sequence, role, text, source references and sentAt. Durable storage would require an approved retention and deletion policy, patient-scoped authorization on every read, and a decision about encrypting message content. This milestone uses no browser storage or new database tables.

Verification passed for three targeted API and adapter tests. They covered greetings, Hindi and Hinglish, multi-turn appointment and medication queries, no-record replies, patient isolation, safe confirmation links and provider failure. The backend compile, frontend TypeScript, build and zero-warning lint passed. Chrome passed the full portal suite with the chat at 390 and 1440 pixels. It verified Enter, Shift+Enter, typing, failure and retry, cited records, context and both confirmation workflows. Screenshots are in frontend/test-results/2d6d5285-8311-435c-aaf3-84f2c12957a9.

## Hosted AyurAI MVP

The existing patient-only ask endpoint now supports an opt-in OpenAI Responses API adapter. Set OPENAI_API_KEY only in the backend environment, keep AYURAI_MODEL=gpt-5.4-mini, and set AYURAI_SYNTHETIC_PATIENT_IDS to the comma-separated IDs of explicitly selected synthetic accounts using @example.test addresses. Set AYURAI_LIVE_ENABLED=true only in an isolated non-production environment. It defaults to false. The published GPT-5.4 mini snapshot is also accepted.

Only exact supported greetings and educational questions are eligible. The server converts them to public intent and language codes, with at most one previous public educational topic. Requests contain no patient names, IDs, email, free text, records, prescription data or full transcript. The model can select an approved reply style or a follow-up prompt. The API constructs the actual reply locally and preserves existing record citations and confirmation links. The hosted adapter uses store:false to disable retrievable response storage. OpenAI retains data according to its applicable controls, which may include abuse-monitoring logs.

Each provider request uses an eight-second timeout, a 2 KiB ASCII request body cap, a 96-token output cap, and strict structured output. The local pilot allows four requests per patient and twenty per process per minute. Logs contain model, outcome, duration, usage and an estimated standard-rate USD cost based on reported tokens. They exclude identifiers, key material, prompts and reply content. The client marks successful hosted demo replies and reports provider availability through the existing chat.

The development environment has no OpenAI API key configured. Verification uses a controlled Responses API transport with synthetic accounts. Actual hosted inference remains pending a credentialed smoke test. Official contract, pricing and retention references are https://developers.openai.com/api/reference/resources/responses/methods/create, https://developers.openai.com/api/docs/models/gpt-5.4-mini and https://developers.openai.com/api/docs/guides/your-data.

Five targeted API and adapter tests passed on isolated PostgreSQL. They covered English and Hindi greetings, Hinglish follow-ups, the production and account gates, outbound payload inspection with a saved synthetic prescription, cited local results, cross-patient denial, rejected provider credentials, timeout, malformed responses and rate caps. Backend compile, frontend TypeScript, production build, zero-warning lint and the source secret-pattern scan passed.

## Hosted configuration and patient profile save

Hosted verification used synthetic accounts in the isolated test database and an intercepted OpenAI request. The allowlist and environment gates rejected ineligible accounts. A synthetic prescription returned a local citation, and the intercepted hosted payload contained only approved public codes. OPENAI_API_KEY was absent from the process and backend environment file. Live inference was not exercised.

To run a live smoke test, use an isolated development database with a dedicated @example.test patient and synthetic records. In backend/.env set OPENAI_API_KEY privately, AYURAI_MODEL=gpt-5.4-mini, AYURAI_SYNTHETIC_PATIENT_IDS to the patient user UUID, and AYURAI_LIVE_ENABLED=true. Restart the backend, sign in as that synthetic patient, and ask “Hi” or “What is Ayurveda?”. Confirm the Hosted demo reply status and the server's ayurai_openai event with outcome ok. Keep production and real-patient sessions outside the hosted pilot.

The profile page showed the UI message mapped from HTTP 400. The original phone field was redacted in the browser, so the exact submitted value was not inspected. The API reproduced that error with a synthetic formatted international number. Patient profile validation now strips presentation separators before checking the existing international format. The browser field accepts the complete formatted input. Missing country codes remain invalid and an invalid save leaves the previous phone intact. No data migration was needed.

Before the fix, the formatted-phone regression returned 400. After the fix, all three targeted profile and hosted-gate tests passed. The Chrome portal suite verified that a synthetic profile submitted the formatted number and displayed the canonical value after reload. Backend compile, frontend TypeScript, lint and build passed.

## UX-02 patient experience checkpoint

Patient Home now uses the saved profile time zone for a minute-aligned clock, time-of-day greeting, daily positive message and upcoming visit times. The appointment countdown uses a confirmed visit within the next day. Today's care uses the patient profile date. The Stitch layout, four patient tabs and floating AyurAI remain in place. Profile links to the existing reminder and quiet-hour settings. Emergency Help uses the existing guidance component and has no dispatch function.

Signup language selection is available before account creation. Profile Preferences updates the UI immediately and stores the patient's choice separately from reminder language. Migration 20261208000100_patient_ui_language adds a nullable constrained User.uiLanguage column. It was applied to the development and isolated test databases. Existing accounts retain their previous device-language behavior until their account preference is saved.

Still open inside UX-02: dismissible profile nudges, bedtime scheduling, full patient translation review, and additional health and emergency settings. The current application has no mood or water-intake persistence. A minimal design would add a patient-owned wellness check-in per local day and append-only hydration entries with volume and timestamp. Any hydration target needs a clinician-approved source and must honor restrictions. Existing hydration reminders, consent, quiet hours, snooze and cancellation continue through the existing scheduler.

Verified in installed Chrome with synthetic accounts at 390, 768 and 1440 CSS pixels. The suite checked all four greetings, automatic noon transition, daily thought rotation, saved time zone, English registration, Hindi signup rendering and switching, Hindi restoration on a fresh sign-in, profile save/reload, Emergency Help and existing booking, reminders, records and AyurAI workflows. Card alignment, page width, keyboard navigation and the automated accessibility checks passed. Three targeted PostgreSQL tests passed. Backend build, frontend type check, build and zero-warning lint passed. Captures are in frontend/test-results/5c091d49-8cdc-4c3a-b0df-a3de01f3cb4a. The local launcher reported readiness on port 8080.

## UX-02 mood and hydration persistence

Migration 20261208000200_patient_wellness_logs adds one mood per patient-local day and append-only water entries keyed by patient and request UUID. It applied to development and isolated test databases. The app uses the saved profile time zone and falls back to UTC when no profile exists. The patient-only wellness endpoints derive ownership from the session. Saving another mood updates today's check-in. Replaying an identical hydration request returns the saved entry, and reusing its key with a different amount returns 409.

Patient Home renders today's saved mood and water amount, plus up to seven days of saved history. There are no invented targets or trend data. The portal offers an optional skip for the current check-in. Given the existing free-text restriction field, the hydration API conservatively pauses new entries whenever a care-plan restriction is recorded, in line with the reminder scheduler. Previously logged water remains visible. A structured fluid limit would require an explicit clinician-approved data model. The hydration input limit is a validation bound, independent of clinical targets.

Two targeted PostgreSQL tests passed, covering saved mood, retry and concurrent hydration deduplication, ID scoping, input rejection and existing clinician restrictions. Chrome passed the portal suite and verified save, reload, fresh sign-in, displayed history, restriction messaging and the Hindi label. The 390, 768 and 1440 pixel viewport checks and automated accessibility scan passed. Backend build, frontend type check, build, lint and Prisma validation passed. The local launcher reported readiness on port 8080. Bedtime and settings work remains outside this checkpoint.

## UX-03 patient portal visual refinement

The requested AI Studio zip was available as Downloads/untitled.zip. Used the home, sidebar, bottom tabs, chat, notifications and SOS components as visual references. The patient portal now uses a lighter ivory sidebar, clearer active tabs, a highlighted Today’s Care card, unified header actions and refined AyurAI presentation. Existing portal and chat data flows are used.

SOS is available from the patient header. The India call action uses tel:112 and remains visible if an optional location lookup fails. Looking up location requires an explicit confirmation. The coordinates are shown only in the current dialog and cleared on close. The dialog gives manual address or landmark guidance for denied, unavailable and timed-out location requests. It does not dispatch clinic alerts. The current checkout has no saved emergency-contact model or alert-delivery endpoint. Police, fire and medical emergency number reference: https://www.mha.gov.in/emergency-response-support-system-erss.

Before screenshots: frontend/test-results/89ed6f10-7a8e-436c-a9f0-f80512a6fd03.

After screenshots: frontend/test-results/06faa6b9-80e2-4d9c-a431-945fdb8d3c1b. Installed Chrome passed at 390, 768 and 1440 CSS pixels. Tests checked the direct 112 link without placing a call, cancel and confirmation for location, simulated location success and failure, Escape and focus restoration, four-tab navigation, no horizontal overflow, and separate SOS, chat and mobile navigation positions. Mood and hydration persistence, existing role boundaries, records and AyurAI citations passed. The SOS accessible-name issue found on the first run was fixed. The final automated accessibility scan, frontend type check, build and zero-warning lint passed.

## UX-03 acceptance verification

Installed Chrome passed the focused patient acceptance run against isolated PostgreSQL with two synthetic accounts, one new and one in active treatment. Both passed at 390, 768 and 1440 CSS pixels. Checks covered keyboard navigation, active tabs, saved-name greetings and clock, saved appointments and care activity, Panchakarma progress, empty states, profile and wellness persistence after reload, and no horizontal scrolling. The SOS dialog exposed the 112 dialing link and explained that the app does not dispatch alerts. The test inspected the link without placing a call. SOS and AyurAI restored focus after Escape. Floating controls stayed clear of each other.

Two defects were corrected. At 390px the AyurAI launcher could obscure the right-aligned appointment status. The narrow appointment row now places status below the visit details on the left. AyurAI also cited therapy reservations in its upcoming consultation answer. The appointment lookup now follows the same consultation filter as the portal, and the active patient test checks the exact appointment citation.

The targeted PostgreSQL AyurAI regression failed before the query fix and passed afterward. Backend and frontend builds and frontend lint passed. Run the focused browser checks from frontend with `$env:PATIENT_UX_CAPTURE = 'ux03-acceptance'; npm.cmd run test:e2e`. Six synthetic screenshots and an empty sanitized browser diagnostics file were saved under `frontend/test-results/6344305a-d239-43f6-80ed-b371cf7a7262`. Earlier broader browser runs encountered a doctor-side `GET /api/v1/care` 500 after treatment plan creation. The doctor workflow remains outside this acceptance result. Physical-device dialing and manual assistive technology were outside this run.

## Doctor care list regression

A controlled PostgreSQL delay reproduced the doctor-side HTTP 500 after creating a synthetic treatment plan. Prisma returned `P2028` from `treatmentPlan.findMany` when the interactive transaction expired. The earlier browser logs recorded only a generic 500. The care list now runs its scoped read directly and waits for the access audit insert before returning records. Clinical write transactions and database schema are unchanged.

The delayed-read regression failed before the fix and passed afterward. It checks the assigned doctor's new plan, the corresponding access audit row and an empty result for an unrelated doctor. The targeted PostgreSQL suite passed four tests covering the delayed read, participant access and clinical workflows, therapy scheduling, and AyurAI record access. The backend TypeScript build passed.

## Vercel frontend lockfile

npm 11.7.0 reproduced the Vercel install error for missing `postcss-selector-parser@6.1.5`. Regenerating the frontend lockfile with that npm version moved the parser used by `postcss-nested` to its nested path at 6.1.5. The package manifest and unrelated dependency entries were unchanged.

On Windows with Node 20.19.5, a clean npm 11.7.0 install, the Vite production build, the frontend TypeScript check and ESLint with zero warnings all passed.

## Cloud staging

The existing Vercel domain returned HTTP 200 at the landing page and HTTP 404 on a direct visit to `/portal`. The Render database health URL returned HTTP 502. Render was linked to `main` with auto-deploy on commit. Its recorded build root was `backend/` and its Docker context was `.`, while the Dockerfile copies repository-root `backend/` paths.

Added Vercel rewrites for the existing browser routes and for same-origin requests under `/api/v1`. The API rewrite targets the existing Render service and preserves the browser origin used by session cookies and CSRF checks. The frontend production build passed locally. Confirm Render build settings and the Supabase staging database before pushing, because a push to `main` can trigger Render.

Future identity and platform work belongs in a separate milestone. Design the Supabase Auth, Google login and OTP transition and test account mapping and session revocation. Design private Storage and Realtime access around role isolation and explicit authorization.

The existing Supabase project was reused for staging. Before provisioning, the read-only inventory found zero public application relations, zero Supabase Auth accounts, zero stored objects and no Prisma migration history. Windows Supabase CLI project listing and a read-only query to the project both succeeded. The Data API switch was verified off in the dashboard.

The repository root is the Render build context, with the Dockerfile at `./backend/Dockerfile` and database readiness at `/api/v1/health`. The runtime uses the existing Supabase session pooler and a dedicated PostgreSQL login, `ayursutra_api`. The separate `ayursutra_staging_migrator` login owns the application objects. The bootstrap installed the required `btree_gist` extension. Prisma applied all 19 existing migrations with the migrator login and reported the schema current. The role credentials are stored locally with Windows DPAPI. Only the runtime connection was supplied to Render. Use the Supabase CA and strict certificate checks for both logins.

The runtime has explicit application grants, including insert and select only on audit events. Staging application tables have RLS policies scoped to the runtime role. The backend still enforces patient and doctor record ownership. PostgreSQL checks confirmed that the runtime can read application data and insert audit events, lacks audit update/delete/truncate privileges, cannot create objects in public and cannot read migration history. Supabase API roles have no access to the tested application table. For future schema changes, deploy forward-only migrations as the migrator and update runtime grants and policies for any new tables before deploying the API.

GitHub main is deployed at `11fb863ceed796e44fcae7ab8bf1dc5b875a875b`. Render deployment `dep-dcn3tu0m7kps73fqr64g` reported live with trigger `new_commit`. Vercel reported ready for the same GitHub SHA in deployment `dpl_AZbq11tYyBKXr7RXQdwVt54JrsQ8`. The UI is at https://ayur-sutra2-0-app.vercel.app/portal and direct backend readiness is at https://ayursutra-backend-yi5c.onrender.com/api/v1/health. Direct and proxied readiness returned HTTP 200, and the proxied JSON reported the database up. The browser rendered the direct portal route and the sign-in and registration controls.

A synthetic staging HTTP smoke test passed through Vercel for patient registration, patient/doctor/admin sign-in, Secure/HttpOnly/Strict session cookies, rejection of missing CSRF and a disallowed Origin, doctor invitation and approval, availability, patient booking, doctor confirmation, plan creation and isolated access, logout/session invalidation and profile, appointment and plan persistence after signing back in. Backend Prisma generation and TypeScript build passed. Browser verification covered the visible sign-in page, and authenticated workflow verification used the deployed API. Hosted AyurAI and outbound account email are disabled. Treat the hosted environment as synthetic-only staging.


## Live staging browser acceptance

The public portal at https://ayur-sutra2-0-app.vercel.app/portal passed live acceptance in installed Chrome through Playwright. The run used a synthetic staging administrator and newly enrolled synthetic patient and practitioner accounts. The deployed application and database were exercised through the browser. No application code changes were needed.

Verified the administrator dashboard, staff invitation, practitioner verification and audit navigation. Verified the practitioner dashboard, profile save, availability, patient appointment approval and treatment plan creation. Verified the patient dashboard, Home, My Care, Records and Profile navigation, booking, treatment plan visibility, profile save, English and Hindi switching and mood and hydration writes. Reload retained the profile, language preference, mood and water total. A fresh sign-in restored the saved profile, mood, hydration, confirmed appointment and treatment plan.

Checked all three dashboards at 390, 768 and 1440 CSS pixels for horizontal overflow and keyboard navigation to account settings. Captured nine viewport screenshots and a sanitized browser diagnostic report. The final run recorded no unexpected browser JavaScript, console, network or API errors. The evidence is stored locally under the staging-acceptance artifact directory and is not committed. The test uses desktop Chrome viewport emulation. Physical devices, other browsers and complete Hindi translation coverage were outside its scope.

Hosted AyurAI and outbound email remained disabled. Leave this deployment on synthetic staging data.


### Post-deployment acceptance rerun

Reran the full live Chrome acceptance suite on deployed GitHub revision `6e9555e` with a fresh synthetic patient and doctor and the existing synthetic administrator. The initial attempt received HTTP 502 from session initialization and timed out before sign-in. The public readiness check then returned HTTP 200 and reported the database up. On the subsequent complete browser run, all 17 checks passed with no unexpected browser, network or API errors. The new `staging-final-browser` evidence includes nine screenshots and the diagnostic report. No functional blocker required an application change. Hosted inference stayed disabled.


## Premium dashboard design

The patient, doctor and admin dashboards now share ivory surfaces, forest accents, botanical welcome panels and clearer typography. The doctor welcome uses the saved profile name for a verified doctor. Staff notification shortcuts, profile access and clinic settings link to existing workflows. The patient greeting, clock, care, SOS, local AyurAI and wellness components retain their existing data and interactions. Mobile staff metrics use a fully visible two-column grid. A bilingual retry control lets visitors retry restoring their session after the API is temporarily unavailable.

Frontend TypeScript, lint and Vite build passed. Installed Chrome tested the candidate frontend bundle against the staging API with synthetic accounts. All 18 checks passed, including a controlled startup HTTP 502 and successful retry, the three dashboards at 390/768/1440 CSS pixels, keyboard account navigation, booking, doctor confirmation, patient plan visibility, language and profile changes, mood/hydration and persistence after signing out and back in. The 502 test used browser interception and does not establish the cause of the earlier transient staging response. The before/after archive is stored outside Git.

## AYURGYAN-01

Implemented on `feature/ayurgyan` from verified main `24836ec`. AyurGyan opens from Patient Home at all widths and from the desktop sidebar. Mobile retains four bottom tabs. The dedicated page includes eight topic cards, English and Hindi articles, search, filtering, reading time, source links, and patient-owned bookmarks and reading state.

Admins author bilingual drafts and explicitly authorized verified doctors approve or withdraw a specific revision. Drafts and withdrawn articles are excluded from patient routes. Approval and audit writes share a transaction. The reviewer allowlist is configured through `AYURGYAN_REVIEWER_IDS`. No medical articles are seeded. Author, clinically review and approve the initial content before making the library available with articles.

Migration `20261209000100_ayurgyan` applied to isolated `ayursutra_test`. Prisma validation and isolated client generation passed. Backend build, frontend build, frontend type check and lint passed. Targeted PostgreSQL tests passed for publication boundaries, revision conflicts, patient isolation, reading state and the existing delayed care read. Installed Chrome passed the admin-to-reviewer-to-patient flow at 390, 768 and 1440 pixels, including search, category filtering, navigation, saved language, references and progress after reload. The final captures and empty sanitized browser diagnostics are in `frontend/test-results/20a7de18-ba1a-4d0a-a9b1-93a935f10e28`. The separate UX-03 new and active patient browser acceptance also passed at all three widths.
## AYURGYAN-01 local draft rollout

Applied `20261209000100_ayurgyan` to the existing local development database with Prisma migrate deploy. Migration status reported all 20 migrations up to date. The PostgreSQL volume was reused. The scheduled launcher encountered Docker startup and compilation timeouts, so the existing PowerShell supervisor was started directly in a detached Windows process. The portal and database-backed API passed on localhost and 127.0.0.1 with two owned listeners, and the supervisor was left running.

Added eight English/Hindi educational drafts, one per category, from `docs/ayurgyan-starter-drafts.json`. Source links are attached to each article. A synthetic demo admin created the drafts through the existing editorial API. All eight were verified unpublished and absent from synthetic patient direct reads and search. Clinical approval is pending for all eight. Approval, bookmarks and reading progress were exercised with a separate synthetic fixture in the isolated test database.

Two targeted PostgreSQL regressions passed. The installed Chrome workflow passed at 390, 768 and 1440 pixels and verified admin drafting, reviewer approval, search, bookmarks, reading progress after reload and saved Hindi. The screenshots and browser diagnostics are under `frontend/test-results/2c7523c3-34d4-4d97-b709-b4cebf71bd85`.

## AyurGyan staging integration

Merged the existing bilingual library into the premium portal. Patient access is available at https://ayur-sutra2-0-app.vercel.app/portal#portal-learning. The eight starter articles remain drafts requiring explicit clinical approval. The reviewer allowlist remains closed on staging.

All 35 PostgreSQL tests, Prisma validation, backend build, frontend type check, lint and build passed. Installed Chrome passed the isolated admin, verified reviewer and patient flow at 390, 768 and 1440 pixels, including references, search, saved Hindi, bookmarks and reading progress. The test used a synthetic article. Browser diagnostics were empty.

Applied forward migration 20261209000100_ayurgyan to existing Supabase staging. Prisma confirmed all 20 migrations current. The runtime role passed read, insert and update privilege checks with RLS active for both new tables. Supabase API roles lacked table read access. The existing migration files and database records were preserved.

## Interview staging freeze and SOS

AyurGyan commit 5a79ec8 deployed automatically on Render and Vercel. The existing admin editorial API imported eight bilingual drafts, one per category. All eight are unpublished. Staging has no designated reviewer, the admin can only draft, and a synthetic patient received an empty reviewed list, HTTP 404 for a direct draft and HTTP 403 for the editor. The isolated Chrome review and reading-state workflow passed with a separate synthetic article.

The patient header keeps the bilingual SOS button across Home, My Care, Records, Profile, Notifications and AyurGyan. The India action uses tel:112. Patients can save, edit or remove up to three named emergency contacts and open their own dialer. Location lookup requires confirmation. Sharing or copying requires a separate confirmation. Coordinates are kept in the open dialog; sharing goes through the device, and the app makes no dispatch or delivery claim.

The 21st forward migration adds a separate patient-owned contact list without changing existing profiles or drafts. Supabase staging reported migrations current, RLS active and restricted runtime grants. The backend build, Prisma validation, two targeted PostgreSQL tests, frontend type check, lint, build and focused Chrome test passed. Chrome exercised keyboard access and focus, the 112 link, contact persistence, simulated geolocation denial and timeout, cancelled sharing, share failure and clipboard fallback. Browser diagnostics were empty. Native handoff used browser test doubles; physical device calls were not placed. Hosted AyurAI stays disabled.

## AYURAI-ONLINE-DEMO

The staging demo uses the existing AyurAI chat and saved PostgreSQL records. Production requires explicit staging-demo mode, an enabled patient session, a listed UUID and a synthetic example.test address. The two enrolled synthetic accounts include a patient with fictional fixtures and a comparison account with no matching records. Public registrations cannot enroll themselves. The assistant uses saved data only in this mode. OpenAI, Ollama and educational answers are disabled independently of provider configuration. The hosted flag remains false, and the AyurGyan publication configuration is unchanged.

The chat explains access and hides educational suggestions in demo mode. Saved appointments, prescriptions and care plans retain record citations and multilingual labels. Diagnosis requests are deferred to the clinician, and the appointment/reminder confirmation links still require a separate portal action. The staged visit and prescription course have finite dates; refresh the synthetic fixtures once those dates pass. Private credentials and fixture IDs are saved in Windows DPAPI outside Git.

Five targeted PostgreSQL and adapter tests passed, including configured-provider bypass, enrolled-patient isolation, unauthorized access and educational gating. Backend TypeScript and frontend type check, ESLint and production build passed. The final hosted check uses https://ayur-sutra2-0-app.vercel.app/portal#portal-ayurai.

Render deploy dep-dcqcfok9v7es73dfcdvg went live after a GitHub new_commit trigger, and Vercel deploy dpl_ExhTv6vWCDbcYNVPXXEgnE3yav1X reported ready for revision 6115cd5. The deployed Chrome and HTTP tests passed at 390 and 1440 pixels. They confirmed English and Hindi appointment, prescription, milestone and care-plan citations; denial of anonymous, practitioner and unenrolled access; no access to the primary patient's records from another enrolled account; disabled educational replies and provider inference; and appointment status unchanged after asking to cancel. The API reported the database up. The staged synthetic appointment is scheduled for January 24, 2027 at 09:00 UTC, and the synthetic prescription course ends January 29, 2027. The local Open-AyurAI-Demo.ps1 helper is stored in the staging DPAPI directory outside Git.
