# Lama

Mobile-first appointment booking for small businesses (physiotherapists, psychologists, hairdressers, and similar studios).

## Run locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Demo usage

- **Customer:** Spanish mobile (`+34` / 9 digits starting with 6 or 7); full name on first login
- **Business:** on first visit, choose any Spanish mobile and password to claim the demo studio; later visits reuse those credentials. Credentials are stored only in this browser’s `localStorage` — nothing is hardcoded in the app.

Data persists in `localStorage` for this browser.
