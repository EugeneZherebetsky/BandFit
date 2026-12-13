# BandFit — Full-Body Resistance Band Workout App

A personal training web app built with React 19, TypeScript, Vite, and **Cloudflare Workers + D1 (SQLite)** for the **Full-Body Resistance Band Workout** program (24 illustrated exercises, alternating Workout A/B schedule, custom daily plans, and 8-week progression).

## Features
- **Guided Workout Player**: Pre-workout safety check, 5-minute warm-up checklist with built-in hold timers, set-by-set rep and band strength logging (with superset grouping), full-screen rest countdown timer (`±15 s`, pause, audio/vibration cues, "Up next" preview), 5-minute cool-down stretches, and session summary with RPE and notes.
- **Custom Daily Plans**: Build your own daily exercise plans alongside Workout A & B (start blank or copy Workout A/B, reorder exercises, set custom sets/reps/rest/supersets) and launch them in the same guided workout player.
- **Multi-User Accounts & Server-Side Sync (Cloudflare D1)**: Open username + password sign-up backed by PBKDF2 password hashing and `HttpOnly` session cookies. Every user shares the 24-exercise library while their custom plans, workout history, and settings are strictly isolated per account in Cloudflare D1 SQLite (with offline-first local caching).
- **Alternating A/B Program & 8-Week Progression**: Tracks your current week and phase (Learn → Build → Push → Recover), suggests Workout A/B automatically, flags exercises ready to progress, and supports per-slot swap-ins and a no-door-anchor toggle.
- **Exercise Library, History & Guide**: **732 total exercises** — the 24 core resistance band illustrations (`01.webp`–`24.webp`) plus the **entire 708-exercise RepDB Free Tier** bundled locally in `public/repdb/` (**1,231 flat 512×512 WebP illustrations**, **29 muscle icons**, **64 equipment icons**, target & secondary muscles, body part, category, difficulty, mechanic, force type, **MET calorie estimates**, and **EN / DE / ES** names, descriptions, instructions, and form tips — zero external CDN or API calls). Includes equipment/category/difficulty/muscle filters, per-exercise progress charts, monthly calendar, full training guide, EN/RU UI localization, Light/Dark/Auto theme, and JSON backup export/import.

## Development
```bash
npm install
npm run dev          # Frontend dev server (localStorage only)
npm run build        # Type-check app + worker and build ./dist
npm run lint         # oxlint
```

### Local Full-Stack Dev (Worker + Local D1 SQLite)
```bash
npm run build
npm run db:migrate:local
npm run dev:worker   # Serves ./dist + /api/* with local SQLite D1
```

## Cloudflare D1 Setup
1. **Create the D1 database** and set `database_id` in `wrangler.jsonc`:
   ```bash
   npx wrangler d1 create bandfit-db
   ```
2. **Apply SQL migrations** to your remote D1 database (tables are also auto-initialized on first request):
   ```bash
   npm run db:migrate:remote
   ```
3. Deploy (or merge to `main`), then each user can tap **Create account** or **Sign in** with their own username and password.

## Attribution
- Exercise data by [RepDB](https://repdb.co) (Free Tier, bundled for in-app use).
