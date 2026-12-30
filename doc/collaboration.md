# Board access, discussions and archive

This guide explains who sees which boards and tasks, how people talk about a task and what happens to tasks that are no longer needed. The rights of each role are listed in the [README](../README.md#who-can-do-what).

## Board access

A **team board** is visible to every account. Everyone with the role User can edit it, unless their role on this board is Viewer.

A **restricted board** is visible only to administrators, to people with a role on the board and to teams with a grant. For everyone else it does not appear in lists, search, metrics, notifications, exports or the API.

| Account | Team board | Restricted board |
|---|---|---|
| Administrator | Manage | Manage |
| User without a role on the board | Edit | No access |
| User in a team with the grant Viewer | Edit | Read |
| User in a team with the grant Editor | Edit | Edit |
| User with the role Viewer on the board | Read | Read |
| User with the role Editor on the board | Edit | Edit |
| User with the role Board manager on the board | Manage | Manage |
| Viewer | Read | Read, with a role or a team grant |

A role that a person has directly on the board takes precedence over the grants of their teams. An account with the role Viewer never gets more than read access.

### Changing access

- **People.** Open **Board options → Board access** on the board. Administrators can change everything there. Board managers can give and remove the roles Viewer and Editor. They can change neither the visibility nor the list of board managers.
- **Teams.** Administrators create teams under **Administration** and choose which boards a team can read or edit.
- **Invitations.** Administrators can also create a one-time link there, see [invitations](authentication.md#invitations).

<p align="center">
  <img src="assets/access.png" width="720" alt="The administration page with a team, its members and board grants, and the invitations to a board">
</p>

When people lose access, they are also removed from the tasks of the board: as assignees, additional assignees and watchers. Their notifications about these tasks are deleted. The history records each assignment that was cleared.

If someone else has changed the access in the meantime, saving fails. Open the dialog again to see the current state.

### Tasks without a board

Tasks in the backlog are visible to every account, and everyone with the role User can edit them. There is one exception: when an administrator takes a task off a restricted board or deletes such a board, the tasks stay visible only to administrators. The task list marks them **Admins only**. As soon as such a task is on a board again, the access to that board applies.

### Moving a task to another board

A task takes its comments, files and history along. Everyone who can see the new board can read them. Links to other tasks are removed, because they could reveal something about the old board. If the assignee cannot see the new board, the assignment is cleared. Only administrators can move tasks out of a restricted board.

## Comments and mentions

- Everyone who can edit a task can comment on it. A comment supports Markdown and has up to 5,000 characters.
- Authors can change their own comments. Authors and administrators can delete them.
- Type `@` and the beginning of a username to see suggestions. A name with spaces is written as `@[anna schmidt]`. Only people who can see the task are suggested and notified.
- The history shows that a comment was added, changed or deleted, but never its text. A deleted comment is gone for good.

## Notifications

The inbox shows changes to a task to its assignees, to everyone who watches it and to people who were mentioned. Nobody is notified about their own changes. Everyone who can see a task can watch it, also with read access only.

The [daily maintenance](integrations.md#wartung) adds reminders for tasks that are due within two days, due today or overdue. Each reminder appears once per person, task and date. Next to the notifications the inbox lists all assigned and watched tasks that are due soon or overdue.

Kanban sends no emails about tasks. Use an [outbound event](integrations.md#ausgehende-ereignisse) to inform a chat channel.

## Labels

Add a label on the task page. Choose an existing one or enter a new name with up to 32 characters and pick one of six colors. Upper and lower case make no difference, and the first spelling and color are kept.

All team boards and all tasks without a board share one list of labels. Every restricted board has its own, so its label names are not visible elsewhere. When a task changes the list, its labels come along: matching ones are reused and missing ones are created. A label without tasks disappears by itself.

## Archive and trash

| | Archive | Trash |
|---|---|---|
| Meant for | Finished work that should stay available | Tasks that are no longer needed |
| Where to find it | **Tasks → Archive** | **Tasks → Trash** |
| Move there and restore | Everyone who can edit the board | Everyone who can edit the board |
| Found by the search | Yes | No |
| Counted in the flow metrics | Yes | No |
| Delete for good | Move to the trash first | Administrators |

- Archived and deleted tasks are read-only and do not count towards limits. An open block ends.
- A restored task returns to the end of its column. Limits that are enforced and the readiness check apply, while restrictions to certain source columns do not. If the board no longer exists, the task returns without a board.
- Completed tasks can be archived automatically. Set the number of days under **Board options → Workflow settings**.
- A column can be deleted only when no task is left in it, including the archive and the trash.
- Deleting for good also removes comments, files, logged time and the history. This cannot be undone.

## Audit log

Administrators find the log under **Administration**. It lists the time, the person, the kind of change and the ID it refers to. Changes to a task are not in this log but in the history of the task.

| Area | Entries |
|---|---|
| Accounts | `USER_CREATED`, `USER_UPDATED`, `USER_DELETED`, `PASSWORD_RESET` |
| Single sign-on | `SSO_CONNECTED`, `SSO_DISCONNECTED`, `SSO_SIGN_IN` |
| Tokens | `TOKEN_CREATED`, `TOKEN_REVOKED`, `CALENDAR_CREATED` |
| Teams and invitations | `TEAM_SAVED`, `TEAM_DELETED`, `INVITE_CREATED`, `INVITE_SENT`, `INVITE_REVOKED`, `INVITATION_ACCEPTED` |
| Boards | `BOARD_CREATED`, `BOARD_RENAMED`, `BOARD_DELETED`, `BOARD_ACCESS_UPDATED`, `WORKFLOW_UPDATED`, `COLUMN_CREATED`, `COLUMN_UPDATED`, `COLUMN_MOVED`, `COLUMN_DELETED` |
| Templates and transfer | `TEMPLATE_CREATED`, `TEMPLATE_APPLIED`, `TEMPLATE_REMOVED`, `BOARD_EXPORTED`, `BOARD_IMPORTED`, `IMPORT_MEMBERS`, `IMPORT_SCHEDULES` |
| Automation | `RULE_CREATED`, `RULE_ENABLE`, `RULE_DISABLE`, `RULE_DELETE`, `MAINTENANCE`, `RECURRENCE` |
| Outbound events | `INTEGRATION_ENABLED`, `INTEGRATION_DISABLED`, `DELIVERIES` |
| Tasks | `TASK_PURGED`, when a task was deleted for good |
| Demo data | `DEMO_DATA_LOADED`, `DEMO_DATA_REPLACED`, `DEMO_DATA_REMOVED`, written by the [demo commands](../prisma/demo/README.md) |

Sign-ins with a password are not recorded.
