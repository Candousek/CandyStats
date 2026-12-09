# CandyStats

Discord statistics tracker built with `@candousek/candyhandler`, `discord.js`, Drizzle ORM, and a Next.js dashboard.

## Structure

- `packages/shared` (`@candystats/shared`) — logger, UTC bucket/range helpers, shared domain types.
- `packages/db` (`@candystats/db`) — Drizzle SQLite + MySQL-ready schema, `StatsRepository`, compaction engine, and dummy seeder.
- `apps/bot` (`@candystats/bot`) — Discord bot using `@candousek/candyhandler` (Slash & prefix commands, Components V2 UI, listeners, scheduled tasks, EN/CS i18n).
- `apps/web` (`@candystats/web`) — Next.js App Router dashboard with Discord OAuth2, Demo Mode, Admin vs Member RBAC, charts, heatmap, and EN/CS i18n.

## Setup

1. Copy `.env.example` to `.env` and fill in your Discord Bot & OAuth2 credentials (leave OAuth2 credentials blank or set `DEMO_MODE=true` to use Demo Mode locally).
2. Install dependencies, migrate, and seed dummy data:

```bash
npm install
npm run db:migrate
npm run db:seed
```

## Running

- **Discord Bot (dev):** `npm run bot:dev` (or `npm run bot:start`)
- **Web Dashboard (dev):** `npm run web:dev` (or `npm run web:build && npm run web:start`)
- **Typecheck (all workspaces):** `npm run typecheck`
- **Unit Tests:** `npm test`
- **Manual Compaction:** `npm run db:compact`

## Data Retention & Compaction

To keep storage compact without losing historical totals:

- **Hourly (`hourly_activity`):** retained for `COMPACTION_HOURLY_RETENTION_DAYS` (default `30` days), then pruned.
- **Daily (`daily_activity`):** retained for `COMPACTION_DAILY_RETENTION_DAYS` (default `365` days), then rolled up into `monthly_guild_stats` & `monthly_user_stats` and deleted.
- **Monthly & All-Time Totals (`monthly_*`, `guild_members`, `channel_totals`):** kept permanently.

## Switching to MySQL Later

`packages/db` ships with a 1:1 MySQL schema mirror (`packages/db/src/schema/mysql.ts`), `drizzle.mysql.config.ts`, and `createMysqlClient` (`mysql2`).
When migrating to MySQL:

1. Set `DB_DIALECT=mysql` and `DATABASE_URL=mysql://user:password@host:3306/candystats` in `.env`.
2. Generate/apply MySQL migrations via `npm --workspace=@candystats/db run generate:mysql`.

## Swapping the Logo

Replace `apps/web/public/logo.svg` (or set `NEXT_PUBLIC_LOGO_PATH=/your-logo.png` in `.env`).

## Deployment (Docker + Nginx)

Production `Dockerfile` (`bot` and `web` targets), `docker-compose.yml`, and Nginx reverse proxy template (`deploy/nginx/candystats.conf`) are included. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the step-by-step server deployment guide.
