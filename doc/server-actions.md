# Server actions

Every change made in the browser goes through a Server Action. An action can be called directly with any arguments, whatever the interface shows. It therefore checks the user, the role and the input itself.

## All actions

The last column names the lowest role that may call the action. Editor, Board manager and Viewer refer to the [access to the board](collaboration.md#board-access) in question.

| File | Actions | Who |
|---|---|---|
| [auth/actions.ts](../src/features/auth/actions.ts) | `login`, `logout` | Anyone |
| | `changePassword` | Own account |
| [auth/oidc-actions.ts](../src/features/auth/oidc-actions.ts) | `startSso` | Anyone for sign-in, own account for connecting |
| | `unlinkSso` | Own account |
| [i18n/actions.ts](../src/features/i18n/actions.ts) | `chooseLanguage` | Anyone |
| [boards/actions.ts](../src/features/boards/actions.ts) | `createBoard`, `deleteBoard` | Administrator |
| | `updateBoard`, `updateFlow`, `createColumn`, `updateColumn`, `deleteColumn`, `reorderColumns` | Board manager |
| | `getBoardAccess`, `updateBoardAccess` | Board manager. Visibility and managers only for administrators |
| [boards/template-actions.ts](../src/features/boards/template-actions.ts) | `saveBoardTemplate`, `applyBoardTemplate`, `removeBoardTemplate` | Administrator |
| [boards/view-actions.ts](../src/features/boards/view-actions.ts) | `saveView`, `changeFavorite` | Viewer. Sharing a view requires Editor |
| | `removeView` | Owner of the view or administrator |
| [tasks/actions.ts](../src/features/tasks/actions.ts) | `createTask`, `createBacklogTask`, `updateTask`, `moveTask`, `tryMove`, `assignTaskToBoard`, `unassignTaskFromBoard`, `archiveTask`, `trashTask`, `restoreTask` | Editor |
| | `deleteTask` | Administrator |
| [tasks/tool-actions.ts](../src/features/tasks/tool-actions.ts) | `updateTool`, `uploadAttachment`, `copyTask`, `addSubtask`, `bulkEdit`, `relationChoices`, `destinationColumns`, `mentionOptions` | Editor |
| | `watchTask` | Viewer |
| | `emptyTrashItem` | Administrator |
| [tasks/collaboration-actions.ts](../src/features/tasks/collaboration-actions.ts) | `addComment`, `updateComment`, `deleteComment`, `addTaskLabel`, `removeTaskLabel` | Editor. Only authors edit a comment, authors and administrators delete it |
| [collaboration/actions.ts](../src/features/collaboration/actions.ts) | `markRead` | Own notifications |
| [automation/actions.ts](../src/features/automation/actions.ts) | `addRule`, `changeRule` | Board manager |
| | `runMaintenance` | Administrator |
| [integrations/actions.ts](../src/features/integrations/actions.ts) | `createToken`, `revokeToken`, `createCalendarFeed` | Own account. Global viewers get read-only tokens |
| | `toggleIntegration`, `flushDeliveries` | Administrator |
| [admin/teams.ts](../src/features/admin/teams.ts) | `saveTeam` | Administrator |
| [admin/invitations.ts](../src/features/admin/invitations.ts) | `invite`, `revokeInvite` | Administrator |
| | `acceptInvite`, `joinBoard` | Anyone with a valid invitation |
| [users/actions.ts](../src/features/users/actions.ts) | `createUser`, `updateUser`, `deleteUser`, `resetPassword` | Administrator |
| [users/queries.ts](../src/features/users/queries.ts) | `getUsers` | Administrator |
| | `getAssignableUsers` | Editor |

`updateTool` bundles the small changes to a task: block, checklist, time log, relations, additional assignees, details, start without a board and order in the backlog. Its input is a union with the field `type`, defined in [tools-schema.ts](../src/features/tasks/tools-schema.ts).

## Structure of an action

```ts
export async function archiveTask(id: string, version: number) {
  const user = await requireRole(["ADMIN", "USER"]);
  const task = await archive(user, idSchema.parse(id), versionSchema.parse(version));
  refreshTasks();
  return task;
}
```

1. `requireAuth()`, `requireRole()` or `manager()` returns the user from the session. An action never accepts a user as an argument.
2. A strict Zod schema checks every argument. Unknown fields are rejected.
3. A service does the work in a transaction. It repeats the access check there, because rights may have changed in the meantime.
4. The action invalidates the affected pages. Changes to tasks use `refreshTasks()`. If sending is turned on, it also delivers up to five waiting outbound events after the response.

## Errors

Next.js hides the text of thrown errors in production. An action therefore returns results that the user should be able to read:

| Case | Behavior |
|---|---|
| A limit or a transition rule prevents a move | `tryMove` returns `{ ok: false, message }` |
| The task has changed since the dialog was opened | `updateTask` returns `null`. The editor keeps the draft and asks the user to check it |
| Account and password forms | They return `{ success: false, error }` |
| Everything else | The action throws. The form shows a general message and loads the current data |

`WorkflowError` marks the messages that may be shown. The REST API answers these cases with HTTP 409.

## Adding an action

- Put it into the `actions.ts` of its module, with `"use server"` in the first line. Every export of such a file can be called from outside.
- Check the user first, then the input, then the access inside the transaction.
- Require the version when an existing task, comment or access list is changed.
- Record changes to tasks with `record()`. It also creates notifications and outbound events. Use `audit()` for administrative changes.
- Test at least one refusal in `tests`. The request body of an action is limited to 3 MiB in [next.config.ts](../next.config.ts).
