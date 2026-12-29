# Components

Each module owns the UI for its workflow under `src/features/<module>/components`. Shared controls live under `src/components/ui` and use Base UI and Tailwind. The theme toggle is shared across features.

Board components manage columns, board dialogs and the drag surface. Task components render cards, task lists, editors and the history dialog. Auth and user components handle sign-in, profile and administration. Client components consume typed public data. Prisma and the authentication service run on the server.

Workflow stage is independent of the column name. A task on a board takes its status from its stage. The task list derives the Planned badge for open tasks assigned to a board.
