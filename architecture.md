# NEET Prep — Architecture and Design

## Project status and decisions

The existing public repository `https://github.com/Jnlik/Neet-prep.git` was inspected before implementation. Its `main` branch contains a license and a ZIP archive (`neetprep-open-platform-pydantic-v2 (2).zip`), not a directly initialized web project. The archive contains a Python/FastAPI + vanilla JavaScript + PostgreSQL/Supabase platform with a substantial exam engine, admin APIs, security code, SQL schema, and automated tests. No files in that repository were changed. Useful requirements and behaviors (server-authoritative deadlines and scoring, hidden answer keys, immutable question snapshots, owner-only administration, and exam tests) inform this project; the Python implementation is not copied wholesale because the initialized managed Mobile project has a different fixed runtime and database.

This project uses the platform's fixed managed Mobile stack: Expo Router, React Native, TypeScript and NativeWind; Expo Web serves the responsive browser client; an Express/tRPC server provides a shared API; Drizzle manages the managed MySQL-compatible database. Website and Android clients use the same service and data. This avoids a web/mobile split-brain database and avoids an external AI dependency.

The Mobile platform currently requires the app source to remain in its Manus-managed canonical repository; it does not support a GitHub-canonical native build. The owner's existing GitHub repository therefore remains untouched and independent. The app will include portable data export/backup and clear source export guidance; a new owner GitHub repository is not created or modified behind the owner's back.

## Service and data boundaries

- **Client:** `app/` routes, shared React Native components, Expo Web and native Android.
- **API:** Express and tRPC in `server/`. All authorization, timing, question-key access, submission state transitions and score calculations are server-side.
- **Database:** Drizzle schema and migrations under `drizzle/`. The managed MySQL database is shared by development and published app; it is the system of record. Database migrations and tests must be non-destructive and verified against an isolated database where practical.
- **Media:** optional question-image references are stored as stable URLs/keys. Any later upload workflow must validate file type/size, authorize the admin, store ownership metadata, and keep private media behind server authorization.
- **External dependencies:** no AI API. Email/password was explicitly requested, so student authentication is application-managed (scrypt password hashes and random, revocable sessions). Password reset delivery requires an email provider and a verified sender; this service is not currently connected and must not be represented as working until connected and tested.

## Security model

There are exactly two roles: `student` and `admin` (shown as Owner/Admin in the product UI). Registration always creates a student. A role is never client-editable. Owner endpoints use server-checked admin procedures. Initial owner setup validates a protected token only on the server and atomically creates or promotes one account, stores a singleton consumption record, and issues a session in the same transaction. The consumed record remains after account changes, so bootstrap cannot be reused; there is no public admin registration or “first registrant becomes admin” path.

Session tokens are random opaque secrets; only hashes are stored server-side. Native clients keep tokens in Expo SecureStore and send them as Bearer tokens. The web client uses an HttpOnly, secure, same-site cookie with CSRF protection on state-changing requests. Guest access uses random server-issued tokens whose hashes are stored with expiry and attempt ownership; browser storage is only a token cache, never the authoritative exam/result store. APIs return no correct answers or explanations before final submission. Student reads and writes are constrained to the authenticated account and their attempts.

## Examination lifecycle and data model

Core entities: `users`, `sessions`, `tests`, `testVersions`, `questions`, `attempts`, `responses`, `guestSessions`, `passwordResetTokens`, and (later) `announcements`, `bookmarks`, `questionReports`, and `adminActivityLogs`.

- A test's editable metadata points to a current immutable version. Publishing binds the public test listing to a validated version.
- Editing after publication creates a new version; attempts retain their original `testVersionId` and question snapshot.
- Start records server time and a server-computed deadline. Refresh or device-clock changes do not extend it.
- Response autosave is idempotent and scoped to the attempt. Local unsynchronized changes are visibly distinct and retried when online; server state remains authoritative.
- Submission is one server-side transaction: lock/check the attempt, finalize expired attempts consistently, score against the attempt's immutable version, persist a single result, and make duplicate submission idempotent without creating another attempt/result.
- The server returns question keys and explanations only after submission, for the owning student or valid guest-session holder.
- Default scoring is +4/-1/0, configurable per test.

## Experience and routes

Shared screen groups:

1. **Public:** home, searchable published test library, test details, guest start.
2. **Exam:** question-first layout, compact countdown, five-state palette, answer choices, previous/next, save-and-next, mark-for-review, clear, submission confirmation and result/review.
3. **Student:** registration/login/recovery, a distinct student dashboard, overview, attempt history, scores and subject analysis, profile. Guest users do not receive permanent history.
4. **Owner:** a separate private Owner/Admin dashboard, test drafts/publishing/version history, validated JSON import/preview/edit, questions, students, attempts/analytics, announcements, reports, settings and export/backup. Student-role accounts receive no owner controls or owner data.

Navigation adapts to small phones, tablets and desktop browsers. Native Android supports normal Android back navigation, secure persistent login and touch interactions. No full offline-exam guarantee is made: local response queuing is a resilience measure only, and server deadlines remain authoritative.

## Design system

Product direction from the brief: professional, minimal, serious examination software, comfortable on mobile/tablet, accessible contrast, restrained motion, and useful states instead of decoration.

Style candidates and selected direction:
- **Quiet exam instrumentation / clinical editorial — 0.08:** selected. Warm paper and deep ink, calm teal/blue for primary actions, clear amber/red/green exam states, compact status chips, precise typography and generous touch targets.
- **Library index / archival study desk — 0.06:** paper-like metadata, thin rule lines and restrained serif accents.
- **Monochrome performance lab — 0.05:** neutral surfaces with color reserved for charts and answer states.

Core principles: calm under time pressure; unmistakable state feedback; touch-first and tablet-comfortable; consistent, accessible structure. Signature motifs: an OMR response mark, numbered question chips, and thin subject-color rules. Motion is brief and functional (selection/save feedback only), never distracting during an exam. Brand essence: a dependable, free NEET practice room for serious aspirants; **focused, fair, reassuring**. Voice: concise and direct (for example, “Your answer is saved.” and “12 questions are still unanswered.”). Wordmark/icon concept: a crisp OMR sheet with a single checked response mark; ownable signature color is muted teal over warm white and deep ink. No generated text is baked into the app icon.

## Deployment, ownership and known platform limits

- Managed development and publishing use Manus WebDev infrastructure; no custom domain or external Vercel account is assumed.
- Production website publication and database migrations are separate from native Android packaging. Never claim either has succeeded until its actual status says so.
- Native Android APK/AAB release builds are Dashboard actions, not Sandbox shell jobs. The owner must trigger the Android APK (Personal Use) build in the project Dashboard after a ready checkpoint; only the actual returned artifact counts as a delivered APK. The app configuration and checks will be prepared for that action.
- The user retains this managed project and can export its source through the project controls. The app includes a JSON data export for tests/versions/questions/attempts and documentation for safe backups. Managed MySQL has no platform point-in-time restore or full database backup endpoint; an application export is not a substitute for a provider-level SQL backup, so that limit is stated plainly.
- The existing GitHub repository remains unchanged. WebDev Mobile's managed canonical source/release path does not accept GitHub canonicalization; do not promise GitHub push/deploy or fabricate a connected account.
- Password-reset email and account verification cannot be completed until an email provider and verified sender are connected. Until that is in place, the UI must clearly state the limitation and never display a reset secret in logs or public responses.

## Stages and verification

1. Foundation: requirements/design, starter review, schema, input validation and security boundaries.
2. Student/exam core: guest and account sessions, published-test listing, timer, response persistence, transactional scoring and review.
3. Owner tools: secure bootstrap, CRUD, versioning, JSON validation/import, students and analytics.
4. Portability/completion: export/backup, account recovery delivery, announcements/reports/bookmarks as feasible, responsive states and documentation.
5. Verification/hand-off: isolated database schema/tests, typecheck, lint, HTTP checks, checkpoint, publish if supported, and Android Dashboard build instructions.

At each stage, record tests and remaining limitations; no feature is marked complete merely because a screen exists.
