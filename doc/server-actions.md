# Server actions

Next.js Server Actions are the mutation boundary. Public actions check identity and role and validate all arguments before executing a transaction. Clients never supply the actor.

## Task operations

Creation from a column derives status from its workflow stage. Creation from Tasks accepts a lifecycle status. Both paths support optional assignees and descriptions. Editing, moving, board assignment, removal and deletion require the current task version. A change to a task and its history share a database transaction. Direct lifecycle changes on boards are blocked. See the [database rules](database.md).

## Board operations

Administrators create, rename and delete boards and columns. They can reorder columns and change their workflow stages. Board deletion retains tasks and their history. A column with tasks must be emptied before individual deletion.

## User operations

See [authentication](authentication.md) for sign-in, session lifetime, administrator actions and password management. Role checks run on the server even when buttons are hidden in the UI.
