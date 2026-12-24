# Kindred

A full-screen, swipe-first baby name discovery web app featuring curated baby names with meanings across 144+ cultural origins worldwide, built with React, TypeScript, Vite, and Tailwind CSS, and hosted on Cloudflare Workers Static Assets.

## Screenshots

### Desktop

![Kindred Discover view on desktop](docs/screenshots/discover-desktop.png)

### Mobile

| Discover | Shortlist | Explore |
| :---: | :---: | :---: |
| ![Kindred Discover on mobile](docs/screenshots/discover-mobile.png) | ![Kindred Shortlist on mobile](docs/screenshots/shortlist-mobile.png) | ![Kindred Explore on mobile](docs/screenshots/explore-mobile.png) |

## Features

- **Full-Screen Swipe Discovery:** Drag right (`→`) to shortlist, left (`←`) to pass, up (`↑`) for Top Picks, plus multi-step Undo (`Z`).
- **Gender & Cultural Filters:** Filter by Girl, Boy, Unisex, or All; cultural regions and starting letter.
- **Name Details & Audio:** Origin, meaning, tap-to-hear phonetic pronunciation (`P`), and optional family surname preview. Each name is voiced by AI once, then saved for everyone.
- **Partner Match:** Zero-login matching in two ways. In a **blind session**, you each shortlist on your own and a name is only revealed once you’ve both picked it. Or send a link that shows your full list.
- **Persistent Shortlist & Optional Cloud Sync:** Automatically saved in browser `localStorage` with Top Pick stars, copy-with-meanings, and CSV export. Optional **Google** and **Passkey (WebAuthn)** accounts sync your data across devices on Cloudflare D1 ($0/mo).
- **Explore:** Search and browse the entire 2,480+ name catalog by name, culture, or meaning keyword.

## Development & Deployment

```bash
npm install
npm run db:migrate:local  # Apply the D1 schema locally
npm run dev:worker        # Local Cloudflare Worker + D1 API (port 8787)
npm run dev               # Local Vite dev server (proxies /api -> :8787)
npm run validate:names    # Validate dataset integrity
npm run build             # Type-check and build production bundle
npm run db:migrate:remote # Apply new D1 migrations to production (do this before deploying them)
npm run deploy            # Build and deploy to Cloudflare Workers Static Assets
```

### Blind Sessions & Pronunciation Clips ($0/mo)

- **Blind sessions** use the same D1 database as accounts, but need no sign-in. The server holds both lists and only ever answers with the names that are on both. A session is deleted when either person ends it, or after 180 days without use.
- **Pronunciation clips** are saved in Workers KV. A job that runs twice an hour (`triggers` in `wrangler.jsonc`) voices 5 names per run until every name has a clip. That takes about 12 days and a little over half of the free daily Workers AI allowance. To change the pace, edit `PREGENERATE_PER_RUN` in `worker/index.ts`. The voice sometimes answers with silence: such a clip is never saved, and the name is tried again.

### Enabling Accounts & Google Sign-In ($0/mo)

Passkeys work out of the box once the D1 database is created. To enable Google sign-in as well:

1. Create the Cloudflare D1 database and paste the returned `database_id` into `wrangler.jsonc`:
   ```bash
   npx wrangler d1 create kindred-db
   npm run db:migrate:remote
   ```
2. Create an OAuth 2.0 Web Client in Google Cloud Console with authorized redirect URI:
   - Production: `https://<your-domain>/api/auth/google/callback`
   - Local dev: `http://localhost:5173/api/auth/google/callback`
3. Add the credentials as Wrangler secrets (or in `.dev.vars` locally — see `.dev.vars.example`):
   ```bash
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   ```
