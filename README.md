# Kanban

Plan work on team or restricted Kanban boards, control WIP, resolve blockers and inspect delivery metrics. The German and English interface includes personal dashboards, live updates, planning views, automation, a REST API and optional identity and messaging providers. Built with Next.js App Router, Prisma and SQLite/libSQL.

- [Kanban im Team einsetzen](doc/kanban.md)
- [Betrieb, Anmeldung und Schnittstellen](doc/integrations.md)
- [Project documentation](doc/index.md) and [setup and upgrades](doc/setup.md)

## Local development

Use Node.js 24.0.0 or newer. With nvm, run `nvm install` to use the project's Node.js 24 release. Copy `.env.example` to `.env` and set a unique `SEED_ADMIN_PASSWORD` of 15–256 characters for the first local seed.

```sh
npm ci
npx prisma generate
npm run db:migrate
npm run db:seed
npm run dev
```

Sign in as `admin`. Remove the seed password from the environment after setup. To explore a filled workspace, run `npm run db:demo`. It adds a German-language [CRM project](prisma/demo/README.md) with 24 users and stores their passwords in `.env.dev`. To upgrade an existing installation, back up the database and run only the migrations.

## Vercel deployments

Vercel Production builds run pending Turso migrations automatically after the Next.js build succeeds. A migration failure blocks the deployment. Preview deployments and ordinary `npm run build` commands skip migrations. See [production settings and release precautions](doc/setup.md#vercel-production).

Production maintenance runs daily at 05:00 UTC when `CRON_SECRET` is configured. Review the [optional configuration](.env.example) before deploying. Outbound delivery needs operator configuration and a separate per-board opt-in.

## Checks

```sh
npx playwright install chromium
npm run check
```

`npm run check` runs TypeScript, Oxlint, Vitest, a production build and Playwright. Vitest runs integration tests against disposable SQLite databases. Playwright starts an isolated production build on loopback. Tests never use the configured Turso database.
