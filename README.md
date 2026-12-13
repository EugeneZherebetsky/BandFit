# BandFit — Full-Body Resistance Band Workout App

A personal training web app built with React 19, TypeScript, and Vite for the **Full-Body Resistance Band Workout** program (24 illustrated exercises, alternating Workout A/B schedule, and 8-week progression).

## Features
- **Guided Workout Player**: Pre-workout safety check, 5-minute warm-up checklist with built-in hold timers, set-by-set rep and band strength logging (with superset grouping), full-screen rest countdown timer (`±15 s`, pause, audio/vibration cues, "Up next" preview), 5-minute cool-down stretches, and session summary with RPE and notes.
- **Alternating A/B Program & 8-Week Progression**: Tracks your current week and phase (Learn → Build → Push → Recover), suggests Workout A/B automatically, highlights exercises ready to progress when you hit the top of the rep range on every set, and supports per-slot exercise swap-ins and a no-door-anchor mode.
- **Exercise Library**: All 24 illustrated exercises searchable by name, muscle group, `#number`, or no-door-anchor filter, with setup cues, step-by-step instructions, tips, and per-exercise progress charts.
- **History & Backup**: Monthly calendar color-coded by Workout A/B, completed session logs, and JSON export/import for moving data between devices.

## Development
```bash
npm install
npm run dev
npm run lint
npm run build
```

## Deployment

Cloudflare deploys `main` automatically as a Worker serving the built app (`wrangler.jsonc`):
build command `npm run build`, deploy command `npx wrangler deploy`, which uploads `dist/`.

- Custom domain: `fit.ezherebetskii.com` (Wrangler creates its DNS record on the first deploy).
- Workout data lives only in each browser's local storage. Changing the domain starts with empty data, so export a backup in Settings first.
