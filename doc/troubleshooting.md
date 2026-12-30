# Troubleshooting

Find the message or the symptom, then follow the second column. Commands and settings are explained in the [setup guide](setup.md).

## Installation and migrations

| Message | What to do |
|---|---|
| `Set TURSO_DATABASE_URL before migrating.` | Copy `.env.example` to `.env` and run the command in the project directory. |
| `Cannot find module '../src/generated/prisma/client'` | Run `npx prisma generate`. |
| `Invalid input: expected string, received undefined` during the seed or bootstrap | `SEED_ADMIN_PASSWORD` or `ADMIN_PASSWORD` is not set. In `.env`, remove the `#` in front of it. |
| `Use at least 15 characters` | Choose a password of 15 to 256 characters. |
| `Seeding is restricted to local development databases.` | The seed accepts only addresses that start with `file:` and never runs in production. Use `npm run db:bootstrap` there. |
| `Seed requires an empty database. Existing data was preserved.` | The database is already in use. Nothing was changed. |
| `Bootstrap requires an empty user table.` | An account exists already. Ask an administrator to reset your password under **Users**. |
| `Unknown, out-of-order or incomplete migration: …` | The database is newer than your checkout or comes from another branch. Get the matching version, or use a different database file. |
| `Migration checksum mismatch: …` | A migration was edited after it had been applied. Restore the original file from Git and put the change into a new migration. |
| `Partial Task status migration. Inspect schema before retrying.` | An old migration was interrupted. Compare the database with a backup before you repair it. |

A page that shows **Could not load your workspace** while others work often means that a migration is missing. The server log then contains `no such column` or `no such table`. Run `npm run db:migrate` and restart the app.

### Vercel builds

| Message | What to do |
|---|---|
| `Cannot identify the deployment target. Check Vercel system environment variables.` | Enable the system environment variables in the project settings and deploy again. |
| `Use a remote TURSO_DATABASE_URL without credentials or query parameters.` | Enter the plain database address and put the token into `TURSO_AUTH_TOKEN`. A `file:` address does not work on Vercel. |
| `Set TURSO_AUTH_TOKEN for Vercel Production.` | Add the token to the Production environment. |
| `Skipping database migrations for Vercel preview.` | This is intended. Only production builds change the database. |

## Demo data

| Message | What to do |
|---|---|
| `Set TURSO_DATABASE_URL to a local file: database in .env.` | `npm run db:demo` works only with a local file. Use `npm run db:demo:prod` for a remote database. |
| `Create an administrator first: …` | Run the command from the message, then load the demo data again. |
| `These names are already in use: …` | Accounts, teams or boards with these names exist already. Rename them before loading. |
| `Deploy first. The database lacks these migrations: …` | The remote database is older than your checkout. |
| `Update this checkout. It does not know the migrations …` | The remote database is newer than your checkout. |
| `Enter TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env.prod, then try again.` | The first call has created `.env.prod`. Fill in both values. |
| `Add --yes to continue without a terminal.` | The command asks before it changes or deletes data. In a script, confirm with `-- --yes`. |

## Sign-in

**The sign-in page comes back without an error.** The app runs in production mode and you opened it over plain HTTP. The browser then discards the session cookie. Use HTTPS. On your own computer http://localhost works in most browsers, and `npm run dev` always does.

**Too many sign-in attempts. Try again in 15 minutes.** Five attempts for the same username have failed. The pause ends 15 minutes after the first one. A new password does not shorten it.

**The button for Google or Microsoft is missing.** The app shows a provider only when `KANBAN_ORIGIN` and all of its variables are valid. `ENTRA_TENANT_ID` must be the GUID of the tenant, not its name.

**Could not sign in. Check your connection in Settings or try again.** Sign in with your password first and connect the provider under **Settings**. If it is connected already, compare the redirect address at the provider with `KANBAN_ORIGIN` followed by `/api/oidc/callback`.

**The only administrator has lost the password.** There is no recovery command. Keep a second administrator account.

## Boards and tasks

| Message or symptom | What to do |
|---|---|
| **The column WIP limit has been reached.** The same exists for groups and the whole board | Finish or move another card first. A board manager can change the limit or turn off **Enforce limit**. |
| **This transition is not allowed.** | The column accepts cards only from certain columns. Open **Column policies** at its top to see them. |
| **Resolve blocks, incomplete checklists, subtasks and dependencies first.** | The column checks whether a card is ready. Settle the open items on the card. |
| **Unable to move this item. Check for changes and try again.** | Someone changed the card at the same time. The page has loaded the new state, so try again. |
| A column has no **Add task** button | The column restricts where cards come from, or you can only read the board. |
| A column cannot be deleted | Cards are still in it, including the archive and the trash, or a transition rule, a capacity group or an automation refers to it. |
| A task has disappeared | Look in **Tasks → Archive** and **Trash**. If it moved to a restricted board, you may no longer have access. |
| An upload fails | Files may have up to 2 MiB. A proxy in front of the app may allow less. |
| An import fails | The file must have the format `kanban-board-v1` and at most 32 MiB. Your hosting service may set a lower limit. |

## Live updates

**Changes by others appear only after a reload.** The proxy probably holds back the response of `/api/live`. Turn off buffering for this path. A browser tab in the background is not updated until you return to it.

**The log shows `/api/live` again and again.** This is normal. Each connection ends after about 22 seconds, and the browser opens the next one.

## Scheduled work

| Symptom | What to do |
|---|---|
| `/api/maintenance` answers with HTTP 503 | Set `CRON_SECRET` and restart or redeploy the app. |
| `/api/maintenance` answers with HTTP 401 | The header must be `Authorization: Bearer` followed by the value of `CRON_SECRET`. |
| A recurring task was not created | The job runs once a day. The board needs a column in the to-do stage that has room and accepts new cards. The task stays due and is tried again. |
| Completed cards are not archived | Set the number of days under **Workflow settings**. Task templates and recurring tasks are left out. |

An administrator can start the job at any time under **Automation → Run maintenance**. The result shows how many tasks were created, archived and failed.

## Outbound events

| Symptom | What to do |
|---|---|
| **Setup required** next to a destination | One of its variables is missing or its address is not HTTPS. |
| **Sending is disabled in this environment.** | Set `KANBAN_DELIVERIES=enabled`. |
| Nothing arrives | Connect the destination for each board under **Integrations**. Events from before that are not sent. |
| Some events never arrive | After six failed attempts an event is given up. Check address and token at the destination. |

The status codes of the REST API are in the [operations guide](integrations.md#rest-api) (German).

## Ask for help

Open an [issue](https://github.com/rfoerthe/kanban/issues) with the message, the version of Node.js and the steps that lead to the problem. Leave out passwords, tokens and database addresses.
