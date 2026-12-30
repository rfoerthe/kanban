# Users

Administrators create, change and delete accounts under **Users**. Everyone can change their own password, language and connected sign-in providers under **Settings**. Accounts can also be created through an [invitation](authentication.md#invitations).

## Account roles

| Role | Rights |
|---|---|
| Administrator | Everything, on every board |
| User | Edits team boards and all boards with a matching role |
| Viewer | Reads visible boards and tasks, whatever role the board gives them |

The role is read from the database for each request. A change therefore applies at once, without a new sign-in. How it works together with roles on a single board is described under [board access](collaboration.md#board-access).

## Rules

- The last administrator can be neither demoted nor deleted.
- Nobody can delete their own account.
- Usernames are unique and have up to 128 characters. First and last names have up to 100.
- Passwords have 15 to 256 characters, also when an administrator sets them.

## Side effects

| Change | What else happens |
|---|---|
| Role becomes Viewer | All roles on boards become Viewer |
| Role becomes Administrator | Roles on boards are removed, because they are no longer needed |
| An administrator is demoted | The account loses assignments, watched tasks and notifications for everything it can no longer see |
| Password is reset | All sessions, API tokens and calendar feeds of the account end |
| Account is deleted | Assignments are cleared and recorded in the history of each task. Sessions, tokens, board roles, notifications and saved views are deleted. Comments, history and logged time stay, and comments and history keep the name |

Changing a role and deleting an account also increase the versions of the affected tasks and access lists. Someone who has one of them open gets a conflict instead of overwriting the change.

The [audit log](collaboration.md#audit-log) contains `USER_CREATED`, `USER_UPDATED`, `USER_DELETED` and `PASSWORD_RESET`.

## Code

[actions.ts](../src/features/users/actions.ts) checks the role and the input, [service.ts](../src/features/users/service.ts) contains the rules above, each in one transaction. Queries return only the public fields listed in `userFields` and `assigneeFields`, which never include the password hash. For the choice of assignees, `getAssignableUsers()` returns everyone on a team board and only people with access on a restricted one.
