# Architecture

Kanban is a modular monolith. Next.js renders the pages and offers Server Actions and Route Handlers. Prisma talks to SQLite or Turso through the libSQL adapter. The web interface and the REST API use the same task services, so both follow the same rules.

## Directories

| Path | Content |
|---|---|
| `src/app` | Pages, layouts and Route Handlers. Signed-in pages are in the group `(workspace)` |
| `src/features` | One directory per module with its queries, actions, services and components |
| `src/components` | [Shared components](components.md). Basic controls are in `ui` |
| `src/lib` | Prisma client, ordered lists, input formats, HTTP helpers and shared types |
| `src/generated/prisma` | Generated Prisma client, not in Git |
| `prisma` | Schema, migrations, seed and demo data |
| `scripts` | Migration script, first administrator, demo loader and [screenshots](setup.md#screenshots) |
| `tests` | Vitest suites. The browser tests are in `tests/e2e` |

## Modules

| Module | Responsibility |
|---|---|
| [auth](../src/features/auth) | Sessions, passwords, sign-in, single sign-on and the check of the current user |
| [users](../src/features/users) | Accounts, profile and the choice of assignees |
| [boards](../src/features/boards) | Boards, columns, workflow rules, access, saved views, templates and transfer |
| [tasks](../src/features/tasks) | Lifecycle, placement, limits, versions, history, comments, labels and attachments |
| [collaboration](../src/features/collaboration) | Notifications, dashboard, inbox, search and live updates |
| [planning](../src/features/planning) | Calendar and timeline |
| [reports](../src/features/reports) | Flow metrics and exports |
| [automation](../src/features/automation) | Board rules and scheduled work |
| [integrations](../src/features/integrations) | REST API, tokens, delivery queue and outbound destinations |
| [admin](../src/features/admin) | Teams, invitations and the audit log |
| [i18n](../src/features/i18n) | German translations and the choice of language |

Most modules use the same file names:

| File | Role |
|---|---|
| `queries.ts` | Reads data for a page and limits it to what the user may see |
| `actions.ts` | Server Actions. They check the user and the input, then call a service |
| `service.ts` | Changes data inside a transaction |
| `access.ts` | Conditions for visible and editable records |
| `schemas.ts` | Zod schemas for all input |
| `projection.ts` | The fields that are loaded with a record |

## The path of a request

**Opening a page.** The page calls `pageUser()`, which returns the signed-in user or redirects to the sign-in page. It then calls the queries of its module. Every query checks the session again and adds the access conditions to the database query. A layout is not enough as protection, because it does not run again on every navigation.

**Changing something.** Moving a card shows all the steps:

1. The board shows the new position at once and calls a [Server Action](server-actions.md) with the task, its version, the target column and the position.
2. The action checks the role and the format of the input. The user always comes from the session, never from the input.
3. The service opens a transaction. It reads the task with the access conditions, compares the version and checks limits and transition rules.
4. It updates both columns, derives the status from the stage, applies the rules of the board and writes the history.
5. The same transaction creates the notifications and the outbound events.
6. After the commit the action invalidates the pages of the workspace. Other browsers learn about the change through [live updates](state-management.md#live-updates).

If a step fails, nothing is saved, and the board returns to the stored state.

## Routes

| Path | Content |
|---|---|
| `/` | Redirects to the boards or to the sign-in page |
| `/login` | Sign-in with a checked return address |
| `/invite` | Accepts a one-time board invitation |
| `/dashboard`, `/inbox`, `/search` | Own work, notifications and search |
| `/boards`, `/boards/[id]` | Accessible boards and a single board |
| `/tasks`, `/tasks/[id]` | Filtered task list and a single task |
| `/planning`, `/analytics` | Calendar, timeline and flow metrics |
| `/automation` | Board rules, for people who manage a board |
| `/integrations` | Tokens, calendar feed and outbound connections |
| `/settings` | Profile, language, single sign-on and password |
| `/admin/workspace`, `/admin/users` | Teams, invitations, audit log and accounts, for administrators |

| Route Handler | Access | Purpose |
|---|---|---|
| `/api/v1/*` | API token | [REST API](integrations.md#rest-api) |
| `/api/live` | Session | Signals that something visible has changed |
| `/api/files/[id]` | Session | Downloads an attachment |
| `/api/export/[format]` | Session | CSV, Excel and iCal files |
| `/api/calendar/[feed]` | Secret address | Calendar subscription |
| `/api/boards/transfer` | Session of an administrator | Exports and imports a board as JSON |
| `/api/maintenance` | `CRON_SECRET` | Scheduled work |
| `/api/oidc/callback` | Signed state cookie | Return from Google or Microsoft |

## Boundaries

- Client components receive only prepared data. The Prisma client and the services are marked with `server-only`, so importing them into browser code breaks the build.
- Accounts are loaded with a fixed set of public fields, which never includes the password hash.
- Outbound addresses and credentials come only from environment variables. A board can choose a destination but not enter an address.
- An administrator action, a role change or a change to a board's structure leaves an entry in the audit log.
