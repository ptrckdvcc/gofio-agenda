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
- Demo tenancy: JWT claim `demo:true` → `enforceDemoIsolation` on `/api` rejects **403** any read/write whose `businessId` (path/body) or appointment/type/specialist id resolves outside the sandbox (`server/src/demoIsolation.ts`; regression `server/src/demoIsolation.test.ts` + `server/src/signup.test.ts` via `npm test` in `/server`)
- CI: `.github/workflows/ci.yml` runs server tests on push/PR with a Postgres 16 service (`migrate deploy` + seed + API + `demoIsolation` + Fase 3 signup/maxSpecialists/pause)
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
- Variabili (solo nomi): `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (diretta, `directUrl` Prisma), `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY`, `DEMO_OWNER_PASSWORD` (sensitive; required for seed — never log), optional `CRON_SECRET` (Vercel cron auth for `/api/demo/cleanup`), optional `RESEND_API_KEY` / `MAIL_FROM` / `SIGNUP_NOTIFY_EMAIL` (signup + trial emails; otherwise server log)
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
- Signup (Fase 3): `POST /api/signup/otp`, `/api/signup/email-code`, `/api/signup` — trial 30d, sample services/hours/specialist, one trial per phone+email+NIF, IP rate limit; OTP via swappable WhatsApp/SMS interface (`server/src/messaging.ts`, fake in non-production); notify Patrick via `SIGNUP_NOTIFY_EMAIL`/`RESEND_API_KEY` or server log
- Paused trial: public booking 404; owner mutations blocked (`TRIAL_PAUSED`); `GET /api/business/me/export` still allowed; data kept 60 days then deleted by daily cron
- Demo sandboxes (`isDemo=true`, slug `demo-<hex>`): cloned Fisioterapia Alisio template (CP **35002**, 5 tipos: valoración inicial, sesión de fisioterapia, masaje terapéutico, punción seca, rehabilitación deportiva); fake phones in unallocated `34555…` range; JWT ticket 24h; session claim `demo:true` with `signToken(..., '24h')`; no WhatsApp/SMS; forbidden: phone change, WhatsApp credentials, account delete; live cap ~200; IP rate limit on `/api/demo/start`; daily Hobby cron `GET|POST /api/demo/cleanup` also runs trial day-23/expiry emails + pause + 60d retention (Vercel `crons` + optional `CRON_SECRET`) — orphan customer delete is **hard-filtered** to phones starting with `34555` (never real Studio Teal / production customers)
- `Lead` table: landing contact requests (name, email, phone, businessName, profession, message, consent, ip, userAgent) — trial CTA now opens `/app/?signup=1`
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
- `landing/indexation.json` → `publicLaunch` (default `false`): **single indexation flag**. Drives `<meta name="robots">` on all Vite HTML entries + generated `public/robots.txt`. Platform `X-Robots-Tag` in `vercel.json` must stay in lockstep (Vercel reads headers from repo config, not the Vite build — not auto-generated)
- Marketing copy: price upsell «¿Más de 5 profesionales? Escríbenos»; trial «Prueba 30 días gratis · Sin tarjeta · Sin permanencia»; landing CTAs «Probar como negocio» / «Probar como cliente»
- Audience: small appointment businesses (1–5 pros), multi-profession (not physio-only); demo example remains Fisioterapia Alisio
- Phone mockup screenshots: `scripts/screenshots.ts` (Playwright, local only — **not** in Vercel build); placeholders OK in `public/landing/*.webp`
- No fake stats or testimonials on the landing (testimonials block hidden / omitted)

## Launch blockers (do not implement yet / must clear before public launch)

- **Fake company data** in `landing/company.json` must be replaced with real legal entity before public launch
- **Reminders**: WhatsApp/SMS appointment reminders must work for real before public launch — landing may describe them as part of the product while `noindex` remains on
- **Customer WhatsApp OTP**: before real customers, customer login must require a 6-digit verification code via WhatsApp (SMS fallback), no password; after verify, long-lived device session (~90 days). Flag only — not in scope until launch hardening.
- **Public indexation (two required changes together):** (1) set `landing/indexation.json` `publicLaunch: true` and rebuild so meta robots + `robots.txt` Allow; (2) **remove** the `X-Robots-Tag: noindex, nofollow` headers block from `vercel.json`. Skipping (2) leaves the site noindexed at the CDN even after flipping the flag.

## Flusso di lavoro

- Ogni funzionalità su suo branch con sua anteprima
- Più funzionalità aperte ok se non toccano la stessa parte dell'app; modifiche collegate (es. calendario) in unica lista numerata sullo stesso branch
- Stacked phase PRs OK; Build Lead merges after verifying previews — Grok Build never merges
- Merge in `main` solo dopo che Patrick / Build Lead ha scritto «ok, merge»
- Dopo ogni merge: verificare deploy produzione READY e `/api/health` → `{"ok":true}`

## Errori da non ripetere

- **7 dicembre 2026**: lo script di build segnava sempre `0_init`; su DB nuovo vuoto le tabelle non venivano create e le migrazioni restavano bloccate (`P3018`, poi `P3009`). Prima di cambiare build/DB, verifica DB vuoto e DB aggiornato.
- I branch Neon di anteprima hanno riempito il limite 10 free → «Resource provisioning failed»
