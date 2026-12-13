# BandFit — Full-Body Resistance Band Workout App

A personal training web app built with React 19, TypeScript, Vite, and **Cloudflare Workers + D1 (SQLite)** for the **Full-Body Resistance Band Workout** program (24 illustrated exercises, alternating Workout A/B schedule, custom daily plans, and 8-week progression).

## Features
- **Guided Workout Player**: Pre-workout safety check, 5-minute warm-up checklist with built-in hold timers, set-by-set rep and band strength logging (with superset grouping), full-screen rest countdown timer (`±15 s`, pause, audio/vibration cues, "Up next" preview), 5-minute cool-down stretches, and session summary with RPE and notes.
- **Custom Daily Plans**: Build your own daily exercise plans alongside Workout A & B (start blank or copy Workout A/B, reorder exercises, set custom sets/reps/rest/supersets) and launch them in the same guided workout player.
- **Server-Side History & Sync (Cloudflare D1)**: Stores workout history, custom plans, and settings in Cloudflare D1 SQLite behind a personal sync passphrase (`SYNC_SECRET`), while staying offline-first with `localStorage`.
- **Alternating A/B Program & 8-Week Progression**: Tracks your current week and phase (Learn → Build → Push → Recover), suggests Workout A/B automatically, flags exercises ready to progress, and supports per-slot swap-ins and a no-door-anchor toggle.
- **Exercise Library, History & Guide**: All 24 optimized WebP illustrations (`01.webp`–`24.webp`), per-exercise progress charts, monthly calendar (color-coded for A, B, and Custom), full training guide, and JSON backup export/import.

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
Optionally create a `.dev.vars` file (gitignored) containing `SYNC_SECRET=your-passphrase` to test passphrase protection locally.

## Cloudflare D1 One-Time Setup
1. **Create the D1 database** and copy the returned `database_id` into `wrangler.jsonc`:
   ```bash
   npx wrangler d1 create bandfit-db
   ```
2. **Apply the SQL migration** to your remote D1 database:
   ```bash
   npm run db:migrate:remote
   ```
3. **Set your personal sync passphrase** as a Worker secret:
   ```bash
   npx wrangler secret put SYNC_SECRET
   ```
4. Deploy (or merge to `main` for automatic Cloudflare deployment), then open **Settings → Cloud sync** on each device and enter your passphrase once.
