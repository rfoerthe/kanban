# Architecture

The application is a modular monolith. Next.js renders the routes and exposes Server Actions and Route Handlers. Prisma uses the libSQL adapter for SQLite or Turso. The REST API shares the task services with the web interface.

## Modules

| Module | Responsibility |
|---|---|
| [auth](../src/features/auth) | Credentials, server sessions, sign-in, self-service password change |
| [users](../src/features/users) | Administration, user projections, assignment lookups |
| [boards](../src/features/boards) | Board structure, column stages and drag previews |
| [tasks](../src/features/tasks) | Task lifecycle, placement, versions and history |
| [admin](../src/features/admin) | Teams, invitations and audit views |
| [automation](../src/features/automation) | Single-pass event rules and scheduled work |
| [collaboration](../src/features/collaboration) | Notifications, dashboard, search and scoped live updates |
| [planning](../src/features/planning) | Calendar and timeline |
| [reports](../src/features/reports) | Historical flow analysis and file exports |
| [integrations](../src/features/integrations) | Token-authenticated API, delivery queue and external destinations |
| [i18n](../src/features/i18n) | English and German interface and language preference |
| [db](../src/lib/db) | Prisma client and ordered list operations |

Feature components use public actions and query results. Actions derive the actor from the verified session and validate input with strict Zod schemas. Server-only services coordinate transactions. Queries apply authorization before selecting UI data. Projections limit fields on related entities, especially users.

## Example workflow

Moving a card validates the actor, task version, target column and index. The task service updates both lists inside one transaction, derives the lifecycle from the target stage and writes typed move and status events. The action invalidates the displayed data after commit. A failed operation leaves both lists and the event log unchanged.

Board deletion and column stage changes use the same event writer as task edits. Removing an assignee during user deletion also increments the task version and logs the change. See [database rules](database.md) and [authentication](authentication.md).

## Routes

| URL | Server data |
|---|---|
| `/` | Redirect by session status |
| `/login` | Sign-in, with a validated local return path |
| `/boards` | Accessible board summaries |
| `/boards/[id]` | One board and its cards |
| `/tasks` | Filtered task page |
| `/tasks/[id]` | Task details and history |
| `/admin/users` | Administrator-only account management |
| `/settings` | Profile, language, SSO connections and password change |
| `/dashboard`, `/inbox`, `/search` | Work, activity, reminders and search for the current account |
| `/planning`, `/analytics` | Calendar, timeline and measurements across accessible work |
| `/automation`, `/integrations` | Rule management, tokens and outbound connections |
| `/admin/workspace` | Teams, invitations and audit trail for global administrators |
| `/invite` | One-time board invitation |
| `/api/v1/*` | Personal bearer-token API |
| `/api/live`, `/api/files/*`, `/api/export/*`, `/api/boards/transfer` | Scoped events, authenticated downloads and board exchange |
| `/api/maintenance`, `/api/oidc/callback` | Scheduled jobs and federated sign-in |

Routes share a navigation layout. The pages and queries perform their own authorization checks, including during client navigation. See [state and routing](state-management.md).
