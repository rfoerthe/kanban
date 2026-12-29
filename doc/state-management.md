# State and routing

The URL identifies the current view and item. Each authenticated page verifies its session on the server. Query functions also enforce access. React request memoization shares session and summary lookups within one render. No global user, task list or board cache is hydrated on the client.

The workspace layout supplies a safe user projection and board summaries through a read-only context. A summary contains only the navigation data and column count. The current board route fetches one board with ordered columns, cards and assignees. Links to other boards and tasks turn off speculative data prefetch. The client uses Zustand only for the sidebar preference. Editor drafts, errors and dialog state belong to their components.

The task list accepts search text, priority, status, board, assignee, label, archive view and page as URL parameters. The server validates the filters and reads the count and selected page of 20 tasks within one transaction. Ties are ordered by ID. The page number is clamped if deleting or filtering shrinks the list. Task history and comment text are loaded on the task detail page. Cards receive label projections and a comment count.

Server Actions invalidate the relevant routes after commit. React optimistic updates cover the final drop while the request is pending. Hover previews are independent local drafts. Errors discard the optimistic state and trigger a refresh. Forms keep the original version until closed to detect conflicting edits. Database errors reach an error boundary with a retry option instead of appearing as an empty workspace.
