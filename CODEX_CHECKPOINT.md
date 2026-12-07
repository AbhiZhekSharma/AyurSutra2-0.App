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
