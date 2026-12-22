# AGENTS.md — Gofio Agenda

File di regole condivise per Cursor agents e Build Lead.

## Regola per gli agenti

- Leggi questo file prima di ogni lavoro.
- Quando cambi qualcosa che riguarda deploy, database, migrazioni, variabili d'ambiente o il flusso di lavoro, aggiorna `AGENTS.md` nella stessa PR.

## Stack

- Frontend: Vite + React (MPA: Spanish marketing landing at `/` + app under `/app/`)
- Landing: static HTML/CSS/JS (`landing/`), Outfit + Fraunces via `@fontsource` (no Google Fonts)
- API: Express + Prisma in `/server`
- Database: PostgreSQL
- Su Vercel si usa il preset **Services**: il servizio app serve `/*`, il servizio server serve `/api/*`
- Analytics: Vercel Web Analytics only (technical measurement; no marketing cookie banner in this phase)

## Multi-tenant routing

- L'app è mobile first; su desktop si mostra identica in colonna centrata, mai schermate di blocco
- `/` — Marketing landing (Fase 1, Spanish default + ES/EN switcher in top `site-header` nav, shares `agenda.locale` with the app); `<meta name="robots" content="noindex">` until public launch
- `/app/` — anonymous Studio Teal customer calendar (booking-first; owner login via bottom «¿Eres el negocio? Entrar»). Vite `base` `/app/`, entry `app/index.html`. Logged-in owners land on their agenda after sign-in.
- `/registro` — multi-step Spanish self-service trial signup (SPA → `app/index.html`); legacy `/app/?signup=1` redirects here
- `/<slug>` — customer booking for that business (`GET /api/business/by-slug/:slug`). Canonical public URL: `https://agenda.gofio.app/<slug>`. `/reserva/<slug>` is removed. Reserved first segments (`app`, `api`, `demo`, `registro`, `reserva`, `admin`, `assets`, `landing`, static files) are not treated as a business slug. `agenda.gofio.app` still needs to be attached on the Vercel project plus DNS; until then preview hosts serve `/<slug>` and the ready screen still shows the production URL text.
- `/demo`, `/demo/negocio`, `/demo/cliente` — Fisioterapia Alisio interactive sandbox (Fase 2): landing CTAs go to **`/demo` chooser** («Probar como cliente» / «Probar como negocio»); dual-frame only via `/demo?split=1`. `POST /api/demo/start` + `/api/demo/session`; JWT ticket 24h in URL hash + `sessionStorage` (`agenda.demoTicket`) so landing → `/demo` → role routes reuse the same sandbox in one browser; session token in memory only (never localStorage)
- Desktop phone column: `.app-shell` max `--app-column-max` / `APP_COLUMN_MAX_PX` (430px), full viewport height, brand-neutral side background; outer frame has `transform` (fixed containing block) and **no** overflow — page scroll is `.app-shell__scroll`; `#app-portal` (sheets/toasts) is a direct child of the frame outside the scroller. ES/EN language switcher sits in normal page flow at the top of the scroller (not fixed/sticky/overlay) so it scrolls away with the page; demo routes hide it. Dual-frame `/demo` uses `AppShell wide` and must not replace the normal app column. Use `getAppScrollRoot` / `getAppScrollTop` when reading scroll position on wide viewports.
- Demo tenancy: JWT claim `demo:true` → `enforceDemoIsolation` on `/api` rejects **403** any read/write whose `businessId` (path/body) or appointment/type/specialist id resolves outside the sandbox (`server/src/demoIsolation.ts`; regressions via `npm test` in `/server`: `demoIsolation.test.ts`, `signup.test.ts`, `customerOtp.test.ts`)
- CI: `.github/workflows/ci.yml` Postgres 16 + `SIGNUP_OPEN=true` runs those suites against a live API; also `npm run test:app-shell` + `test:desktop-column` (1440×900 phone column, no block screen)
- Studio Teal reserved slug: `studio-teal` (production demo business; do not rename beyond slug backfill)
- Public assets under the app use `import.meta.env.BASE_URL` via `src/lib/assets.ts` (`assetUrl`)
- Landing leads: `POST /api/leads` (zod + IP rate limit + RGPD consent required) → `Lead` table

## Vercel

- Progetto: `prj_82GM3ahedt4OZAZqMVR9iihdCTPf`
- Team: `ptrckdvcc`
- Piano: Hobby (non attivare piani a pagamento)
- Produzione `gofio-agenda.vercel.app` è pubblica
- Anteprime e URL dei singoli deploy sono protetti dal login Vercel
- URL anteprime: `gofio-agenda-git-<branch>-ptrckdvcc.vercel.app` (barre del nome branch → trattini)
- Nomi branch lunghi: Vercel tronca l’alias git (limite DNS 63 caratteri per label). Non inventare l’URL dalla branch intera — usare l’alias reale del deploy (`vercel` / deployment aliases), es. `…-font-size-f7f6-…` può diventare `…-font-84b44c-…`. In alternativa l’URL `*.vercel.app` del singolo deploy
- Preferenza Patrick: aprire i link di anteprima Vercel nella preview in-app di Cursor; dopo le PR di feature, inviargli l'URL di anteprima (quello reale, non uno ricostruito)

## Database

- Neon Postgres gratuito collegato da Vercel Storage
- **Production** store: `neon-pink-coin`, regione `fra1`
- **Preview** store: `gofio-agenda-preview` (Preview env only) — DB separato, stesso schema/seed
- Stessi nomi di variabili (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, …) con **valori diversi** per Production vs Preview
- **Mai** puntare le anteprime al database di produzione
- **Mai** abilitare Neon deployment branching (Neon Free: max 10 branch; i branch per anteprima hanno riempito il limite → «Resource provisioning failed» il 7 dicembre 2026)
- Variabili (solo nomi): `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (diretta, `directUrl` Prisma), `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `DEMO_OWNER_PASSWORD` (sensitive; required for seed — never log), **`CRON_SECRET` required** for daily cron (`Authorization: Bearer …` only — `x-vercel-cron` alone is rejected; missing secret → 401), `BLOB_READ_WRITE_TOKEN` (Vercel Blob store `gofio-agenda-blob` / `fra1` — specialist profile photos; auto-wired for Production + Preview; without it uploads fall back to compact data URLs in Postgres for local/CI), optional `RESEND_API_KEY` / `MAIL_FROM` / `SIGNUP_NOTIFY_EMAIL` (signup + trial emails; production signup requires Resend; without it `sendMail` logs masked recipient + subject only), optional `SIGNUP_OPEN=true|false` overrides `landing/indexation.json` flag, optional `WHATSAPP_OTP_PROVIDER` / `SMS_OTP_PROVIDER` (unused until a real messenger is wired in `getOtpMessenger` — env alone does not open production signup), optional `CUSTOMER_OTP_REQUIRED` (default true — leave unset; see Launch checklist), optional Stripe (sandbox on Preview only until go-live — see **Stripe Billing**): `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_MONTHLY`, optional `PAYMENTS_OPEN=true|false`, optional `STRIPE_TAX_ENABLED=true|false`
- Account Neon nato da Vercel con email privata Apple → console Neon non raggiungibile; gestione solo da Vercel Storage

## Migrazioni

- `server/scripts/vercel-build.sh`: marca `0_init` come applicata solo se la tabella `Business` esiste e `0_init` non è registrata
- `migrate deploy` + seed (`src/seed.ts`) con `VERCEL_ENV=production` **o** `VERCEL_ENV=preview` (stesso flusso; DB diversi via env)
- Un `migrate deploy` fallito fa fallire il build (`set -e`); non lasciare il DB a metà in silenzio
- Seed idempotente: "Studio Teal" per telefono — su DB vuoto crea con password da `DEMO_OWNER_PASSWORD`; su DB già popolato non tocca `passwordHash` né altri owner fields (solo assicura slug `studio-teal`)
- Ogni migrazione nuova deve funzionare su DB vuoto e su DB già aggiornato
- `Business.slug` (unique): public booking key; Studio Teal → `studio-teal`
- `Business.isDemo` (default false), `status` (`trial`|`active`|`paused`|`past_due`|`canceled`, default `active`), `trialEndsAt?`, `email?` (unique when set), `ownerName?`, `nif?` (unique when set), `city` (default `""`), `maxSpecialists` Int default 5, optional Stripe ids (`stripeCustomerId?`, `stripeSubscriptionId?`, `stripeLastEventCreated?`) — see **Stripe Billing**
- `Specialist.active` (default true): soft-deactivate; create/reactivate rejected when active count ≥ `maxSpecialists` (existing over-limit studios untouched)
- `Specialist.photoUrl` (optional): circular avatar left of specialist name in booking chips, owner agenda/home lists, availability legend/toggles, type→specialist mapping, and Ajustes list. Owner uploads in **Ajustes → Horarios y especialistas** (`POST|DELETE /api/business/me/specialists/:id/photo`, client-resized JPEG ≤200KB). Storage: Vercel Blob public URL when `BLOB_READ_WRITE_TOKEN` is set; otherwise data URL in Neon (preview DB stays separate from production). Initials + specialist color when no photo. Regressions: `specialistPhoto.test.ts`
- One active specialist: hide that name on appointment cards/timeline items and hide the single specialist chip/legend above the customer and owner calendars (and the matching availability legend name). Two or more specialists keep the current name and selector behavior. Booking assignment still uses the sole specialist.
- Registro signup (`/registro`): multi-step Spanish flow (negocio → titular+WhatsApp OTP → términos → listo con «Accede a tu negocio»). Team and agenda are set later in Ajustes; signup uses default hours, sample services, and the owner as the first specialist. The ready screen shows the full clickable public booking URL (`https://agenda.gofio.app/<slug>`) above «Accede a tu negocio». It does not show the QR. Owner settings do not show the booking-link panel. A WhatsApp booking-link send to the owner needs a real messenger; production still uses FakeOtpMessenger. No email field. Gate = `signupOpen` ∧ **real** OTP messenger implemented (`server/src/signupOpen.ts` — production stays closed while `getOtpMessenger` returns `FakeOtpMessenger`). When closed: `/registro` shows only «Registro disponible muy pronto» (no step indicator, no mailto). Server **403** `SIGNUP_CLOSED` on mutating `/api/signup*`. Open APIs: `GET /api/signup/status`, `POST /api/signup/check-slug`, `/otp`, `/signup` — `/email-code` returns **410**. Trial 30d; booking slug generated from the business name; profession chips store the Spanish value and show EN/ES labels; OTP verified without consume then consumed in the create transaction. Signup creates a `GofioUser` (name, WhatsApp phone, password) and attaches the `Business` via `ownerUserId`. Owner login is WhatsApp phone + password against `GofioUser`. Customers stay phone-only on `Customer`. **preview/CI** use `FakeOtpMessenger` + `devCode`. `landing/indexation.json` is the single source (Vite generates `public/landing/indexation.json` at build; not committed)
- `OtpChallenge` table: hashed codes + expiry + attempts (signup phone/email + customer login) — not in-memory Maps
- Customer login: `POST /api/auth/customer/otp` + `/verify` (6-digit WhatsApp/SMS, no password); JWT **90d**; UI copy-code when `devCode` present (non-production)
- Paused trial: clear UI banner + read-only + export; public booking 404; mutations `TRIAL_PAUSED`; data kept **60 days** then deleted by daily cron (documented in `privacidad.html` / `terminos.html`)
- Specialist cap: create/reactivate check+insert in **Serializable** transaction with `SELECT … FOR UPDATE` on Business
- UI specialist limit copy (exact): «Tu plan incluye hasta 5 profesionales. ¿Necesitas más? Escríbenos»
- Demo sandboxes (`isDemo=true`, slug `demo-<hex>`): cloned Fisioterapia Alisio template (CP **35002**, 5 tipos, **2 especialistas**, `slotStartIntervalMinutes` **60**, availability editor default **1 hora**); fake phones `34555…`; JWT ticket 24h; session `demo:true` `24h`; no WhatsApp/SMS; forbidden: phone change, WhatsApp credentials, account delete; live cap ~200; IP rate limit on `/api/demo/start`; daily Hobby cron `GET|POST /api/demo/cleanup` also runs trial day-23/expiry emails + pause + 60d retention — **requires `CRON_SECRET` Bearer**; orphan customer delete hard-filtered to `34555*` phones. Real businesses keep availability editor default **15 min**.
- `Lead` table: landing contact requests (trial CTAs go to `/registro`, not the lead form)
- Booking link: `https://agenda.gofio.app/<slug>`. Owner settings do not show Copiar enlace or the QR panel.
- `Business.slotStartIntervalMinutes` (15|30|60, default 60): cadenza di inizio citas su booking + agenda; indipendente dalla durata dei tipi
- Disponibilidad cadence (`weekly` | `biweekly`, default `biweekly`) is stored inside `Business.availability` JSON as `"cadence"` (no separate column — historical choice when previews shared Neon)
- Cancel policy + generic waiting list also live in `Business.availability` JSON (`allowCancelWithin24h` default `false`, `showWaitingList` default `false`, `waitingList: [{ customerId, joinedAt }]`) — same JSON approach; `packAvailability` must preserve those keys. Customer cancel blocked in last 24h unless policy on; owner always can. Ajustes → «Cancelaciones y lista de espera» keeps the 24h cancel control and adds the waiting-list toggle (off by default). When `showWaitingList` is false, owner home and customer booking hide the waiting list and the stored list is emptied (turning it off again does the same). Waiting list auto-removes on customer book or owner-created cita for that customer. Demo sandboxes keep the waiting list off (`showWaitingList: false`): owner home hides «Lista de espera», and Ajustes → «Cancelaciones y lista de espera» shows the option off. Real businesses keep their own waiting-list setting.
- Phone UI display (`formatPhoneDisplay`): always use `+` when a country prefix is shown; if the number’s country matches the business default calling prefix (Ajustes), omit the prefix and show national only. WhatsApp `wa.me` links keep full E.164 digits.
- Owner customer directory (`GET /api/business/me/customers`): only customers with an appointment at this business **or** an entry on its waiting list. Walk-ins with no phone never create a Customer and do not appear in Nueva cita / Lista de espera pickers. **Intentional:** `Customer` has no business link in the schema — someone who registers via `/<slug>` but never books and never joins the waitlist is not listed. Leave as-is until a Business↔Customer relation exists.
- `AppointmentType.specialistIds` (`String[]`, default `[]`): specialists allowed for that cita type; empty = all. Customer/public booking enforces the mapping; owner create and change-specialist may force any active specialist. Preview DB migrates on preview deploy; production still needs migrate on merge to `main`

## Landing / company config

- `landing/company.json` is the **single source** for legal/contact data. Vite plugin `scripts/vite-landing-inject.ts` injects `{{company.*}}` into landing + legal HTML (JSON-LD, footer, contact, aviso/privacidad/cookies/términos) and syncs `public/landing/company.json`
- Current values are **fake** until launch — Gofio Software S.L., NIF B00000000, Calle del Ejemplo 1, 35002 Las Palmas de Gran Canaria, hola@gofio.app, +34 928 000 000
- `landing/indexation.json` → `publicLaunch` (default `false`) + `signupOpen` (default `false`) + `paymentsOpen` (default `false`). Single source; Vite writes `public/landing/indexation.json` at build (gitignored). `publicLaunch` drives meta robots + `public/robots.txt`; `vercel.json` `X-Robots-Tag` must stay in lockstep. `signupOpen` is the flag third of the registro gate (flag ∧ real OTP messenger ∧ mail). `paymentsOpen` gates Stripe Checkout/Portal (like signup — closed in production until Patrick flips it)
- Marketing copy: price upsell «¿Más de 5 profesionales? Escríbenos»; trial «Prueba 30 días gratis · Sin tarjeta · Sin permanencia»; landing trial CTAs → `/registro`; contact keeps mailto in the aside (no «o escríbenos» next to Empieza la prueba gratis). When signup closed, `/registro` shows only «Registro disponible muy pronto»
- Audience: small appointment businesses (1–5 pros), multi-profession (not physio-only); demo example remains Fisioterapia Alisio
- Phone mockup screenshots: `scripts/screenshots.ts` (Playwright → WebP via sharp, local only — **not** in Vercel build); demo sandbox against `SCREENSHOT_BASE_URL` (default production). Landing art (also local-only): `scripts/pain-illustrations.ts` → `pain-*.webp`; `scripts/step-illustrations.ts` → `step-*.webp`
- No fake stats or testimonials on the landing (testimonials block hidden / omitted)

## Launch checklist (do in order — do not flip flags early)

1. **Real WhatsApp/SMS OTP messenger** — implement a real provider class and flip `REAL_OTP_MESSENGER_IMPLEMENTED` in `messaging.ts` so `getOtpMessenger` returns it (env hooks alone never open production — today always `FakeOtpMessenger`). Until then production `isOtpMessengerConfigured()` is **false**.
2. **Open signup (production)** — set `landing/indexation.json` `signupOpen: true` **and** (optional) Vercel Production `SIGNUP_OPEN=true`, after step 1. **Preview** auto-opens the flag when `VERCEL_ENV=preview` (FakeOtpMessenger E2E). Confirm `GET /api/signup/status` → `open: true` (flag ∧ messenger). Keep `CRON_SECRET` set. Owner signup no longer uses email codes.
3. **Remove CDN noindex** — delete the `X-Robots-Tag: noindex, nofollow` headers block from `vercel.json`.
4. **Public indexation** — set `landing/indexation.json` `publicLaunch: true` and rebuild so meta robots + `public/robots.txt` Allow. Skipping step 3 leaves the site noindexed at the CDN even after this flag.
5. **Fake company data** — replace `landing/company.json` with the real legal entity before public marketing.
6. **Reminders** — WhatsApp/SMS appointment reminders must work for real (landing may describe them while `noindex` remains).

### CUSTOMER_OTP_REQUIRED (prepared, do not set yet)

- Default **true** (unset = OTP required for customer login / `/<slug>`).
- If set to `false`/`0`, prod keeps the old phone-only customer login so `/<slug>` works until a real OTP provider is live.
- **Risk:** phone-only mode issues a session from the number alone (anyone who knows/guesses a customer phone can open their booking session). Prefer leaving the env unset until the provider is ready; do **not** set this var in Vercel as part of routine deploys.

### OTP rate limits (DB-backed)

- Phone sends (customer + owner signup): max **3 / phone / 15 min** and **10 / phone / day** via `OtpSendLog` (resend appends; does **not** reset counters). HTTP **429** with Spanish `OTP_RATE_15M` / `OTP_RATE_DAY`.
- Owner signup uses WhatsApp phone OTP only (`purpose: signup_phone`). `/api/signup/email-code` returns **410**.
- Verify: max **5** attempts per code; then Spanish `OTP_ATTEMPTS` and a new send is required.
- Daily cron deletes `OtpChallenge` rows with `expiresAt` older than 24h (and stale send logs).
- Specialist create/patch: Serializable + `FOR UPDATE` with explicit `maxWait`/`timeout`; retries on Prisma `P2034`/`P2028`, then **409** `SPECIALIST_CONFLICT` (Spanish «No se pudo guardar, inténtalo de nuevo») — never 500 for those.

## Stripe Billing

Monthly SaaS subscription for gofio.app / agenda. Prefer Stripe Checkout + Customer Portal + signed webhooks (no custom card form). **Do not** put live/sandbox secret keys in the repo or agent chat; Patrick wires Preview/Production env. Agents mock the Stripe SDK in tests. No Stripe MCP in this environment — follow [docs.stripe.com](https://docs.stripe.com/billing/subscriptions/build-subscriptions).

### Product & price

- Source of truth for amount: `landing/company.json` `priceMonthlyEur` (**29** €/mes today). Marketing copy: «IGIC no incluido», hasta `maxProfessionals` (5).
- One Product (`agenda` monthly) + one recurring Price `EUR` / month / unit_amount = `priceMonthlyEur * 100`.
- Price id in env: `STRIPE_PRICE_ID_MONTHLY` (never hardcode). Idempotent script `server/scripts/stripe-ensure-products.ts` (Patrick runs with sandbox `STRIPE_SECRET_KEY`) creates/looks up product+price by lookup_key `agenda_monthly` and prints the price id — agent does **not** call Stripe with real keys.
- Landing / términos stay «Sin tarjeta» for the 30-day trial; card is collected when the owner chooses «Activar suscripción» from day 25 (or after trial). Checkout starts billing after trial end via `subscription_data.trial_end`, or immediate pay if the trial already ended.

### Trial vs Stripe

- App trial stays **card-free** (existing signup → `status=trial`, `trialEndsAt` +30d). No Stripe Customer/Subscription during trial until Checkout.
- Checkout opens **5 days before** `trialEndsAt` (day 25 of 30), not only after day 30. Days 1–24: home trial banner after the window opens; `POST /api/billing/checkout` → **403** `BILLING_CHECKOUT_WINDOW`. After expiry (`paused` / `canceled`) checkout stays available so the owner can pay immediately (`trial_end` omitted). Owner settings do not show a Suscripción hub item or billing screen. Stripe APIs and stored billing ids stay.
- During the last 5 days of trial (or on owner CTA after the window opens): Checkout Session `mode=subscription`, one line item = `STRIPE_PRICE_ID_MONTHLY`, create-or-reuse Customer with `metadata.businessId`, attach `Business.nif` as Customer tax id (Stripe type `es_cif` covers Spanish NIF and CIF).
- Success → webhook provisions `stripeCustomerId` + `stripeSubscriptionId` and sets `status=active`.
- Customer Portal for card update, invoices, cancel (`POST` portal session → redirect). Demo businesses (`isDemo`) never hit Stripe.

### Status mapping (Business.status)

| App status | Meaning | Access |
| --- | --- | --- |
| `trial` | Free trial, no paid sub | Full (existing) |
| `active` | Stripe sub `active` / `trialing` after Checkout | Full |
| `past_due` | Stripe `past_due` (dunning) | Full + Spanish banner; urge Portal |
| `paused` | Trial expired **without** Checkout (existing cron) | Read-only + export; booking 404; `TRIAL_PAUSED` |
| `canceled` | Stripe `canceled` / `unpaid` terminal | Same access as `paused` (`TRIAL_PAUSED` / billing-canceled UX) |

Webhook (raw body + `STRIPE_WEBHOOK_SECRET` signature; reject unsigned / missing → 400; handler throw → **500** for Stripe retry): `checkout.session.completed`, `customer.subscription.updated|deleted`, `invoice.paid|payment_failed`. Idempotent `StripeEvent` insert **+** handler in one `$transaction` (rollback on failure). Out-of-order: `Business.stripeLastEventCreated` ignores older `event.created`; revive paths also `subscriptions.retrieve` as truth.

### Tax & invoices (Canaries)

- Seller is Canary Islands (Las Palmas) — local tax is **IGIC**, not peninsular **IVA**. Landing already says «IGIC no incluido».
- Stripe Tax `automatic_tax.enabled` **only** when `STRIPE_TAX_ENABLED=true` (**default off**). Tax ID collection still on; Customer tax id type Stripe `es_cif` for company CIF **and** personal NIF/DNI (Stripe has no separate customer `es_nif`). Log `createTaxId` errors (do not swallow silently); sync NIF on Checkout customer ensure.
- Do not assume Stripe Tax maps ES→IVA correctly for Canarias until Patrick completes Stripe Tax registrations.

### Feature gate (payments closed by default)

- `isPaymentsOpen()` = flag (`paymentsOpen` / `PAYMENTS_OPEN`) **∧** `STRIPE_SECRET_KEY` **∧** `STRIPE_WEBHOOK_SECRET` **∧** `STRIPE_PRICE_ID_MONTHLY`. Missing any key → report `paymentsOpen: false` on status/payments-open; Checkout/Portal **403** `PAYMENTS_CLOSED` («Los pagos estarán disponibles muy pronto.»).
- Checkout: `trial_end = max(trialEndsAt, now+48h+10s)`; store open `stripeCheckoutSessionId` and **expire** it on double-click before creating another; already `active`/`past_due` → Portal or **409** `BILLING_ALREADY_SUBSCRIBED`. If `checkout.session.completed` brings a **different** sub while one is already active → cancel the new sub and log (keep existing). Wrap Checkout/Portal create failures → **503** `BILLING_UNAVAILABLE`. Live `subscriptions.retrieve` runs **before** the Prisma transaction.
- Preview may set flag + sandbox keys; **agent never writes Vercel env**.

### API surface (owner JWT unless noted)

- `GET /api/billing/status` — `{ paymentsOpen, status, trialEndsAt, hasStripeCustomer, priceMonthlyEur, … }`
- `POST /api/billing/checkout` → `{ url }` Checkout Session (subscription) or Portal if already subscribed
- `POST /api/billing/portal` → `{ url }` Billing Portal (requires `stripeCustomerId`)
- `POST /api/stripe/webhook` — Stripe signature; no owner auth

### Schema / migrations

- Additive: `Business.stripeCustomerId`, `stripeSubscriptionId`, `stripeCheckoutSessionId`, `stripeLastEventCreated`; `StripeEvent` `{ id, type, createdAt }`. Safe on empty + migrated DBs.

### Tests & ops

- Mock Stripe; cover paymentsOpen matrix (flag×key×webhook×price) under `VERCEL_ENV=production`, signature missing/invalid, transactional fail+retry, out-of-order deleted then stale updated/paid, already-subscribed Checkout.
- `run-tests.sh` + CI. Keep `STRIPE_TAX_ENABLED` off until tax registration. Owner settings do not include a Suscripción screen.

## Flusso di lavoro

- Ogni funzionalità su suo branch con sua anteprima
- Più funzionalità aperte ok se non toccano la stessa parte dell'app; modifiche collegate (es. calendario) in unica lista numerata sullo stesso branch
- Stacked phase PRs OK; Build Lead merges after verifying previews — Grok Build never merges
- Merge in `main` solo dopo che Patrick / Build Lead ha scritto «ok, merge»
- Dopo ogni merge: verificare deploy produzione READY e `/api/health` → `{"ok":true}`
- Raggruppare le correzioni della landing e le modifiche piccole in un unico commit e push per giro, per non superare i 100 deploy al giorno del piano Hobby di Vercel.

## Errori da non ripetere

- **7 dicembre 2026**: lo script di build segnava sempre `0_init`; su DB nuovo vuoto le tabelle non venivano create e le migrazioni restavano bloccate (`P3018`, poi `P3009`). Prima di cambiare build/DB, verifica DB vuoto e DB aggiornato.
- I branch Neon di anteprima hanno riempito il limite 10 free → «Resource provisioning failed»
