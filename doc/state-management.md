# State and routing

The server holds the data, and the address says what is shown. The browser keeps only what belongs to the current view, such as an open dialog or an unsaved text. It has no store for tasks or boards.

## Where state lives

| State | Place |
|---|---|
| Boards, tasks, comments and settings | Database. Each page loads what it needs on the server |
| Page, filters, month, open card | [URL parameters](#url-parameters) |
| Current user, boards in the sidebar, number of unread notifications | Context of the workspace layout, read with `useWorkspace()` |
| Filters and swimlanes of a board | The board component. A saved view stores them in the database |
| Unsaved text, open dialogs, error messages | The component that shows them |
| Collapsed sidebar | A small Zustand store, until the page is reloaded |
| Language and theme | The cookie `kanban_language` and the local storage of the browser |

The context also contains `now`, the time at which the server rendered the layout. The age of cards and overdue dates are calculated from it, so server and browser show the same result.

`useCanEdit()` decides which buttons appear. It does not protect anything. Every action checks the rights again on the server.

## URL parameters

The server checks all parameters. An invalid value falls back to the default. Only an unknown board in **Analytics** or **Automation** leads to the page for missing content.

| Page | Parameters |
|---|---|
| `/tasks` | `q`, `status`, `priority`, `board`, `assignee`, `label`, `sort`, `view`, `page` |
| `/boards/[id]` | `card` opens a task of this board in the quick view |
| `/planning` | `month` as `YYYY-MM`, `view=timeline`, `board` |
| `/analytics` | `days` with 7, 14, 30, 90 or 180, `board` |
| `/automation` | `board` |
| `/search` | `q` |
| `/admin/workspace` | `page` of the audit log |
| `/login` | `next` with the page to open after sign-in, `sso=error` |
| `/settings` | `sso=error` |

### Task list

| Parameter | Values |
|---|---|
| `view` | `archive`, `trash`, `backlog` or `templates`. Without it the list shows all active tasks |
| `status` | `OPEN`, `DONE`, `CANCELLED`, `PLANNED` (open and on a board), `READY` (in a to-do column), `IN_PROGRESS`, `BLOCKED`, `LATE`, `TODAY` |
| `priority` | `LOW`, `MEDIUM`, `HIGH` |
| `board` | ID of a board, or `none` for tasks without a board |
| `assignee` | `me` or `none` |
| `label` | ID of a label |
| `sort` | `title`, `due`, `priority`, `oldest`, `updated` or `assignee`. Without it the newest tasks come first |

`parseFilters()` and `taskPageUrl()` in [filters.ts](../src/features/tasks/filters.ts) translate between the address and the filters. A page holds 20 tasks. Tasks with equal values are ordered by ID. If a page no longer exists because tasks were moved or deleted, the last one is shown. The backlog always keeps its own order.

### Return after sign-in

`pageUser()` sends people without a session to `/login` and puts the requested page into `next`. `safeDestination()` accepts only pages of this app, so a prepared link cannot lead to another site. The task list keeps its filters. Other pages open with their defaults.

## Live updates

Changes by other people appear within a few seconds. The browser learns only that something has changed. It then asks the server for the page again, with the rights that apply at that moment.

1. [LiveUpdates](../src/features/collaboration/live-updates.tsx) opens an event stream to `/api/live` while the browser tab is visible.
2. Every two seconds the server checks the session and the counters in the table [Pulse](database.md#live-updates). It turns the user, the role, the visible boards and the counters into one checksum.
3. If the checksum differs from the one on the page, the browser calls `router.refresh()`. This replaces the data and keeps the state of components, for example a comment that is being written.
4. After about 22 seconds the server ends the stream, and the browser connects again. No request stays open for long.
5. If the session has ended, the refresh leads to the sign-in page.

The stream contains no titles, names or IDs. The settings of a proxy are described under [your own server](setup.md#your-own-server).

## Showing a change before it is saved

- **Moves and checklist.** `useOptimistic` shows the new position or the ticked item at once. When the action has finished, the stored state takes over, also after an error.
- **While dragging.** The preview is separate local state and is never sent to the server. See [drag and drop](feature-drag-and-drop.md).
- **Everything else** waits for the server. A form cannot be sent twice in the meantime.

[useMutation](../src/components/use-mutation.ts) runs all changes. It ignores further clicks while one is in progress. After a failure it shows a message and refreshes the page, so the next attempt starts from the current state.

## Conflicts

The task editor, the form for a comment and the access dialog remember the version from the moment they were opened. A selection in the task list remembers the versions from the moment of ticking. If someone else changes the task in between, a live update refreshes the page behind the dialog, but the old version is still sent. The server then refuses the change instead of overwriting the other person's work. The task editor keeps the text so that it can be copied.

Small changes on the task page, for example a new checklist item, use the version that is currently shown.
