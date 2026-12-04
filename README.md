# Kindred — Global Baby Name Discovery

A Tinder/Kinder-style baby name discovery web app featuring **1,953 curated baby names with meanings** across **139+ cultural & linguistic origins** worldwide, built with React, TypeScript, Vite, and Tailwind CSS, and hosted on **Cloudflare Workers Static Assets** (Free Plan).

## Features

- **Swipe Deck:** Drag right (`→`) to shortlist, left (`←`) to pass, up (`↑`) for Top Picks, plus multi-step Undo (`Z`).
- **Gender & Cultural Filters:** Filter by Girl, Boy, Unisex, or All; combine 10 world cultural regions, 12 meaning vibes, name length, and starting letter.
- **Rich Name Details:** Meaning, specific cultural origin, phonetic pronunciation (+ browser speech audio), syllable count, and optional family surname preview.
- **Persistent Zero-Login Shortlist:** Automatically saved in browser `localStorage` with Top Pick stars, personal notes, search/sort, copy-with-meanings, CSV export, and zero-login **Partner Match** links (`#partner=...`).
- **Explore All:** Search the entire 1,953-name catalog by name, culture, or meaning keyword.

## Development & Deployment

```bash
npm install
npm run dev            # Local dev server
npm run validate:names # Validate dataset integrity
npm run build          # Type-check and build production bundle
npm run deploy         # Build and deploy to Cloudflare Workers Static Assets
```
