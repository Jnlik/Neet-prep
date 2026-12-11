# Product requirements — NEET Prep

## Product goal

Deliver a working free NEET mock-examination platform with a responsive website and genuine installable Android application, sharing one backend, database, accounts, test catalog and results. Students may begin as guests without forced registration. The system must not depend on external AI APIs.

## Access and identity

- [ ] Public browsing of published tests.
- [ ] Guest sessions can start, answer, time, submit, score and review tests; server owns session/attempt data and expiry.
- [ ] Free student registration, email/password login, logout, account recovery, secure persistent sessions across web and Android.
- [ ] Account recovery email is not complete until an email delivery provider and verified sender are connected and verified.
- [x] Exactly two roles: student and owner/admin. Public student sign-up can never grant admin privileges; role assignment and every owner operation are server checked.
- [x] A separate first-owner setup accepts a protected token server-side, creates or promotes one account atomically, records permanent token consumption, and fails closed thereafter; no public admin registration.
- [ ] Students can access only their profile/attempts/results; guests can access only attempts held by their secret guest-session token.

## Student experience

- [ ] Home, searchable/filterable published-test library, test details and announcements.
- [ ] Responsive phone/tablet/desktop layout with touch-friendly controls, no mobile horizontal overflow, loading/empty/error/offline states.
- [ ] Test cards show title, category/subjects, number of questions, duration, maximum marks and registered student's attempt/best/latest information.
- [ ] Separate student dashboard: attempt history, latest/best/average scores, subject-wise analytics and progress; owner controls are inaccessible to students; no fabricated rankings/predicted NEET ranks.
- [ ] Student profile/settings; later bookmarks and question reports.
- [ ] Web and native Android use the same test data, identity service, backend, attempts and results.

## Exam engine (critical)

- [ ] OMR-style answer choices; previous/next/save-and-next/clear/mark-for-review/submit.
- [ ] Question states: not visited, not answered, answered, marked for review, answered-and-marked.
- [ ] Question palette and understandable legend; mobile palette collapses when needed.
- [ ] Timer begins on server, uses server deadline, survives refresh/reopen/reconnection, cannot be extended by device-clock changes, and triggers server-side auto-submit at expiry.
- [ ] Autosave on every answer/review change and periodic save; show server-confirmed/local-pending/offline state; reconcile local pending edits safely.
- [ ] Manual submission confirmation displays answered/unanswered/review counts.
- [ ] Duplicate requests cannot create duplicate attempts/results or alter finalized attempts.
- [ ] Score is computed on the server from the exact immutable test version; defaults +4/-1/0 with configurable test settings.
- [ ] Correct answers and explanations are withheld from clients before submission.
- [ ] Results include score/max, correct/incorrect/unanswered, accuracy, subject breakdown and time taken; review shows chosen/correct answer and nullable explanation. Missing explanation text: “Explanation not provided for this question.”
- [ ] Unlimited retakes are separate attempts; historical attempts preserve the exact original version.

## Owner tools and content

- [x] Separate private owner/admin dashboard with aggregate statistics, recent activity and published tests; controls and data are server-authorized.
- [ ] Create/edit/archive/delete safely; publish/unpublish; configure duration and marking.
- [ ] Every content edit after an attempt/published version creates a new immutable version; historical results stay reproducible.
- [ ] JSON question import validates syntax/schema, required fields, four options, valid key, duplicate IDs and optional image/explanation; reports useful errors; preview/edit/cancel; atomic save; only validated content can publish.
- [ ] Admin can upload/preview/edit questions with KaTeX/scientific text where supported, optional explanation and image reference; no automatic PDF extraction.
- [ ] Student account and attempt analytics; announcements; later question-report review, bookmarks and activity log.
- [ ] Export relevant tests, versions, questions, attempts and results. Provide a documented restore path and clearly state managed database restore limitations.

## Android/native and website

- [ ] Expo Web website is a real interactive client, not just a mockup.
- [ ] Expo/React Native Android app is separately installable; not a web wrapper/Chrome shortcut.
- [ ] Persistent native login, secure token storage, touch interaction, Android back behavior, connection failure and recovery states, responsive tablet/phone design, deep links where feasible.
- [ ] Distinct app icon, splash screen and application name.
- [ ] APK and AAB are not claimed until actual Dashboard build artifacts exist. Dashboard Android release build requires an owner action; the project must be prepared with its required assets/configuration first.

## Security/privacy/reliability

- [ ] No secrets in frontend bundles or Git-tracked files; never expose managed DB or server/service keys.
- [ ] Validation on server; safe text rendering; rate limits for sensitive authentication/bootstrap endpoints.
- [ ] Transactions for version publication and submission; unique constraints/idempotency for responses and result finalization.
- [ ] Registration cannot edit `role`; password hashes use a modern memory-hard KDF; reset tokens expire and are single use.
- [ ] Correct-answer protection; attempt ownership isolation; guest-token hashing/expiry; no private student records exposed publicly.
- [ ] No claim of unlimited traffic or complete offline exams.

## Ownership, maintenance and deployment

- [ ] The existing GitHub repository is inspected and preserved; no destructive changes without explicit approval.
- [ ] New project source remains accessible in Manus WebDev and exportable; its Mobile canonical repo cannot be switched to GitHub per the platform contract.
- [ ] Database backup/export option and beginner-friendly instructions; `.env.example` with placeholders only; never commit credentials.
- [ ] Beginner documentation: `README.md`, `SETUP.md`, `DEPLOYMENT.md`, `ADMIN_GUIDE.md`, `DATABASE.md`, `SECURITY.md`, `TESTING.md`.
- [ ] Managed database is shared by development/publication; migration and test procedures must protect live data. State platform lacks point-in-time recovery/full backup endpoint.
- [ ] Publish/deploy only after actual success; provide actual URL only when confirmed.

## Verification checklist

- [ ] TypeScript checks and lint pass; persistent tests exercise scoring/versioning/JSON validation/security boundaries.
- [ ] Isolated database tests for writes/migrations; never run destructive test fixtures against shared managed data.
- [ ] HTTP checks verify both app/API listeners and health behavior.
- [ ] Verify correct key absent from in-progress exam response and present only after valid submission.
- [ ] Verify student/admin/guest isolation, duplicate submit, expired timer, version stability and import atomicity.
- [ ] Responsive behavior checked through source/automated tests and available runtime; Android-only install/device behavior must be marked unverified unless an actual APK/device run occurs.
- [ ] Cross-platform sync is based on server persistence; actual device tests are not implied by Web preview.
