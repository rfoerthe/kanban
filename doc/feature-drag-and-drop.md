# Drag and drop

The board uses [dnd-kit](https://dndkit.com). A drag changes only a local preview. The database is written once, when the card or column is dropped.

## What can be moved

| Item | Who | Targets |
|---|---|---|
| Card | Everyone who may edit the board | A position in any column of the same board |
| Column | Everyone who may manage the board | A position among the columns |

Both have a handle with six dots. It works with a mouse, on a touch screen and with the keyboard: press <kbd>Space</kbd> or <kbd>Enter</kbd> to pick up, use the arrow keys to move, press <kbd>Space</kbd> or <kbd>Enter</kbd> again to drop. <kbd>Esc</kbd> cancels. A mouse drag starts after five pixels, so a click on the handle does nothing.

Dragging is switched off in swimlanes and while a move is being saved. In swimlanes, and for a move to another board, use **Move to column** in the menu of the card.

## From the pointer to the database

1. **Pick up.** The board remembers the card with its current version.
2. **Hover.** Over another column, `previewTaskMove()` calculates a copy of the board with the card in its new place. The original data stays untouched, so cancelling needs no repair. Columns react only to other columns as targets.
3. **Drop.** The board checks what it already knows: limits that are enforced, allowed source columns, blocks and open checklist items. If one of them prevents the move, a message appears and nothing is sent.
4. **Save.** The card stays in its new place while `tryMove()` sends its ID, its version, the target column and the position, counted from zero. For columns this is `reorderColumns()`.
5. **Answer.** The server checks everything again, including subtasks and dependencies. If it refuses, the card returns and the reason appears.

The checks in the browser only save a round trip. The server decides, because another person may have changed the board in the meantime. How it stores positions is described under [ordering and concurrency](database.md#ordering-and-concurrency).

## Files

| File | Content |
|---|---|
| [kanban-board.tsx](../src/features/boards/components/kanban-board.tsx) | Sensors, targets, preview and checks before sending |
| [kanban-column.tsx](../src/features/boards/components/kanban-column.tsx), [task-card.tsx](../src/features/tasks/components/task-card.tsx) | Movable column and card with their handles |
| [preview.ts](../src/features/boards/preview.ts) | Calculates the preview, without React |
| [order.ts](../src/lib/db/order.ts) | Changes positions in the database |

The rules are tested in [integrity.test.ts](../tests/integrity.test.ts), dragging in a browser in [workspace.spec.ts](../tests/e2e/workspace.spec.ts).
