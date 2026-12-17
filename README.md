# agenda

Mobile-first appointment booking for small businesses (physiotherapists, psychologists, hairdressers, and similar studios).

Spanish is the default UI language (EN/ES switcher in the app).

**Repo:** https://github.com/ptrckdvcc/gofio-agenda

## Stack

- **Frontend:** Vite + React (`/`)
- **API:** Express + Prisma (`/server`)
- **Database:** PostgreSQL

## Prerequisites

- Node.js 20+
- PostgreSQL 16+ (local install **or** Docker)

### Postgres with Docker

```bash
docker compose up -d db
```

### Postgres without Docker (local)

Create a DB/user matching `server/.env.example`, for example:

```bash
sudo service postgresql start
sudo -u postgres psql -c "CREATE USER gofio WITH PASSWORD 'gofio' SUPERUSER;"
sudo -u postgres psql -c "CREATE DATABASE gofio OWNER gofio;"
```

## Setup

```bash
# Frontend deps
npm install

# API deps + schema + seed
cd server
cp .env.example .env   # if needed (set DATABASE_URL and DATABASE_URL_UNPOOLED)
npm install
npx prisma migrate dev
npm run db:seed
cd ..
```

Seed creates the demo business owner (slug `studio-teal`) only when missing:

- Phone: `+34 624 995 407` (`34624995407`)
- Password: set from `DEMO_OWNER_PASSWORD` **only on create** (never logged; re-seed never overwrites `passwordHash`)

WhatsApp access tokens are encrypted at rest with `TOKEN_ENCRYPTION_KEY` (AES-256-GCM) and are **never** returned to the client.

## Run locally

One command (API + Vite, with `/api` proxy):

```bash
npm run dev
```

- Landing: `http://127.0.0.1:5173/`
- App home (anon customer calendar + owner login link): `http://127.0.0.1:5173/app/`
- Customer booking (Studio Teal): `http://127.0.0.1:5173/reserva/studio-teal`
- API: `http://127.0.0.1:3001`

Or serve the built UI from the API on one port:

```bash
npm start
```

Then open `http://127.0.0.1:3001`. **Do not** open `dist/` with a plain static server — `/api` will 404.

## Vercel (multi-services, draft)

`vercel.json` defines two services in one project (Services is Beta):

| Service | Root | Public path |
| --- | --- | --- |
| `app` | `.` (Vite) | `/*` |
| `server` | `server` (Express) | `/api/*` |

The browser uses relative `/api/...` fetches (no hardcoded API host). Set `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `JWT_SECRET`, and `TOKEN_ENCRYPTION_KEY` on the Vercel project for the `server` service (Neon Marketplace injects the DB URLs). Proposal / confirmation notes live with the cloud agent run, not in this repo.

### Database migrations (Prisma)

Schema changes go through Prisma migrations — do not use `db push` against shared/prod DBs.

1. Locally (with Postgres running and both `DATABASE_URL` / `DATABASE_URL_UNPOOLED` set):

   ```bash
   cd server
   npx prisma migrate dev --name <short_description>
   ```

2. Commit the new folder under `server/prisma/migrations/`.

3. Deploy to Vercel. On **Production** only, the server build runs `prisma migrate deploy` (after marking baseline `0_init` applied when needed). **Preview** builds skip migrate because Preview and Production share the same Neon database.

Baseline migration `0_init` matches the agenda models only (`Business`, `Customer`, `Appointment`, `WhatsAppCredential`). Neon Auth tables in the same database are intentionally left alone.

## Schema (Postgres)

| Table | Purpose |
| --- | --- |
| `Business` | Owner studio profile, login phone, password hash, calling prefix, services |
| `Customer` | Customer phone + name |
| `Appointment` | Bookings (unique per business/date/time) |
| `WhatsAppCredential` | Meta Phone Number ID + **encrypted** access token (per business) |

## Still client-only

- UI language preference (`agenda.locale`)
- Calling-prefix preference cache in `localStorage` (also stored on `Business` when saved from Settings)
- JWT + session snapshot in `localStorage` (`agenda.token`, `agenda.session`) — not booking data
- Portrait gate / layout preferences

Auth, customers, appointments, and WhatsApp credentials live in Postgres via the API.
