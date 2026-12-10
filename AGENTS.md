# AGENTS.md — Gofio Agenda

File di regole condivise per Cursor agents e Build Lead.

## Regola per gli agenti

- Leggi questo file prima di ogni lavoro.
- Quando cambi qualcosa che riguarda deploy, database, migrazioni, variabili d'ambiente o il flusso di lavoro, aggiorna `AGENTS.md` nella stessa PR.

## Stack

- Frontend: Vite + React
- API: Express + Prisma in `/server`
- Database: PostgreSQL
- Su Vercel si usa il preset **Services**: il servizio app serve `/*`, il servizio server serve `/api/*`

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
- Store: `neon-pink-coin`, regione `fra1`
- Collegato a Production e Preview **senza** branch per i deploy (anteprime = stesso DB di produzione)
- Variabili (solo nomi): `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (diretta, `directUrl` Prisma), `JWT_SECRET`, `TOKEN_ENCRYPTION_KEY` (sensitive)
- Account Neon nato da Vercel con email privata Apple → console Neon non raggiungibile; gestione solo da Vercel Storage
- Neon free: max 10 branch; i branch per anteprima sono stati rimossi il 7 dicembre 2026

## Migrazioni

- `server/scripts/vercel-build.sh`: marca `0_init` come applicata solo se la tabella `Business` esiste e `0_init` non è registrata
- `migrate deploy` + seed (`src/seed.ts`) solo con `VERCEL_ENV=production`
- Anteprime: solo `prisma generate` + `migrate status` in sola lettura
- Conseguenza: una PR con nuova migrazione non si prova del tutto sull'anteprima finché non è unita
- Ogni migrazione nuova deve funzionare su DB vuoto e su DB già aggiornato
- Seed: crea attività dimostrativa "Studio Teal"
- `Business.slotStartIntervalMinutes` (15|30|60, default 60): cadenza di inizio citas su booking + agenda; indipendente dalla durata dei tipi
- Disponibilidad cadence (`weekly` | `biweekly`, default `biweekly`) is stored inside `Business.availability` JSON as `"cadence"` (no separate column — previews share Neon and cannot migrate)
- Cancel policy + generic waiting list also live in `Business.availability` JSON (`allowCancelWithin24h` default `false`, `waitingList: [{ customerId, joinedAt }]`) — same no-migrate approach; `packAvailability` must preserve those keys. Customer cancel blocked in last 24h unless policy on; owner always can. Waiting list auto-removes on customer book or owner-created cita for that customer.
- Phone UI display (`formatPhoneDisplay`): always use `+` when a country prefix is shown; if the number’s country matches the business default calling prefix (Ajustes), omit the prefix and show national only. WhatsApp `wa.me` links keep full E.164 digits.
- Owner customer directory (`GET /api/business/me/customers`): Customer accounts (phone+name) for the studio. Walk-ins with no phone never create a Customer and do not appear in Nueva cita / Lista de espera pickers.
- `AppointmentType.specialistIds` (`String[]`, default `[]`): specialists allowed for that cita type; empty = all. Customer/public booking enforces the mapping; owner create and change-specialist may force any active specialist. Needs a prod migrate on merge (no JSON field existed on the type to embed into). Preview API falls back to reading types without that column (mapping writes with a non-empty list return 503 until merge)

## Flusso di lavoro

- Ogni funzionalità su suo branch con sua anteprima
- Più funzionalità aperte ok se non toccano la stessa parte dell'app; modifiche collegate (es. calendario) in unica lista numerata sullo stesso branch
- Merge in `main` solo dopo che Patrick ha scritto «ok, merge»
- Dopo ogni merge: verificare deploy produzione READY e `/api/health` → `{"ok":true}`

## Errori da non ripetere

- **7 dicembre 2026**: lo script di build segnava sempre `0_init`; su DB nuovo vuoto le tabelle non venivano create e le migrazioni restavano bloccate (`P3018`, poi `P3009`). Prima di cambiare build/DB, verifica DB vuoto e DB aggiornato.
- I branch Neon di anteprima hanno riempito il limite 10 free → «Resource provisioning failed»
