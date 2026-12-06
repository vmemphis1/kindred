# Kindred

A Tinder-style baby name discovery web app featuring curated baby names with meanings across 144+ cultural origins worldwide, built with React, TypeScript, Vite, and Tailwind CSS, and hosted on Cloudflare Workers Static Assets.

## Features

- **Swipe Deck:** Drag right (`→`) to shortlist, left (`←`) to pass, up (`↑`) for Top Picks, plus multi-step Undo (`Z`).
- **Gender & Cultural Filters:** Filter by Girl, Boy, Unisex, or All; world cultural regions, meaning genres, name length, and starting letter.
- **Rich Name Details:** Meaning, specific cultural origin, phonetic pronunciation, syllable count, and optional family surname preview.
- **Persistent Shortlist & Optional Cloud Sync:** Automatically saved in browser `localStorage` with Top Pick stars, personal notes, search/sort, copy-with-meanings, CSV export, and zero-login Partner Match links. Optional **Google** and **Passkey (WebAuthn)** accounts sync your data across devices on Cloudflare D1 ($0/mo).
- **Explore All:** Search the entire 2,480+ name catalog by name, culture, or meaning keyword.

## Development & Deployment

```bash
npm install
npm run db:migrate:local # Apply D1 accounts schema locally
npm run dev:worker       # Local Cloudflare Worker + D1 API (port 8787)
npm run dev              # Local Vite dev server (proxies /api -> :8787)
npm run validate:names   # Validate dataset integrity
npm run build            # Type-check and build production bundle
npm run deploy           # Build and deploy to Cloudflare Workers Static Assets
```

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
