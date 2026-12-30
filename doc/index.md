# Kanban project documentation

The application combines Kanban boards and a searchable task list in one Next.js App Router project. A task may exist outside a board. Columns define workflow stages. The task history records changes across both views.

| Guide | Purpose |
|---|---|
| [Kanban im Team einsetzen](kanban.md) | German user guide for boards, tasks, planning and analytics |
| [Betrieb, Anmeldung und Schnittstellen](integrations.md) | German operations guide, API, scheduled work, SSO and outbound integrations |
| [Setup and upgrades](setup.md) | Node.js, database, migrations, releases and bootstrap |
| [Beispieldaten: Entwicklung eines CRM-Systems](../prisma/demo/README.md) | German guide to the CRM demo data, its sign-ins and file format |
| [Architecture](architecture.md) | Feature boundaries, services and queries |
| [Database](database.md) | Task lifecycle, ordering, concurrency and events |
| [Authentication](authentication.md) | Server sessions, password handling and global roles |
| [Server actions](server-actions.md) | Write operations and validation |
| [State management](state-management.md) | Data loading and optimistic UI |
| [Components](components.md) | UI structure |
| [Drag and drop](feature-drag-and-drop.md) | Local drafts and persisted ordering |
| [Collaboration](collaboration.md) | Board access, comments, labels and archives |
| [Users](feature-user-management.md) | Administration and self-service |

Run `npm test` to exercise the server workflows and migrations against isolated databases. See [package.json](../package.json) for exact dependency versions and scripts.
