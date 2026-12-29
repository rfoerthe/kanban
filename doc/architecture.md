# Architecture

The application is a modular monolith. Next.js renders the routes and exposes Server Actions. Prisma uses the libSQL adapter for SQLite or Turso. No separate HTTP API is required.

## Modules

| Module | Responsibility |
|---|---|
| [auth](../src/features/auth) | Credentials, server sessions, sign-in, self-service password change |
| [users](../src/features/users) | Administration, user projections, assignment lookups |
| [boards](../src/features/boards) | Board structure, column stages and drag previews |
| [tasks](../src/features/tasks) | Task lifecycle, placement, versions and history |
| [db](../src/lib/db) | Prisma client and ordered list operations |

Feature components use public actions and query results. Actions derive the actor from the verified session and validate input with strict Zod schemas. Server-only services coordinate transactions. Queries apply authorization before selecting UI data. Projections limit fields on related entities, especially users.

## Example workflow

Moving a card validates the actor, task version, target column and index. The task service updates both lists inside one transaction, derives the lifecycle from the target stage and writes typed move and status events. The action invalidates the displayed data after commit. A failed operation leaves both lists and the event log unchanged.

Board deletion and column stage changes use the same event writer as task edits. Removing an assignee during user deletion also increments the task version and logs the change. See [database rules](database.md) and [authentication](authentication.md).
