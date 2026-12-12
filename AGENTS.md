# AGENTS.md

Quick reference for working in this repo (the Angular web app for SpendThrift).
Keep it terse — only facts an agent is likely to miss.

The API lives in a sibling repo: `../FinanceManagerApi`. The two deploy
independently (see "Deploy" below), so a fix on one side is not live until its
own pipeline has run.

## Repo shape

- Angular 20 standalone components, Tailwind 3 + daisyUI 4, Syncfusion 25.2 (charts, grids, calendars, inputs, notifications, popups).
- `src/app/pages/layout/**` — the real screens (dashboard, expenses, categories, scan-receipt, cash-flow, envelopes, settings).
- `src/app/pages/{login,register}/` — auth screens.
- `src/app/services/**` — one service per API area. `src/app/_helpers/` — money/date helpers, HTTP interceptors.
- `src/syp-theme.css` — the app's own design system (`syp-*` classes, CSS custom properties, light theme). `src/styles.css` — Syncfusion CSS imports + Tailwind entry points. Both are registered in `angular.json` `build.options.styles`.
- Routes: `src/app/app.routes.ts`. Everything under the `LayoutComponent` parent is behind `authGuard`.

## Common commands

- Install: `npm ci`
- Dev server: `npm start` → `http://localhost:4200`
- Production build: `npm run build` (runs `scripts/set-env.js` first — it **rewrites** `src/environments/environment.ts` from `API_URL` / `SYNCFUSION_LICENSE_KEY` env vars, defaults to `https://fmapi.muhit.dev`)
- Unit tests (karma): `npm test` - needs Chrome. `karma.conf.js` exists (a `ChromeHeadlessNoSandbox` launcher passing `--headless=new`, wired in `angular.json` `test.options`), because there is no system Chrome on this box: set `CHROME_BIN` to a real browser first, e.g. `$env:CHROME_BIN="$env:LOCALAPPDATA\ms-playwright\chromium-1255\chrome-win64\chrome.exe"`, then `npx ng test --watch=false`. Without a `karmaConfig` the builder defaults to `browsers: ['Chrome']` - a real windowed Chrome - so it never captures here and reports only a timeout. **Setting `karmaConfig` also switches off the builder's own launchers**, including `ChromeHeadlessNoSandbox`; `.github/workflows/ci.yml` tests with `--browsers=ChromeHeadlessNoSandbox`, so that exact launcher name has to stay defined in `karma.conf.js` or CI dies with `Cannot load browser "ChromeHeadlessNoSandbox": it is not registered!`.
- E2E (Playwright): `npx playwright test` — see `e2e/` and `playwright.config.ts`.
- Tailwind's `content` glob is `./src/**/*.{html,ts}`, so class names only exist in templates get purged. daisyUI themes are `night` + `cupcake` and **no `data-theme` is set anywhere**, so daisyUI's own components render dark — use them only on the older daisyUI-styled screens, and the `syp-*` classes on the redesigned ones.

## Two design systems, pick by screen

- The redesigned screens (dashboard, expenses, categories, scan-receipt, cash-flow, envelopes) use the `syp-*` classes from `src/syp-theme.css` — light, custom, with a hand-rolled select (`.syp-select`) and input (`.syp-input`).
- `expense.component.*` and `receipt.component.*` are the **old** daisyUI-styled screens (`btn btn-sm btn-info`). They are **not routed** — `/expense` and `/receipt` redirect to `/expenses` and `/scan-receipt` — so they are effectively dead code. Change them only to keep them compiling and consistent.

## Gotchas that will burn you

- **Syncfusion's Angular wrappers have empty `ControlValueAccessor` stubs.** `@syncfusion/ej2-angular-dropdowns`'s `DropDownListComponent.registerOnChange()` / `writeValue()` are empty bodies, so `[(ngModel)]` on `<ejs-dropdownlist>` silently does nothing — no error, the field just never updates. Same shape in the other `ej2-angular-*` wrappers. **Check the wrapper's `.mjs` before trusting any `[(ngModel)]` / `formControlName` on a Syncfusion component.** The category pickers are now native `<select>` elements for exactly this reason; do not reintroduce `ejs-dropdownlist`.
- **Syncfusion `ejs-numerictextbox` / `ejs-datepicker` only emit `change` on blur.** A Playwright `fill()` never reaches the component — you must `fill()` then `press('Tab')`.
- **Each `ejs-numerictextbox` renders a hidden mirror input** (`input.e-numeric-hidden`). Target the visible `input.e-numerictextbox` or Playwright fails with a strict-mode violation.
- **`computed()` signals never re-evaluate when the fields they read are plain class fields.** `canSave` / `computedAmount` on the expense form are plain **getters** on purpose: with default (zone) change detection a getter re-evaluates on every CD cycle, whereas a `computed()` would cache its first (empty) result forever and keep the button disabled. Don't "modernise" them back to `computed()` unless the form fields become signals too.
- **`[value]` on a `<select>` whose `<option>`s come from `@for` silently shows the first option.** Angular applies the select's bindings *before* the child option views exist, so `select.value = 'amount-desc'` matches nothing, the value is discarded, and the control falls back to the first option. It looks fine on first render only when the bound value happens to be that first option. Bind `[selected]="option.key === current()"` on each `<option>` as well (see `#ex-sort` / `#rc-sort` on `/expenses`), or use `[ngModel]`. Symptom seen here: the sort control read "Date · latest first" while the rows were ordered by amount.
- **The auth token is stored as a JSON *string*, not an object.** `StorageService.saveUser()` is called with the token itself, so `localStorage["auth-user"]` is `"\"eyJ...\""`. Read it with `JSON.parse(raw)` and handle the string case — `JSON.parse(raw).token` is `undefined`.
- **The service worker is enabled in production** (`provideServiceWorker('ngsw-worker.json')`). After a deploy the browser may serve a cached `ngsw-worker.js` / asset bundle; when a fix appears not to land, check `navigator.serviceWorker.controller` and the `ngsw:/:db:<hash>:assets:app:cache` cache names before assuming the deploy failed. The Angular bundle filename is content-hashed, so a new deploy normally invalidates it.
- `authInterceptor` logs `authToken found` on **every** request. Noisy but harmless; it is a cleanup candidate.
- **`syp-theme.css` styles a `.syp-*` block as a whole (e.g. `.syp-flow { display: flex; align-items: center }` with legacy fixed widths); when a page restyles the same classes in its scoped component CSS, it must ALSO redefine the container and the properties it doesn't list** — scoped selectors win on what they set, but the theme's container/display/width rules still apply. Cause of the cash-flow "Where the … went" horizontal scroll: theme's flex strip + `align-items: center` shrank every row to content width (~88px) and pushed page scrollWidth to 1201px even though the row grid CSS was deployed and correct. Fix in `cash-flow.component.css` by restating `.syp-flow { display: flex; flex-direction: column; align-items: stretch; padding: 0 }` and `width: auto` on the theme's fixed-width children. Verify such UI bugs with real measurement (Playwright: compare `document.documentElement.scrollWidth` vs `innerWidth`, then walk elements by `getBoundingClientRect().right` — NOT by width; sorted-by-width scans hide narrow elements parked far right).
- `src/environments/environment.development.ts` points at `https://localhost:7219` (the local API). `environment.ts` (production) is overwritten by the build script — never hand-edit it expecting it to stick.
- **The receipt-scan model choice is stored on the server, per account.** `ReceiptModelService` writes it through `SettingsService` to `PUT /api/Settings/ReceiptScanModel` (table `Settings`, key `ReceiptScanModel`, value JSON-quoted), and `loadFromServer()` re-reads it on every sign-in — that is what keeps the selection after sign-out and across devices. `localStorage` (`syp-receipt-model` = `{ model, source, savedAt }`, `syp-receipt-model-tests` = last verdict per model) is only a **cache**: it makes the choice available before the first request and while offline. `source: 'manual'` is never replaced by the startup sweep; only `null` or `'auto'` are — and an `'auto'` winner is **not** written to the server, so a probe in one browser cannot overwrite another device's explicit choice. The sweep runs from `LayoutComponent.ngOnInit` (2 s delay, account value loaded first) and stands down while a scan is in flight.
- **Settings needs the API deployed first.** `/api/Receipt/Models`, `/api/Receipt/Probe` and the `/api/Settings` CRUD are what the page needs; an older API answers 404 and the page shows "deploy the API". The dropdown lists only models whose `supportsGenerateContent` is true, and the Test button sends `strict=true` so the server's fallback chain cannot make a dead model look healthy. "Use server default" issues `DELETE /api/Settings/ReceiptScanModel`.
- **The receipt softcopy is a second request after the save.** `ScanReceiptComponent.save()` posts the receipt, then uploads the photo against the returned id. Once the upload fails the receipt already exists, so `savedReceiptId` + `storePhoto()` retry the **photo only** — calling `save()` again would duplicate the receipt. It is also **opt-in**: `savePhoto` (the checkbox on the save step) must be ticked or `storePhoto()` skips the upload and the receipt is saved without a photo. PDFs are read but not stored, and the save step says so.
- **`ReceiptImageService.upload()` must not send a `Content-Type` header.** The browser has to set the multipart boundary; copying the JSON header the other services use turns the upload into a 400 with no useful message.
- **The photo viewer is gated by `hasImage` on `ReceiptDto`.** `GET /api/Receipt` returns it, so the receipts view shows the eye button without a URL request per row. Photos are only reachable through `GET /api/Receipt/{id}/image/url` (a 5-minute presigned URL), so the viewer refetches once when an `<img>` fails — a modal can outlive the URL.
- **`navigator.onLine` cannot see the API going down.** It reports the *device's* interface, so it stays `true` while Render is asleep, booting, or answering 502 — which is why the old navbar's "Online/Offline" pill was wrong. Reachability lives in `ApiHealthService` (`GET {apiUrl}/health`, three states: online / waking / offline) and renders through `<app-api-status>` in the phone app bar and the desktop rail. `/health` is anonymous and dependency-free, so a CockroachDB outage still reports the API as reachable.
- **Any API-health probe must use raw `fetch`, never `HttpClient`.** `offlineInterceptor` answers a failed GET from its IndexedDB cache, so an `HttpClient` probe reports "online" during an outage. Raw fetch also skips `authInterceptor`'s bearer header and its `authToken found` log.
- **The API has no `/me` endpoint, so "who is signed in" is read from the token claims** (`_helpers/jwt.ts`: `unique_name`, `email`, `nameid`, `iat`, `exp`). Display only — the API verifies the token on every request. `StorageService.saveUser()` is called with the token itself, so `auth-user` holds a JSON *string* and `getUser()` hands back the bare JWT.
- **The phone app bar's account button opens a menu (Profile / Log out); it no longer signs out on tap.** An accidental thumb in the corner used to end the session. The menu is plain `syp-*` markup with `aria-haspopup`/`aria-expanded` and closes on outside-click or Escape — don't reintroduce daisyUI's `dropdown` here.
- **Native `type="date"` fields need the stretched-indicator rule; `appearance: none` (from `.syp-input`) leaves Chrome's calendar button as a ~20px corner glyph.** Clicking the rest of the field then only places a caret and no calendar opens — read as "the date field is broken". `syp-theme.css` stretches `::-webkit-calendar-picker-indicator` over the whole field (`position: absolute; inset: 0; opacity: 0`) and paints its own glyph, so every click opens the picker; keep that block when restyling date inputs, and remember a mouse can no longer drop a caret into a segment (Tab + typing still works). Firefox has no such pseudo-element and keeps its own button.

## The date contract with the API

`Expenses.ExpenseDate` is `timestamp with time zone`. Npgsql refuses to write a
`DateTime` whose `Kind` is not `Utc`, and a JSON date-only string deserialises
with `Kind=Unspecified` → the insert fails with a 500.

So the API payload must carry an explicit instant: use **`isoUtcDate()`** from
`src/app/_helpers/money.ts` (`yyyy-MM-ddT00:00:00.000Z`), not `isoDate()`
(`yyyy-MM-dd`, which is only for `<input type="date">`). The API also normalises
an Unspecified date server-side, but the client should still send a UTC value.

The ledger's day filter (`#ex-date-filter` on `/expenses`) compares the row's
**local calendar day** — `isoDate(row.date)`, the same day the Date column prints —
not the UTC day. Rows are stored at UTC midnight, so a UTC compare would disagree
with the visible date either side of Greenwich; keep it local rather than "fixing" it.

## Money & currency

Every amount goes through **`money()` / `moneyExact()` / `moneyNegative()`** in
`src/app/_helpers/money.ts`. There is no `currency` pipe anywhere.

- The default is the **Bangladeshi taka, rendered as a suffix with no gap** —
  `money(1000)` → `1,000tk`. Prefix currencies (`$1,000`) come from the same code
  path, so never hand-write a symbol into a template.
- **The active currency is a module-level `signal` in `money.ts`, and the
  formatters read it while they run.** That is what lets the 90-odd
  `{{ money(x) }}` call sites repaint on a currency change with no pipe and no
  `detectChanges()` — the template becomes a consumer of the signal.
  `money.reactivity.spec.ts` is the proof; keep it passing.
- **`CURRENCY_SYMBOL` no longer exists.** If a template needs just the symbol
  (e.g. a `Monthly limit (tk)` label), import the **function** `currencySymbol()`
  and call it — a constant cannot follow a runtime change (that is why
  `budgets.component.ts` holds `readonly currencySymbol = currencySymbol;`).
- The catalogue (`CURRENCIES`) lives in `money.ts`, client-side only: code, label,
  symbol, `prefix`/`suffix`, and whether a space goes in. Adding a currency is a
  client change; the API stores a bare 3-letter code and never formats money.
  An unknown code renders **as the code** (`1,000 XYZ`), never as a borrowed symbol.
- The choice is account-wide: `CurrencyService` reads/writes the `Settings` key
  `Currency` (`PUT /api/Settings/Currency`) and mirrors it in
  `localStorage['syp-currency']` as a paint-first cache. `load()` runs from
  `AppComponent` (before sign-in, so it usually 401s and keeps the cache) and
  again from `LayoutComponent`'s delayed `startup()` and `SettingsComponent`.
- **Server is truth, and "no stored value" means the default** — that is what
  makes "reset to taka on every device" true. A failed *request* keeps the current
  currency (offline/signed-out); a failed *write* leaves the switch applied and
  reports that it did not sync, rather than silently reverting.
- A `<select>` using `[ngValue]` writes DOM values like `"1: 'USD'"`, so
  Playwright must `selectOption({ label: '…' })` — `selectOption('USD')` times out.

## Deploy

- **Web**: pushing to `main` runs `.github/workflows/ci.yml` (build + audit + karma tests) — it has **no deploy step**. The site is deployed by Vercel's GitHub integration on push. A green CI run does not mean the site is updated; verify by fetching the site's `index.html` and comparing the `main-<hash>.js` filename, then re-fetch the bundle and grep it for your change.
- **API**: pushing to `main` in `../FinanceManagerApi` runs `CI/CD` — build, test, push the Docker image, apply EF migrations to CockroachDB, then notify Render. It has been failing often enough that a stale image on Docker Hub is normal; check the run before assuming a change is live.
- Production hosts: web `https://financemanager.muhit.dev`, API `https://fmapi.muhit.dev`. The API talks to a CockroachDB Cloud cluster (`weird-gorilla-7085.8nk.gcp-asia-southeast1.cockroachlabs.cloud:26257`, db `financedb`, user `musarrat`) — the password lives in the API repo, never in this repo. Note the API repo's `FinanceManagerApi/CockroachConnect.txt` holds a **stale** password; use the API repo's `scripts/check-sequence.py` / `scripts/probe-api.py`, which try several sources and pick the one that authenticates.

## Project scripts (`scripts/`) — reuse these, don't recreate them

- **`scripts/verify-deployed.py`** — what is actually live on the site. Prints the deploy time and the content-hashed bundle name, then checks markers inside it:
  ```
  python scripts/verify-deployed.py --grep "get canSave(){return this.title.trim().length>0" --not-grep "ejs-dropdownlist"
  ```
  `--grep` = must be present, `--not-grep` = must be absent (for removed code). Use this instead of hand-fetching `index.html` and grepping the bundle.
- The Playwright specs live in `e2e/` — see "E2E conventions" below.

## Project skills (`.opencode/skills/`)

- **`financemanager-e2e`** — drive the app in a real browser: login, the Add expense flow, reading the component state, cleaning up test rows.
- **`angular-syncfusion-forms`** — why a Syncfusion control silently does nothing, and how to replace it with a native element.
- **`financemanager-deploy`** — push → pipeline → verify for both repos, and how to tell a stale service worker from a failed deploy.

Load them with the `skill` tool by name.

## E2E conventions (`e2e/`)

- `playwright.config.ts` sets `baseURL` from `BASE_URL` (defaults to the deployed
  site) and `testDir: './e2e'`. The API host is separate — the tests read
  `API_URL` (defaults to `https://fmapi.muhit.dev`) for direct API calls.
- Login is a real form fill: `#email` + `#password`, then `form button[type="submit"]`.
  The API URL is `api/Authentication/login` (no trailing path variant).
- **Local dev account: `dev@syp.local` / `devpass123`.** It is the account the API repo's
  `./db-seed.ps1` seeds dummy data for, so a local run needs it if the screens should have
  rows. Register it with `POST /api/Authentication/register` after `./db-fresh.ps1`, then
  run the seeder. Local only — never reuse it anywhere deployed.
- Wait for the category list before asserting on option counts — the categories
  arrive over the API, so the select briefly has only its placeholder option.
- `page.locator('text=...')` matches **both** the mobile list and the desktop
  grid rendering of the same row, and one of them is hidden by CSS. Use
  `.first()` and assert on `state: 'attached'`, not visibility.
- The e2e test creates a real expense and deletes it again via
  `DELETE /api/Expense/Delete/{id}`; always leave the ledger clean.
