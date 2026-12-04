# Lama

Mobile-first appointment booking for small businesses (physiotherapists, psychologists, hairdressers, and similar studios).

## Run locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Demo usage

- **Customer:** phone for the business calling prefix (default Spain `+34`, with or without the prefix); full name on first login
- **Business login:** owner phone `+34 624 995 407` (password is not stored in plaintext in the repo; ask the project owner for the demo passphrase)
- **Forgot password:** opens WhatsApp (`wa.me`) to the demo owner number with a prefilled reset message (no backend send)

Data persists in `localStorage` for this browser.
