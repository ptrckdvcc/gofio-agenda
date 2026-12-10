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

- `/` — Spanish marketing landing (Fase 1); `<meta name="robots" content="noindex">` until public launch
- `/app/` — owner login + agenda (Vite `base` `/app/`, entry `app/index.html`)
- `/reserva/:slug` — customer booking for that business (`GET /api/business/by-slug/:slug`)
- `/demo`, `/demo/negocio`, `/demo/cliente` — Fisioterapia Alisio interactive sandbox (Fase 2): `POST /api/demo/start` + `/api/demo/session`; JWT ticket 24h in URL hash + `sessionStorage` (`agenda.demoTicket`) so landing «Probar como negocio/cliente» and `/demo/*` reuse the same sandbox in one browser; session token in memory only (never localStorage)
- Demo tenancy: JWT claim `demo:true` → `enforceDemoIsolation` on `/api` rejects **403** any read/write whose `businessId` (path/body) or appointment/type/specialist id resolves outside the sandbox (`server/src/demoIsolation.ts`; regressions via `npm test` in `/server`: `demoIsolation.test.ts`, `signup.test.ts`, `customerOtp.test.ts`)
- CI: `.github/workflows/ci.yml` Postgres 16 + `SIGNUP_OPEN=true` runs those suites against a live API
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
- Variabili (solo nomi): `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (diretta, `directUrl` Prisma), `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `DEMO_OWNER_PASSWORD` (sensitive; required for seed — never log), **`CRON_SECRET` required** for daily cron (`Authorization: Bearer …` only — `x-vercel-cron` alone is rejected; missing secret → 401), optional `RESEND_API_KEY` / `MAIL_FROM` / `SIGNUP_NOTIFY_EMAIL` (signup + trial emails; without Resend, `sendMail` logs masked recipient + subject only — never OTP/NIF/phone/email body), optional `SIGNUP_OPEN=true|false` overrides `landing/indexation.json`, optional `CUSTOMER_OTP_REQUIRED` (default true — leave unset; see Launch checklist)
- Account Neon nato da Vercel con email privata Apple → console Neon non raggiungibile; gestione solo da Vercel Storage

## Migrazioni

- `server/scripts/vercel-build.sh`: marca `0_init` come applicata solo se la tabella `Business` esiste e `0_init` non è registrata
- `migrate deploy` + seed (`src/seed.ts`) con `VERCEL_ENV=production` **o** `VERCEL_ENV=preview` (stesso flusso; DB diversi via env)
- Un `migrate deploy` fallito fa fallire il build (`set -e`); non lasciare il DB a metà in silenzio
- Seed idempotente: "Studio Teal" per telefono — su DB vuoto crea con password da `DEMO_OWNER_PASSWORD`; su DB già popolato non tocca `passwordHash` né altri owner fields (solo assicura slug `studio-teal`)
- Ogni migrazione nuova deve funzionare su DB vuoto e su DB già aggiornato
- `Business.slug` (unique): public booking key; Studio Teal → `studio-teal`
- `Business.isDemo` (default false), `status` (`trial`|`active`|`paused`, default `active`), `trialEndsAt?`, `email?` (unique when set), `ownerName?`, `nif?` (unique when set), `maxSpecialists` Int default 5
- `Specialist.active` (default true): soft-deactivate; create/reactivate rejected when active count ≥ `maxSpecialists` (existing over-limit studios untouched)
- Signup (Fase 3): gated by `landing/indexation.json` `signupOpen` (default **false**). When closed: landing CTAs + `/app/?signup=1` show «Muy pronto. ¿Quieres probarlo antes? Escríbenos»; server **403** `SIGNUP_CLOSED` on `/api/signup*`. When open: `POST /api/signup/otp`, `/email-code`, `/signup` — trial 30d, sample services/hours/specialist, one trial per phone+email+NIF (409 only on final signup), IP rate limit; OTP via swappable WhatsApp/SMS (`messaging.ts`, fake until real provider); OTP endpoints never reveal if phone/email already registered
- `OtpChallenge` table: hashed codes + expiry + attempts (signup phone/email + customer login) — not in-memory Maps
- Customer login: `POST /api/auth/customer/otp` + `/verify` (6-digit WhatsApp/SMS, no password); JWT **90d**; UI copy-code when `devCode` present (non-production)
- Paused trial: clear UI banner + read-only + export; public booking 404; mutations `TRIAL_PAUSED`; data kept **60 days** then deleted by daily cron (documented in `privacidad.html` / `terminos.html`)
- Specialist cap: create/reactivate check+insert in **Serializable** transaction with `SELECT … FOR UPDATE` on Business
- UI specialist limit copy (exact): «Tu plan incluye hasta 5 profesionales. ¿Necesitas más? Escríbenos»
- Demo sandboxes (`isDemo=true`, slug `demo-<hex>`): cloned Fisioterapia Alisio template (CP **35002**, 5 tipos…); fake phones `34555…`; JWT ticket 24h; session `demo:true` `24h`; no WhatsApp/SMS; forbidden: phone change, WhatsApp credentials, account delete; live cap ~200; IP rate limit on `/api/demo/start`; daily Hobby cron `GET|POST /api/demo/cleanup` also runs trial day-23/expiry emails + pause + 60d retention — **requires `CRON_SECRET` Bearer**; orphan customer delete hard-filtered to `34555*` phones
- `Lead` table: landing contact requests — trial CTA opens `/app/?signup=1` only when `signupOpen`
- Booking link: `/reserva/<slug>` with Copiar enlace + QR in Ajustes → Negocio
- `Business.slotStartIntervalMinutes` (15|30|60, default 60): cadenza di inizio citas su booking + agenda; indipendente dalla durata dei tipi
- Disponibilidad cadence (`weekly` | `biweekly`, default `biweekly`) is stored inside `Business.availability` JSON as `"cadence"` (no separate column — historical choice when previews shared Neon)
- Cancel policy + generic waiting list also live in `Business.availability` JSON (`allowCancelWithin24h` default `false`, `waitingList: [{ customerId, joinedAt }]`) — same JSON approach; `packAvailability` must preserve those keys. Customer cancel blocked in last 24h unless policy on; owner always can. Waiting list auto-removes on customer book or owner-created cita for that customer.
- Phone UI display (`formatPhoneDisplay`): always use `+` when a country prefix is shown; if the number’s country matches the business default calling prefix (Ajustes), omit the prefix and show national only. WhatsApp `wa.me` links keep full E.164 digits.
- Owner customer directory (`GET /api/business/me/customers`): only customers with an appointment at this business **or** an entry on its waiting list. Walk-ins with no phone never create a Customer and do not appear in Nueva cita / Lista de espera pickers. **Intentional:** `Customer` has no business link in the schema — someone who registers via `/reserva/<slug>` but never books and never joins the waitlist is not listed. Leave as-is until a Business↔Customer relation exists.
- `AppointmentType.specialistIds` (`String[]`, default `[]`): specialists allowed for that cita type; empty = all. Customer/public booking enforces the mapping; owner create and change-specialist may force any active specialist. Preview DB migrates on preview deploy; production still needs migrate on merge to `main`

## Landing / company config

- `landing/company.json` is the **single source** for legal/contact data. Vite plugin `scripts/vite-landing-inject.ts` injects `{{company.*}}` into landing + legal HTML (JSON-LD, footer, contact, aviso/privacidad/cookies/términos) and syncs `public/landing/company.json`
- Current values are **fake** until launch — Gofio Software S.L., NIF B00000000, Calle del Ejemplo 1, 35002 Las Palmas de Gran Canaria, hola@gofio.app, +34 928 000 000
- `landing/indexation.json` → `publicLaunch` (default `false`) + `signupOpen` (default `false`). `publicLaunch` drives meta robots + `public/robots.txt`; `vercel.json` `X-Robots-Tag` must stay in lockstep. `signupOpen` gates self-service trial (landing inject + app + API)
- Marketing copy: price upsell «¿Más de 5 profesionales? Escríbenos»; trial «Prueba 30 días gratis · Sin tarjeta · Sin permanencia»; landing CTAs «Probar como negocio» / «Probar como cliente»; when `signupOpen` false, signup CTAs become «Muy pronto. ¿Quieres probarlo antes? Escríbenos»
- Audience: small appointment businesses (1–5 pros), multi-profession (not physio-only); demo example remains Fisioterapia Alisio
- Phone mockup screenshots: `scripts/screenshots.ts` (Playwright, local only — **not** in Vercel build); placeholders OK in `public/landing/*.webp`
- No fake stats or testimonials on the landing (testimonials block hidden / omitted)

## Launch checklist (do in order — do not flip flags early)

1. **Real OTP provider** — replace `FakeOtpMessenger` for customer + owner signup WhatsApp/SMS (env hooks `WHATSAPP_OTP_PROVIDER` / `SMS_OTP_PROVIDER` exist; still fake until wired).
2. **Open signup** — set `landing/indexation.json` `signupOpen: true` **and** Vercel env `SIGNUP_OPEN=true` (prod + preview). Keep `CRON_SECRET` set (Bearer-only daily cron).
3. **Remove CDN noindex** — delete the `X-Robots-Tag: noindex, nofollow` headers block from `vercel.json`.
4. **Public indexation** — set `landing/indexation.json` `publicLaunch: true` and rebuild so meta robots + `public/robots.txt` Allow. Skipping step 3 leaves the site noindexed at the CDN even after this flag.
5. **Fake company data** — replace `landing/company.json` with the real legal entity before public marketing.
6. **Reminders** — WhatsApp/SMS appointment reminders must work for real (landing may describe them while `noindex` remains).

### CUSTOMER_OTP_REQUIRED (prepared, do not set yet)

- Default **true** (unset = OTP required for customer login / `/reserva`).
- If set to `false`/`0`, prod keeps the old phone-only customer login so `/reserva` works until a real OTP provider is live.
- **Risk:** phone-only mode issues a session from the number alone (anyone who knows/guesses a customer phone can open their booking session). Prefer leaving the env unset until the provider is ready; do **not** set this var in Vercel as part of routine deploys.

### OTP rate limits (DB-backed)

- Phone sends (customer + owner signup): max **3 / phone / 15 min** and **10 / phone / day** via `OtpSendLog` (resend appends; does **not** reset counters). HTTP **429** with Spanish `OTP_RATE_15M` / `OTP_RATE_DAY`.
- Owner signup **email** OTP: same thresholds, keyed by email (`purpose: signup_email`).
- Verify: max **5** attempts per code; then Spanish `OTP_ATTEMPTS` and a new send is required.
- Daily cron deletes `OtpChallenge` rows with `expiresAt` older than 24h (and stale send logs).
- Specialist create/patch: Serializable + `FOR UPDATE` with explicit `maxWait`/`timeout`; retries on Prisma `P2034`/`P2028`, then **409** `SPECIALIST_CONFLICT` (Spanish «No se pudo guardar, inténtalo de nuevo») — never 500 for those.

## Flusso di lavoro

- Ogni funzionalità su suo branch con sua anteprima
- Più funzionalità aperte ok se non toccano la stessa parte dell'app; modifiche collegate (es. calendario) in unica lista numerata sullo stesso branch
- Stacked phase PRs OK; Build Lead merges after verifying previews — Grok Build never merges
- Merge in `main` solo dopo che Patrick / Build Lead ha scritto «ok, merge»
- Dopo ogni merge: verificare deploy produzione READY e `/api/health` → `{"ok":true}`

## Errori da non ripetere

- **7 dicembre 2026**: lo script di build segnava sempre `0_init`; su DB nuovo vuoto le tabelle non venivano create e le migrazioni restavano bloccate (`P3018`, poi `P3009`). Prima di cambiare build/DB, verifica DB vuoto e DB aggiornato.
- I branch Neon di anteprima hanno riempito il limite 10 free → «Resource provisioning failed»
