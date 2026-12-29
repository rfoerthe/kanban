# Drag and drop

The board uses dnd-kit with pointer and keyboard sensors. Column drags target other columns. Task drags target individual cards or column interiors. Hovering over a different column builds an immutable local preview. Escape and a drop outside the board discard that preview.

The final drop sends a zero-based list index and, for cards, the version captured at drag start. The server verifies the role, current version, source board and target bounds before moving an item. Board transfers are explicit assignments from Tasks. See [ordering and concurrency](database.md#ordering-and-concurrency) for the persisted ordering rules.

The ordering, stale-write recovery and preview isolation tests are in [integrity.test.ts](../tests/integrity.test.ts).
