# Database

The authoritative data model lives in [schema.prisma](../prisma/schema.prisma). Use the [release procedure](setup.md) for all schema changes. The app uses Prisma with the libSQL adapter for local SQLite and remote Turso.

## Users

The stored role is ADMIN, USER or VIEWER. Sessions belong to a user and are revoked server-side. The database enforces role, status and priority domains through CHECK constraints in addition to the Prisma enums and input schemas. Removing a user clears nullable task assignee, creator and editor references.

## Task lifecycle

Tasks are shared between the task list and boards. A task belongs to at most one column. The board is reached through the column. Priorities are LOW, MEDIUM and HIGH.

| Condition | Stored status | Display |
|---|---|---|
| Open task without a board | OPEN | Open |
| In a TODO column | OPEN | Planned |
| In an IN_PROGRESS column or started outside a board | OPEN | In progress |
| In a DONE column | DONE | Done |
| Completed outside a board | DONE | Done |
| Cancelled outside a board | CANCELLED | Cancelled |

Moving a task into a DONE column records its completion time. Moving it back to another stage reopens it. Changing a column's stage updates its active tasks atomically. Free-form column titles do not control workflow. Direct status edits are available off-board. Explicit detachment and board deletion preserve the lifecycle and history, remove the column reference and reset active positions to zero. Archived positions remain null. A non-empty column cannot be deleted independently. Rules, allowed transitions and capacity groups referencing a column must be updated before deletion.

StageVisit records the actual board, column, phase and waiting flag at the time of each transition. The start of an active cycle is separate from task creation. BlockPeriod tracks each explicit block. A migration starts observing an existing card without fabricating a cycle start. Ticket assigns stable, non-reused numeric references. Unplaced cards use backlogRank for their manual order. Archived cards and trash have no active rank. The [user guide](kanban.md) defines the metrics and restore behavior.

The migration infers stages from the old default column names and common German equivalents. Review custom stages after upgrading. Existing completed tasks use the last edit time as the best available completion time. Legacy NEW and PLANNED values outside a board become OPEN. REVOKED becomes CANCELLED.

## Ordering and concurrency

Column positions are unique and contiguous per board. Active card positions are unique and contiguous per column. Position starts at zero. The backlog orders unplaced tasks independently of their column positions. Migration uses stable ID tie-breakers when compacting existing gaps or ties. A transaction adjusts sibling positions through a temporary disjoint range, avoiding transient collisions with SQLite's immediate unique constraints.

Each task write checks the version read by the editor. Edits and moves increment it. A stale write fails and leaves the stored record unchanged. Reindexing unrelated siblings does not count as a content edit. Mutations and their history entries commit together. Deleting a task permanently also deletes its history.

## Structured task history

Each event stores its task, event type, actor ID, username snapshot, timestamp and optional JSON values before and after the change. Placement snapshots contain board and column IDs, names and the position. Assignment snapshots contain the user ID and username. Dates use the calendar date in UTC. The UI formats event codes at read time. No-op edits leave versions and history untouched.

The migration preserves all historical names, change types, details, IDs and timestamps. Unknown codes become LEGACY. Old entries deliberately have no actor ID because a username could have been reused. Removing a user nulls actor references and keeps the original display names.

## Access and collaboration

BoardMember uses a composite primary key of board and user. The board visibility determines the default access. The optional column remains the source of board membership for active and archived tasks. The adminOnly flag is restricted to unplaced tasks. Archived tasks keep a null rank, enforced with a CHECK constraint. The active task query uses an index on archive time, creation time and ID.

TaskComment points to a task and optionally a user. TaskLabel connects a task to a reusable Label with a normalized key unique within its catalog and an enumerated color. See [collaboration](collaboration.md) for role, deletion and restoration semantics.
