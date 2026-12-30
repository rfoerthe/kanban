# Database

The data model is defined in [schema.prisma](../prisma/schema.prisma). Kanban uses Prisma with the libSQL adapter, for a local SQLite file as well as for Turso. How to change the schema is described under [migrations](setup.md#migrations).

## Tables

| Area | Tables | Purpose |
|---|---|---|
| Accounts | `User`, `Session`, `LoginAttempt`, `Identity`, `ApiToken` | Profile and role, sign-ins, failed attempts, connected providers, API and calendar tokens |
| Access | `BoardMember`, `Team`, `TeamMember`, `BoardTeam`, `Invitation` | Direct roles, teams with their boards, open invitations |
| Boards | `Board`, `Column`, `BoardTemplate`, `Automation`, `SavedView`, `Favorite` | Workflow settings, stages and rules, templates, automation, personal and shared views |
| Tasks | `Task`, `Ticket`, `ChecklistItem`, `TaskLink`, `TaskPerson`, `Label`, `TaskLabel` | The task, its KAN number, checklist, relations, additional assignees and watchers, labels |
| Discussion and files | `TaskComment`, `Attachment`, `WorkLog` | Comments, files and logged time |
| Flow | `StageVisit`, `BlockPeriod`, `TaskHistory` | Time in each stage, blocked periods and every change |
| Messages | `Notice`, `Integration`, `Delivery` | Inbox, connected destinations and the queue of outbound events |
| Operation | `Audit`, `Pulse` | Audit log and counters for live updates |

The migration script keeps its own records in `_prisma_migrations`. Attachments are stored as bytes in the database, which makes them part of every backup.

The application checks all input. CHECK constraints repeat the most important rules in the database:

- Roles, statuses, priorities, stages, visibilities and label colors accept only known values.
- A task has a completion time exactly when its status is DONE.
- A task in a column cannot be cancelled.
- An archived task has no position, and an active one always has one.
- Only tasks without a column can be limited to administrators.
- A task in the trash is archived as well.

## Task lifecycle

A task is in one column or in none. The board follows from the column. The stage of the column determines the status, whatever the column is called.

| Situation | Stored status | Shown as |
|---|---|---|
| Without a board, not started | OPEN | Open |
| In a TODO column | OPEN | Planned |
| In an IN_PROGRESS column, or started without a board | OPEN | In progress |
| In a DONE column | DONE | Done |
| Completed without a board | DONE | Done |
| Cancelled without a board | CANCELLED | Cancelled |

- Moving a task into a DONE column records the completion time and ends an active block. Moving it back reopens the task.
- Changing the stage of a column updates all active tasks in it in the same transaction.
- The status can be edited directly only while the task has no board.
- Deleting a board keeps its tasks, their status and their history. Active tasks get position zero, archived ones stay without a position.
- A column can be deleted only when it holds no tasks, archived ones included, and when no transition rule, capacity group or automation refers to it.

### Measured times

`StageVisit` stores board, column name, stage and the waiting mark at the time of each move. Later changes to the workflow therefore do not alter past figures. The start of work is separate from the creation date. `BlockPeriod` stores each block with its reason. The [user guide](kanban.md#kennzahlen-lesen) (German) defines the metrics.

### Numbers and order in the backlog

A trigger gives every new task a `Ticket`. Its number never changes and is never used again. Tasks without a board are ordered by `backlogRank`, independently of the positions in columns.

## Ordering and concurrency

Columns have consecutive positions within a board, and active cards within a column. Both start at zero, and a unique constraint prevents duplicates. SQLite checks it after every single row. To insert or remove an item, the transaction first moves the affected positions into a free range and then to their targets.

Every task has a version. An edit or a move increases it, while renumbering the neighbors does not. A write must name the version it is based on:

- If the version is outdated, nothing is written, and the user gets the current state.
- Comments have their own version. Board access has one as well, called `accessVersion`.
- Rules that run after a move belong to the same transaction and the same version.

Changes and their history entries are saved together or not at all.

## History

Each entry in `TaskHistory` stores the task, the kind of event, the user, the user's name at that time, the time and, where useful, the values before and after. A placement contains the IDs and names of board and column and the position. Due dates are calendar dates in UTC. The texts are created only when the page is shown. An edit without a change creates neither a version nor an entry.

Comments appear in the history only with their ID, so a deleted text is really gone. If an account is deleted, its entries keep the name and lose the reference.

Entries from the first version keep their names, times and details. Kinds that are no longer known are stored as LEGACY, and these entries have no user ID because a name could have been used again.

## Labels

A label belongs to a catalog, and its name is unique there without regard to case. The field `scope` contains the catalog:

| Value | Used for |
|---|---|
| `team` | Team boards and ordinary tasks without a board |
| `board:<id>` | One restricted board |
| `admins` | Tasks that only administrators can see |

When a task changes the catalog, matching labels are reused and missing ones are copied. Labels without tasks are removed.

## What is deleted together

| Deleted | Also removed | Kept |
|---|---|---|
| Task, for good | Comments, attachments, checklist, relations, logged time, notifications and history | Its number is not reused |
| Board | Columns, roles, views, rules, invitations and outbound connections | Tasks with comments and history |
| Account | Sessions, tokens, connected providers, roles, notifications, favorites and views | Comments, history and logged time |

Tasks of a deleted restricted board become visible only to administrators.

## Live updates

Triggers increase a counter in `Pulse` whenever boards, columns, tasks, history, notifications, favorites or saved views change. The counters are kept per scope: `b:<board>`, `u:<user>`, `team` and `admins`. They contain no content. [State and routing](state-management.md#live-updates) describes how the browser uses them.
