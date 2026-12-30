# Board access, discussions and archiving

## Board access

Boards start with team visibility unless an administrator selects **Restricted board** on creation. Upgrades keep all existing boards visible to the team. Open **Board options → Board access** to change visibility or assign a role. Saving checks the access version so a stale dialog cannot silently overwrite a newer policy.

| Account | Team board | Restricted board |
|---|---|---|
| Administrator | Full management | Full management |
| User with default access | Edit tasks | No access |
| User with explicit editor membership | Edit tasks | Edit tasks |
| User with explicit viewer membership | Read | Read |
| Global viewer | Read | Read only when a member |

Global administrators control visibility and appoint board managers. Board managers may update structure, workflow and ordinary memberships. Explicit user roles override team grants. Restricted boards accept viewer and editor grants from teams. A global viewer cannot acquire edit rights through a board. Changing the global role to viewer downgrades editor memberships. Deleting users also removes their memberships. Removing access clears assignments that are no longer valid and records the change.

The same access rules apply to the sidebar, board page, task search, task details, event history, labels, comments and archives. The server checks source and target access inside task transactions. Users may move cards between columns on boards they can edit. Moving work out of a restricted board is reserved for administrators. Moving to a team board shares the task, previous history and comments with that team. An assignee without access to the destination is removed.

Ordinary tasks without a board are visible to the entire team. When an administrator removes a task from a restricted board or deletes that board, its detached tasks, including archived ones, remain visible only to administrators. Reassigning one to a board explicitly adopts the new board's visibility. The task list marks those detached tasks **Admins only**.

## Comments and labels

Open a card title to see the task detail page. People with edit access can comment and edit their own comments. Authors and administrators can delete comments. Comment versions protect concurrent edits. The task history records the comment ID and event, leaving deleted text out of the log. When a user account is deleted, their existing comments retain the author name.

Add labels in the task detail sidebar. Enter a new label name and choose a color, or reuse an existing name. Names are normalized for case, Unicode and repeated whitespace. Labels with the same normalized name share their color within a catalog. Team boards and ordinary backlog tasks use the team catalog. Every restricted board has its own catalog. Administrator-only tasks have a separate catalog. Transfers and visibility changes reuse matching labels in the destination catalog or copy the name and color. Suggestions and the task list filter include only labels attached to tasks visible to the current user. Removing a label from a task leaves its other assignments intact. The last removal cleans up the unused label.

## Archive

Use **Archive task** in a task's action menu. Archived tasks are read-only and remain accessible by direct link or under **Tasks → Archive**. They retain their board, member permissions, comments, labels and history. Their rank is null so they no longer occupy a position on the active board.

Restore appends the card to its original column, using the current workflow stage. If the board was deleted, restore keeps the task unplaced and preserves its last status and visibility. A column with archived tasks must be emptied before individual deletion. Delete moves a card to Trash. Global administrators can purge it there, including its comments, attachments, label links and event history. Restoring a trashed card checks current permissions and capacity.
