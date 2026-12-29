# Kanban

Next.js App Router, Prisma and SQLite/libSQL. See [the project documentation](doc/index.md) and [setup and upgrades](doc/setup.md).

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
npm run lint
npm run typecheck
npm test
npm run build
```

Vitest runs integration tests against disposable SQLite databases. Tests never use the configured Turso database.
