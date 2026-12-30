# Setup

This guide covers local development, Vercel, your own server and updates. The shortest way to a running app is in the [README](../README.md#install). If a command fails, look up its message in [troubleshooting](troubleshooting.md).

## Requirements

- Node.js 24.0.0 or newer. With nvm, `nvm install` picks the version from `.nvmrc`.
- npm including the development dependencies. The build, the migrations and the checks use Prisma, tsx, TypeScript and Tailwind, so do not install with `--omit=dev`.
- A local SQLite file or a [Turso](https://turso.tech) database.

## Local development

1. Install the packages with `npm ci`.
2. Copy `.env.example` to `.env`. It points to the local file `dev.db`.
3. Remove the `#` in front of `SEED_ADMIN_PASSWORD` and enter a password of 15 to 256 characters.
4. Create the database and start the app:

   ```sh
   npx prisma generate
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

5. Open http://localhost:3000, sign in as `admin` and delete the password from `.env`.

The seed creates the administrator and one sample board. It accepts only a local file, stops if the database already contains data and refuses to run in production. For another port use `npm run dev -- -p 3001`.

### Demo data

`npm run db:demo` adds a fictional CRM project with 24 users, 5 teams, 7 boards and 312 tasks to the local database. `npm run db:demo:prod` adds it to the remote database named in `.env.prod`. Both need an existing administrator and store the generated passwords in `.env.dev` and `.env.prod`. Git ignores both files. Add `-- --remove` to delete the demo data again.

Use the production command only while the installation serves for testing. The demo users can sign in, open every team board and edit its tasks. The [demo guide](../prisma/demo/README.md) (German) describes all options and side effects.

## Environment variables

The app and the scripts read `.env`. A value that is already set in the shell or by the hosting service takes precedence. The scripts do not read `.env.local`. The demo commands read `.env.dev` and `.env.prod` in addition.

| Variable | Needed for | Value |
|---|---|---|
| `TURSO_DATABASE_URL` | Everything | `file:./dev.db` for a local file, or the address of a Turso database |
| `TURSO_AUTH_TOKEN` | Turso | Access token. To run migrations it must be allowed to change the schema |
| `SEED_ADMIN_PASSWORD` | `npm run db:seed` | Password of the first local account. Delete it afterwards |
| `ADMIN_PASSWORD`, `ADMIN_USERNAME` | `npm run db:bootstrap` | First administrator of a new installation. The name defaults to `admin`. Delete both afterwards |
| `KANBAN_ORIGIN` | Single sign-on, invitation emails, links in outbound events | Public HTTPS address without a trailing slash. HTTP works for sign-in tests on localhost and 127.0.0.1 |
| `CRON_SECRET` | Scheduled maintenance | Long random value. Without it `/api/maintenance` answers with HTTP 503 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Sign-in with Google | Values of the registered web client |
| `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET` | Sign-in with Microsoft Entra ID | The tenant as a GUID and the values of the registered app |
| `RESEND_API_KEY`, `KANBAN_MAIL_FROM` | Invitation emails | Key and a sender address that Resend accepts |
| `KANBAN_DELIVERIES` | All outbound events | `enabled` turns sending on |
| `KANBAN_WEBHOOK_URL`, `KANBAN_WEBHOOK_SECRET` | Webhook | HTTPS address and the key for the signature |
| `KANBAN_SLACK_URL` | Slack | Address of an incoming webhook |
| `KANBAN_TEAMS_URL` | Microsoft Teams | Address of a webhook that accepts Adaptive Cards |
| `KANBAN_GITHUB_REPO`, `KANBAN_GITHUB_TOKEN` | GitHub issues | `organization/repository` and a token that may create issues |
| `KANBAN_GITLAB_PROJECT`, `KANBAN_GITLAB_TOKEN` | GitLab issues | Project ID or path and a token that may create issues |

Only the first one is always required. The [operations guide](integrations.md) (German) explains the optional services, and [.env.example](../.env.example) is a template for all of them.

## Commands

| Command | Effect |
|---|---|
| `npm run dev` | Starts the development server |
| `npm run build` | Generates the Prisma client and builds the app. Never writes to the database |
| `npm start` | Starts the built app. `npm start -- -H 127.0.0.1 -p 8080` sets address and port |
| `npm run db:migrate` | Applies pending migrations to the database in `.env` |
| `npm run db:migrate:vercel` | The same for Vercel Production. The Vercel build calls it |
| `npm run db:seed` | Creates the first administrator and a sample board in an empty local database |
| `npm run db:bootstrap` | Creates only the first administrator, also in a remote database |
| `npm run db:demo`, `npm run db:demo:prod` | Adds, replaces or removes the demo data |
| `npm run check` | Runs all [checks](#checks) |
| `npm run screenshots` | Takes the [screenshots](#screenshots) for the documentation |

## Vercel Production

### First deployment

1. Create a Turso database. Add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` to the Production environment of the Vercel project. The address must not contain credentials or query parameters. Keep the production values out of Preview and Development.
2. Enable the [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables). The migration step uses them to recognize a production build.
3. Add `CRON_SECRET` for the daily maintenance at 05:00 UTC and any optional services you want.
4. Deploy to production.
5. Create the first administrator from a local checkout. The commands read the token and the password without showing them or saving them in the shell history.

   ```sh
   export TURSO_DATABASE_URL=libsql://your-database.turso.io
   read -rs TURSO_AUTH_TOKEN && export TURSO_AUTH_TOKEN
   read -rs ADMIN_PASSWORD && export ADMIN_PASSWORD
   npx prisma generate
   npm run db:bootstrap
   unset TURSO_DATABASE_URL TURSO_AUTH_TOKEN ADMIN_PASSWORD
   ```

### What a production build does

The [build command](../vercel.json) runs `npm run build` first. After a successful build `npm run db:migrate:vercel` checks the target and applies pending migrations. It requires `VERCEL=1` and `VERCEL_ENV=production`. Preview, custom preview environments and Development skip the migrations. Missing or conflicting target information, invalid settings and migration errors stop the deployment. The log reports how many migrations were applied. Zero is normal when nothing changed. A build never creates accounts or sample data.

### Before you release a schema change

- Back up the database.
- Keep the change compatible with the version that is running. It still receives requests during the migration. Split incompatible changes across several releases.
- A staged production build also runs migrations. Promoting or rolling back a build does not undo them.
- If two builds compete for a migration, check the result of the first one before you retry the other.

## Your own server

```sh
npm ci
npm run build
npm run db:migrate
npm run db:bootstrap   # only for a new installation, reads ADMIN_PASSWORD
npm start
```

- **Database.** Use an absolute path such as `file:/var/lib/kanban/kanban.db`. The app must be able to write to the directory. Attachments are stored in the database, so they are part of its backup.
- **HTTPS.** In production the sign-in cookie is sent only over HTTPS. Put a reverse proxy in front and let it pass on the original host and protocol.
- **Live updates.** Turn off response buffering for `/api/live`.
- **Uploads.** Allow request bodies of up to 3 MiB for attachments and 32 MiB for board imports.
- **Maintenance.** Call `/api/maintenance` once a day with the value of `CRON_SECRET`. This example reads the header from a file that only the calling user can open:

  ```sh
  # The file contains one line: Authorization: Bearer <value of CRON_SECRET>
  curl --fail --silent --show-error \
    --header @/etc/kanban/maintenance-header \
    https://kanban.example.org/api/maintenance
  ```

## Updates

1. Back up the database. For a SQLite file, stop the app and copy the file together with any `-wal` and `-shm` files next to it.
2. Get the new version and run `npm ci`.
3. Run `npm run build`.
4. Run `npm run db:migrate` once. Stop the app first if the new schema does not fit the running version.
5. Start the new version.

All pending migrations and their records are applied together or not at all. If two runs compete, one of them fails. Retry it when the other has finished. Never use the seed to update an installation.

### From a version before 29 December 2026

- Until then the repository contained a `dev.db` file. Save a copy outside the working directory **before** you pull or switch branches, because the update removes it.
- Existing users have to sign in again, since sessions are now kept on the server.
- Change every password that came from the old sample data.
- The migration derives the stage of each column from its name. Check the stages of columns with your own names.

## Migrations

The migration script reads the directories in `prisma/migrations` in order. Use a new directory for every change and never edit one that has been applied.

- End each SQL statement with a semicolon at the end of a line. The script sends the statements one by one.
- Do not use transaction commands. Triggers must not contain a semicolon at the end of an inner line.
- The script compares SHA-256 checksums. Old records that hold only the directory name are accepted for the original five migrations.
- A database that already has the task status columns of April 2026 without a record is recognized and marked as migrated.
- Unknown, incomplete or changed migrations stop the script. Inspect the database against a backup before you repair anything.

Keep the Prisma command line, client and libSQL adapter on the same 7.x version. When you upgrade Prisma or esbuild, review their install scripts and update `allowScripts` in [package.json](../package.json).

## Checks

Run `npx playwright install chromium` once. `npm run check` then runs these steps in order:

1. `npm run typecheck` generates the Prisma client and the route types and runs TypeScript.
2. `npm run lint` runs Oxlint with type information.
3. `npm test` runs the Vitest suites. Every test file gets its own temporary database.
4. `npm run test:e2e` builds the app and runs Playwright against a production server on port 3317 with a temporary database and test accounts.

No step uses the database in `.env` or a Turso token.

## Screenshots

The PNG files in `doc/assets` are taken by [scripts/screenshots.ts](../scripts/screenshots.ts). Run it after a visible change to the interface or the demo data:

```sh
npm run screenshots                         # all pictures
npm run screenshots -- board board-dark     # only these
npm run screenshots -- --out /tmp/pictures  # into another directory
```

The command builds the app and starts it with a temporary database that contains only the demo data and an administrator. It uses neither the database nor the services in `.env`. It needs the Chromium from the [checks](#checks).

The interface is English in all pictures. The dates in the demo data follow the current day, so a new run also changes pictures of views that are still the same.

For a new picture, add an entry to `shots` in the script. It names the user, the page, the size and the steps before the picture is taken.
