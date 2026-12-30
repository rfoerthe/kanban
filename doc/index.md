# Kanban documentation

The [README](../README.md) shows what Kanban does and how to install it. These guides go into detail. The guides for daily use and operation are in German, the ones about setup and code in English.

## Use Kanban

| Guide | Language | Content |
|---|---|---|
| [Kanban im Team einsetzen](kanban.md) | German | Set up a board, work with tasks, plan, automate and read the metrics |
| [Board access, discussions and archive](collaboration.md) | English | Who sees and changes what, comments, labels, notifications, archive and trash |

## Run Kanban

| Guide | Language | Content |
|---|---|---|
| [Setup](setup.md) | English | Local installation, environment variables, Vercel, your own server, updates and checks |
| [Betrieb, Anmeldung und Schnittstellen](integrations.md) | German | Scheduled work, invitations, single sign-on, REST API, outbound events and exports |
| [Troubleshooting](troubleshooting.md) | English | Messages and symptoms and what to do about them |
| [Beispieldaten: Entwicklung eines CRM-Systems](../prisma/demo/README.md) | German | The demo workspace, its sign-ins and its file format |

## Work on the code

Start with the architecture. The other guides can be read in any order.

| Guide | Content |
|---|---|
| [Architecture](architecture.md) | Modules, the path of a request and all routes |
| [Database](database.md) | Tables, task lifecycle, ordering, versions and history |
| [Server actions](server-actions.md) | Every write operation, the role it needs and the rules for new ones |
| [State and routing](state-management.md) | URL parameters, live updates and changes that show before they are saved |
| [Components](components.md) | Shared controls, forms, translations and themes |
| [Drag and drop](feature-drag-and-drop.md) | Moving cards and columns, from the pointer to the database |
| [Users](feature-user-management.md) | Accounts, roles and the side effects of changing them |
| [Authentication](authentication.md) | Sessions, passwords, single sign-on, tokens and invitations |
