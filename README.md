# Kanban

Organize tasks on team or restricted boards, track changes, add labels and comments, and archive completed work. Built with Next.js App Router, Prisma and SQLite/libSQL. See [the project documentation](doc/index.md) and [setup and upgrades](doc/setup.md).

## Local development

Use Node.js 22.15 or a newer 22.x release. Copy `.env.example` to `.env` and set a unique `SEED_ADMIN_PASSWORD` of 15–256 characters for the first local seed.

```sh
npm ci
npx prisma generate
npm run db:migrate
npm run db:seed
npm run dev
```

Sign in as `admin`. Remove the seed password from the environment after setup. To upgrade an existing installation, back up the database first and run only the migrations. Builds never apply migrations.

## Checks

```sh
npx playwright install chromium
npm run check
```

Vitest runs integration tests against disposable SQLite databases. Playwright starts an isolated production build on loopback. Tests never use the configured Turso database.
