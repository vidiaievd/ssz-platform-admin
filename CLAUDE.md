# CLAUDE.md — ssz-platform-admin

Platform admin panel for `ssz-platform` (plan 90 lives in the `ssz-platform-web` repo: `docs/plan/90-platform-admin-panel.md`;
decisions in `docs/admin-panel/decisions.md`).
Backend: monorepo `ssz-platform`, reached through the nginx gateway (`/api/v1/...`, `platform_admin` only).

## Stack

- Angular 22 (standalone components, signals, `inject()`, zoneless, no SSR), TypeScript strict
- PrimeNG 22 + `@primeuix/themes` + `primeicons`; **Tailwind CSS 4** for styling (plain CSS, not SCSS)
- Transloco for i18n (`uk` / `en` / `nb`), `chart.js` via `p-chart`
- `ng-openapi-gen` for API clients, Playwright for e2e, Vitest for unit tests, angular-eslint for lint
- Keep PrimeNG on the same major as Angular. The global Angular CLI decides the version `ng new` scaffolds; Node must satisfy the CLI's minimum (≥ 24.15)

## Status (plan 90, phases 1–8; phase 6 — users — on branch `feature/admin-users`)

Built: runtime config, theme and language, sign-in with MFA, session and refresh, layout with guards, generated
API clients (organization, subscription, ai, analytics, content, user-profile, media, operations), Ctrl+K palette, schools list, the school
card with six tabs (Overview, Members, Plan, AI & services, Journal, Danger zone), the reason dialog, the dashboard (KPIs,
attention queue, seats KPI). Phase 4 added student seats («Места» column, `seats=near|over`, `GrantDialog` for
`seats.students`). Phase 5 adds the lifecycle: the stored status `active / suspended / closed / purged` in the list filter,
the card header (`closesAt` / `purgeAt` with days left), the dashboard's "Needs attention" queue (a suspended school
closing in N days; a closed school purged within 7 days in red; each row links to the Danger zone) and the **Danger zone** tab — current status and date scale, moves by level, school name typed
to close at once or purge early. Phase 7 adds the **AI** section (`features/ai`, `/ai`, tabs in `ai-tabs.ts`, unknown tab → `/ai/models`): *Agent models*
(`/ai/models`), *Providers* (`/ai/providers`), *Eval* (`/ai/evals`), *Q2 gate* (`/ai/gate`) and *Spend* (`/ai/spend`). Phase 8 completes the dashboard (growth and plans bars from `admin/stats` / `admin/subscriptions/stats`, AI KPI, spend by agent per week,
top-5 schools, a providers strip polled once a minute while the tab is visible, last 10 journal actions) and adds two sections:
**Platform** (`features/platform`, `/platform`, tabs `sessions` and `media`) — *Session lifetimes* (role × client table, edit by `super`
one pair at a time with a reason) and *Media cleanup* (four sweeps, history; «Check now» is a dry-run for `admin`, «Delete» is `super`
and only offered on a fresh — ≤ 30 min, `DRY_RUN_FRESH_MS` — finished non-empty dry-run kept in the root `SweepDryRuns`) —
and **Plans** (`features/plans`, `/plans`, `/plans/:code`, `/plans/:code/new-version`, `/plans/new`; edits `super`): catalog, card with
versions, subscribers per version and key diffs (`diffFeatures` in `plan-model.ts`), the shared key editor `plan-features-editor`
(409 → re-read, input kept), and moving subscribers to the current version (`plan-migration`: preview, then batches of the root
`PlanMigrations` with one `batchId`; reload forgets the run, the rest shows as «N on older versions»). Phase 6 (built in code, branch `feature/admin-users`, steps 5–9) adds **Users** (`features/users`, `/users`): the list from auth
`admin/users` (search by part of the e-mail, ≥ 2 characters — a shorter one stays in the box and is not sent, auth would
answer 400; role, status, sort, page in the URL: `q`, `role`, `status`, `sort`, `page`, `size`), status badges from one rule
(`user-status.ts`: blocked / locked out / deleted in N d / e-mail not confirmed; no badge = active), the admin level, 2FA, and
the preset «Deletion requests» = `status=deletion_pending&sort=purgeAt` (soonest erasure first, with an "Erased on" column;
`purgeAt` outside pending requests falls back to the default order). Ctrl+K searches users beside schools (`page-search.ts`
`searchPage`, one generic search per group; each fails and retries alone). The card `/users/:id` (step 7, `features/users/card`,
tabs in `user-tabs.ts`, unknown tab → overview): *Overview* (account, access — block, lockout, 2FA and its code lockout — sessions
by client, a pending deletion with its erasure date), *Schools* (organization `admin/users/:userId/schools`: owned + roster rows,
each a link to the school), and the school card's own *Plan*, *AI* and *Journal* tabs on a `user` payer: those tabs read their payer
from the abstract `PayerCard` (`schools/card/payer-card.ts`; `SchoolCardData` and `UserCardData` provide it), the few texts that say
"school" come from `payerText()` (`users.payer.*` for a learner), a learner gets individual plans only, no seats and no school
settings, and the grant dialog drops `seats.students`. Links to the card: the roster and the owner (members tab, overview), a `user`
payer in the dashboard queue (its plan tab), a `user` target in recent actions and every journal actor. Actions (step 8) sit on the
overview beside the state they change — block / unblock, lift the lockout, reset 2FA, end sessions (per client or all), withdraw a
deletion request — each through `ReasonDialog`. `user-actions.ts` copies auth's matrix (`actionLevel`: block / unblock / reset MFA
of a platform administrator — role **or** level row — need `super`) and offers only what would change something
(`applicableActions`); nothing on one's own account. An action answers the card (`UserCardData.setUser`, no second read); 409
`NOTHING_TO_CHANGE` is not an error: the card is read again, the dialog closes and a note says nothing changed. The dashboard queue
has a "Deletion requests" row (auth `admin/users?status=deletion_pending&limit=1`, its own read and retry, kept when the
subscription read fails) linking to the list's preset. Administrators (step 9): `/users/admins` (`features/users/admins`,
declared before `:userId` with `canMatch` level `super` — below it `admins` is read as an id and the card says "not found"):
level, 2FA, since when, who granted it (e-mail when still an admin, else id; bootstrap = none), change or remove; nothing on
one's own row. "Make administrator" / "Change level" / "Remove" on the user card overview (`super`, not one's own). Both use
one `AdminLevelDialog` (the current level is not offered; a warning when the account has no 2FA yet — the panel asks for it at
the first sign-in); the PUT answers an `AdminEntry`, so the card is read again and the list is reloaded.
Plan 96, step 18 adds **Service** (`features/operations`, `/operations`, tabs in `operations-tabs.ts`: `jobs`, `erasures`, `exports`;
unknown tab → `/operations/jobs`) over operations-service `admin/operations/*` (generated client `api/operations`). *Jobs* — one row per
job of the contract's `OPS_JOBS` in the server's order (silent / never first, then failed), state from `jobHealth()` (`ops-model.ts`,
which also copies `OPS_JOBS` for names — a job missing there keeps its row under its id), a row unfolds its runs (cursor, "more").
*Erasure* — `?status=&page=&user=` in the URL; a row unfolds the services' reports; an id in the box opens one account (404 = the
ledger never heard of it, said as such). *Exports* — `?user=<id>`, the box takes an id or a full e-mail (auth `admin/users?search=`,
exact match only; a deleted account is found by id); `super` makes an extra archive through `ReasonDialog`; while a row is `pending` /
`collecting` the list is read again every `EXPORTS_POLL_MS` (5 s, a DI token). The panel never gets an archive link.
Sections other than Dashboard, Schools, Users, AI, Platform, Plans and Service are a lazy "coming soon" page. Not run against a
live panel token yet (no `platform_admin` on dev; gateway answers were stubbed) — see the live checks in plan 90 §8.

## Layout of `src/app`

- `core/config` — runtime `/config.json` (`apiBaseUrl`, `primeUiLicense`), read before Angular starts. No `environment.ts`
- `core/auth` — `AdminSessionApi` (hand-written, 7 routes of `api/v1/auth/admin/session/*`), `TokenLifetimesApi`
  (hand-written, `api/v1/auth/admin/token-lifetimes`: GET any level, PUT `super` with a reason), `AdminUsersApi`
  (hand-written, `api/v1/auth/admin/users`: list, card, six actions with a reason), `AdminsApi` (hand-written,
  `api/v1/auth/admin/admins`, `super` only), `SessionStore` (signals,
  access token in memory only), `authInterceptor`, `authGuard`, `levelGuard`, `*appIfLevel`, `admin-level.ts`
- `core/api` — `provideApiClients()` sets `apiBaseUrl` on every generated client
- `core/i18n`, `core/theme`, `core/storage.ts` — language / theme choice kept in `localStorage`
- `api/<service>` — **generated**, committed, outside lint and prettier; never edit by hand
- `layout` — shell, nav (one list in `nav-sections.ts` drives menu and routes), command palette
- `features/<name>` — login, dashboard, schools (list + card in `schools/card`), coming-soon, not-found
- `shared/reason-dialog` — the one dialog every admin change goes through (reason required, ≤ 500)

## Rules that are easy to break

- **Auth.** Access token lives in memory; refresh token is the httpOnly cookie `ssz_admin_rt`, so every auth call needs
  `withCredentials: true`. The interceptor adds Bearer only to `apiBaseUrl`, shares one refresh among parallel 401s
  and takes a Web Lock so tabs do not race on the rotating cookie. A token without `admin_level` ends the session.
- **Levels.** `support < admin < super`; `admin-level.ts` is a copy of the server rule (`packages/contracts`), the server
  is the source of truth. Hide what a level cannot do with `*appIfLevel` — never rely on it for security. Every level
  may _see_ every section; levels limit actions.
- **URL is the state of a list.** Schools filters, sort, page and size live in query params (`q`, `kind`, `status`,
  `sort`, `page`, `size`); defaults are not written, bad values fall back silently.
- **Lists are batch-read.** One request per page for owners (`GET profiles?userIds=`) and one for plans
  (`accounts/lookup`); never a request per row. A failed side request shows "—" and "retry", the table stays.
- **Generated clients.** `npm run api:gen` reads specs from the dev stand's service ports (organization :3002,
  subscription :3011, ai :3010, analytics :3008, media :3004, content :3003, user-profile :3001, operations :3012), trims them to the operations the panel uses (`keep()` in `scripts/api-gen.mjs`),
  and refuses to overwrite a client when nothing matched (stale image). Add a new operation to `keep()`, then regenerate.
  Auth is hand-written because its login answers are anonymous objects Swagger does not type.
- **Every change has a reason.** Open `app-reason-dialog` from a button under `*appIfLevel` and pass the change as
  `[action]="(reason) => Observable"`; the action's own fields are projected and gated by `[ready]`. The server's
  refusal stays inside the dialog (409 = "changed meanwhile"); `done` fires only after success. The action's own words
  for a refusal go in `[errorText]` (by status kind) or `[codeText]` (by the server's code — wins; for several 400s that
  mean different things, e.g. `ADMIN_SELF_CHANGE` / `ADMIN_LAST_SUPER`). Never name a template
  ref inside `p-dialog` `#content` / `#header` / `#footer` — PrimeNG takes it for its own template.
- **School card tabs** are child routes of `/schools/:id` (`card/school-tabs.ts`); the overview has no path and an
  unknown tab redirects to it. `SchoolCardData` is provided by the card page, so the tabs share one read of the school.
  A built tab goes into `TAB_COMPONENTS` in `schools.routes.ts`; the rest stay placeholders. Course titles on the overview
  come from content one `GET containers/:id` per course (no batch read there; capped at `MAX_COURSE_READS`), a 404/403
  marks that course "not found" and any other failure keeps the ids with a retry.
  The members tab keeps its filters in the URL (`role`, `status`, `group`, `page`, `size`; `members-query.ts`); the
  overview's people counts link there. Roster names come with the row; only unsynced rows (`name: null`) are asked
  of profiles, one request per page. The owner is not a roster row and has its own line (unfiltered first page).
  The plan tab (`card/plan`) takes the plan that applies from the card's lookup (it settles "no account / expired →
  free plan"); the account and its history answer 404 for a school subscription has never seen — read as "no account",
  not as an error. After any change it reloads the account, the history and the card's lookup. Days in its dialogs
  are sent as that day's 00:00 UTC (`plan-dates.ts`). `GrantDialog` takes a preset key and effect for the AI tab.
  `feature-keys.ts` copies subscription's key catalog — a new key there is one line here.
  The AI tab (`card/ai`) joins ai-service's keys and spend (what the gate reads) with subscription's live grants (why):
  `ai-key-rows.ts` names the source (plan / grant on / grant off / not in plan). Switching a key off or on opens
  `GrantDialog` with the key preset; a key off by a grant comes back by revoking that grant (a new switch-on would
  change nothing — the switch-off applies last). Without the grants the source is "—" and only "switch off" is offered.
  The payer policy is read on its own (it stays when the tariff is down); the school's settings are read only.
  The journal tab (`card/journal`) reads analytics `admin/audit?targetType=workspace&targetId=` (newest first, 50 per
  page), "more" appends the next page by the server cursor and a failed "more" keeps what is on screen; before/after
  unfold per entry. Every tab is built, so `TAB_COMPONENTS` has no placeholder left.
- **Dashboard** (`features/dashboard`, `/`): two independent reads that fail alone. KPIs from organization `admin/stats`
  follow the period switch (`?period=7|30|90|365`, default 30, a bad value falls back; one switch per page); the
  attention queue from subscription `admin/subscriptions/stats?withinDays=7` does not follow it. Each queue row links to
  the school's Plan tab (a `user` payer has no link — no user card until phase 6). No auto-refresh; "refresh" reads both.
  Under the KPIs (phase 8, step 8): *Growth* — new schools and new students per bar from the same `admin/stats` `daily[]`
  (`growth-model.ts`: a bar a day up to 31 days, 7-day chunks counted back from today up to 120, UTC calendar months
  beyond; bars add up to the period's totals; zero in the period → a sentence, not a flat chart) and *Plans* — one HTML
  bar per plan from the queue's `admin/subscriptions/stats` (`plans[]`, archived muted; current version vs older ones from
  `byVersion`, one scale for all plans), each row a link to `/plans/:code`. Each block has its own skeleton and retry of
  the read it shares, so no new request.
  AI blocks (step 9) follow the period: KPI *AI in the period* — credits from analytics `admin/ai/usage?groupBy=week`
  (sparkline by ISO week), change to the previous period of the same length (a second read, `groupBy=capability`, only
  its total; a failed one shows "unknown", an empty one "nothing charged" — never a ratio to zero) and providers' money
  from ai-service `admin/ai/spend` `totals.cost` (own read, USD first, other currencies beside, never converted); *Credits
  by agent* — the same week read stacked by capability (`dashboard-ai-model.ts`: ≤ 6 own series by period total, ties by
  name, the rest grey "Others"); *Top 5 schools* — `groupBy=payer&payerType=workspace&limit=5`, names from organization
  `admin/schools?ids=` (failed → ids + retry), a named school links to its `ai` tab. Chart colours live in
  `shared/chart-palette.ts` (spend, growth and agents charts share them).
  Providers strip and recent actions (step 10): ai-service `admin/ai/providers` + `admin/ai/breakers` — the only polled
  reads of the page (`PROVIDERS_POLL_MS`, 60 s; a tick on a hidden tab only marks the read due, the tab's return reads).
  `dashboard-providers-model.ts`: a chip per provider (open breaker > no key > off > ok; "used" = an enabled binding on
  one of its models, known only from the board). The queue gets red "breaker open" rows and yellow "used provider off /
  without a key" rows (an unused one raises nothing); they come from ai-service, so they stay when the subscription read
  fails. *Recent actions* — analytics `admin/audit?limit=10` (not bound to the period), a `workspace` target links to the
  school's journal tab, the header to `/audit`. `journal-format.ts` `KNOWN_ACTIONS` names the platform-wide actions too.
- **Seats are one rule, copied.** `features/schools/seats.ts` mirrors organization's `seat-policy.vo.ts`: `none` (no
  limit) / `ok` / `near` (≥ 90 %, not over) / `warning` (in the +10 % margin) / `full` (at the ceiling). The list reads
  `seats { used, limit }`; a school without a projected limit shows `87` alone, never a made-up limit. Seats come only
  from organization (the projection), never from subscription directly. `seats=near` and `seats=over` do not overlap.
- **Lifecycle moves are one table, copied.** `features/schools/school-lifecycle.ts` mirrors organization's status rule
  (stored status, days to `closesAt` / `purgeAt`, `PURGE_URGENT_DAYS`). `card/danger/lifecycle-transitions.ts` decides what
  a level may press: suspend / reactivate — `admin`; close at once, restore, early purge — `super`. The tab hides what the
  level cannot do; the server still answers 403 (level) or 409 (wrong move, `SCHOOL_TRANSITION_NOT_ALLOWED`), shown in the
  dialog. Close and early purge ask for the school's name typed in full. The Journal tab knows the `school.*` actions.
- **AI section** (`features/ai`). *Agent models*: two independent reads (bindings and registry — models + providers); without
  the registry rows show model ids and editing waits. Edit goes through `ReasonDialog` (level `super`): only models of the
  right modality and not `disabled`, a fallback may be another provider's; for speech / tts the token and temperature fields
  are absent and the saved values go back; `maxOutputTokens` is checked against the smaller `maxOutput` of the two models;
  prompt version is free text (the server rejects an unknown one, 422). `expectedVersion` = the row's version, 0 for a new
  one; 409 → "changed, reload"; 422 `missing` is a list in `ApiError.details`, shown under the error in `ReasonDialog`.
  *Spend*: the period lives in the URL (`from`, `to`; presets 7 / 30 / 90 days and this month; 30 days = no params; a bad or
  > 366-day range silently falls back, a hand-typed reversed range shows a message and sends nothing). Money is summed in whole
  micros, shown in USD with other currencies apart; a model without a price is "—", never `$0`, and the unpriced calls are a
  yellow card; the chart is stacked by model (8 colours checked for colour-blindness, own set for dark, the rest "Others",
  colour keyed by model id). Data is ai-service `admin/spend` (from `ai_calls`).
  Below the chart, a block of credits per payer (same period; `?payer=workspace|user|platform`): top payers, by capability and
  by ISO week from analytics `admin/ai/usage` (three independent reads, each with its own retry); school names come from
  organization `admin/schools?ids=` (a failed read shows ids plus a note); the spend read is not repeated when only `?payer=` changes.
- *Providers* (`/ai/providers`): three independent reads (providers, models, breaker board). Switch a provider / model status
  (`super`, `ReasonDialog`); the "stranded bindings" warning before the switch is computed in `provider-cards.ts` (`strandedBy`,
  a copy of the server rule — no models or board → "cannot calculate"), after it the server's `strandedCapabilities` is shown.
  A provider without a key cannot be enabled (`missing` listed). Breaker reset (`admin`) is offered for an open breaker or one with
  failures, not for `unknown`. Model test has its own dialog (reason optional); speech / tts and keyless providers — button off.
- *Eval* (`/ai/evals`, `?set=`, `?run=`): three sets as tabs, last 50 runs, run card, "new run" (`admin`, no reason). A model
  without a key or a needed capability stays in the list but disabled (copy of `capabilityGaps`). While any run is `running`
  the list and card reread every `EVAL_POLL_MS` (5 s). `skipped` is read as `Record<string, number>`.
- *Q2 gate* (`/ai/gate`, `?from=&to=&bound=1`): analytics `review-gate` + ai-service bindings + registry, read separately.
  Thresholds are checked in the panel on exact counts, like the server verdict; "not measurable" gets no colour. There is no
  switch (plan 90 §7, Q6) and the banner "do not enable `ai.review_direct` in plans" is always shown.
- Tailwind theme has `surface-*` and `primary-contrast` from `--p-surface-*`; without them `bg-surface-*` classes draw nothing.
- **PrimeNG 22 `pButton` does not draw the `icon` attribute** — put `<i class="pi …">` inside the button.
- **All texts in three languages** (`public/i18n/{uk,en,nb}.json`); dynamic keys only via explicit branches.
- **PrimeNG is licensed.** No key in `config.json` → "Invalid PrimeUI License" banner. `public/config.json` is git-ignored
  (public repo); the template is `public/config.example.json`.
- **zoneless tests.** `whenStable()` also waits for unanswered HTTP requests of a resource; use `settle()` + `TestBed.tick()`.
- **p-dialog traps.** Projected content is created at once but reaches the DOM a few frames later and `onShow` fires after
  the animation — focus is set frame by frame until the field takes it.

## Commands

```bash
npm start                  # http://localhost:4200 (needs public/config.json and the dev stack on http://localhost)
npm run build
npm test -- --no-watch     # Vitest
npm run lint
npm run api:gen            # regenerate API clients from the running dev stack
```

Use Node ≥ 24.15 (nvm `v24.22.2` worked; 24.12 is too old for the CLI).

## Conventions

- Code comments in English only
- Git Flow with PRs: branch from `dev`, default branch is `dev`; no PR unless asked
- User installs dependencies manually: list packages and their purpose, never run `npm install` / `ng add` automatically
- Format only the files you touch (`npx prettier --write <file>`)
- One small, testable step at a time; stop and wait for confirmation after each step
