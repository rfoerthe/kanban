<p align="center">
  <img src="doc/assets/logo.svg" width="112" alt="Kanban logo">
</p>

<h1 align="center">Kanban</h1>

<p align="center">
  Team boards that enforce their own rules, with planning and flow metrics built in.<br>
  One app and one SQLite database, on your own server.
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#everything-it-does">Features</a> ·
  <a href="#who-can-do-what">Roles</a> ·
  <a href="#private-by-default">Privacy</a> ·
  <a href="doc/kanban.md">User guide (German)</a> ·
  <a href="doc/index.md">Documentation</a> ·
  <a href="https://github.com/rfoerthe/kanban/issues">Issues</a>
</p>

<p align="center">
  <a href="#what-you-need"><img src="https://img.shields.io/badge/Node.js-24%2B-5fa04e?logo=nodedotjs&logoColor=white" alt="Node.js 24 and newer"></a>
  <a href="doc/architecture.md"><img src="https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs" alt="Built with Next.js 16"></a>
  <a href="#what-you-need"><img src="https://img.shields.io/badge/database-SQLite%20or%20Turso-005d59" alt="Database SQLite or Turso"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue" alt="License Apache 2.0"></a>
</p>

> **The screenshots show the English interface with the [bundled demo data](#with-demo-data).** The demo describes a German CRM project, so the texts on the cards are German. The interface itself switches between English and German.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="doc/assets/board-dark.png">
    <img src="doc/assets/board.png" width="1000" alt="A board with seven columns, a WIP limit that has been reached, a blocked card and the age of each card in progress">
  </picture>
</p>

WIP limits and transition rules, blockers with a reason, checklists and dependencies, a calendar and a timeline, cumulative flow and cycle times, automation and a REST API. All of it runs in one app that you host yourself, in English and German.

## A board that keeps its rules

Set a limit for all work in progress, for a single column or for a group of columns. Reaching it shows a warning. Turn on **Enforce limit** and the next card stays out. A column can also accept cards only from certain other columns, or only once blockers, checklists, subtasks and dependencies are settled.

<p align="center">
  <img src="doc/assets/workflow.png" width="340" alt="Workflow settings with the board limit, a capacity group for two columns, the definition of done and the expected cycle time">
  <img src="doc/assets/column.png" width="340" alt="Column settings with stage, WIP limit, waiting time, readiness check, entry and exit criteria and allowed source columns">
</p>

The server checks the limits however a card arrives: dragged, moved from its menu, created, restored, repeated on schedule or sent through the REST API.

## Everything it does

### Boards

- **Stages.** Every column counts as to do, in progress or done. Rename columns freely, because status, limits and metrics follow the stage.
- **Filters and saved views.** Narrow a board by assignee, priority, label, due date or blocked work, switch to compact cards, and save the combination for yourself or for everyone on the board.
- **Swimlanes.** Group cards by assignee, priority, label or project.
- **Card age.** Cards in progress show how long they have been worked on. The number turns amber at 80 percent of the cycle time your team expects and red once that time is used up.
- **Live updates.** Changes by other people appear within a few seconds, without a reload.
- **Templates and transfer.** Save columns and rules as a template. Export a whole board with archive, attachments and history as JSON and import it as a new restricted board.
- **Keyboard.** <kbd>Ctrl</kbd>+<kbd>K</kbd> or <kbd>⌘</kbd>+<kbd>K</kbd> opens the search, <kbd>/</kbd> filters the board and <kbd>N</kbd> adds a card. Cards and columns move by mouse, touch or keyboard.

### Tasks

- **Details.** Markdown description, priority, due date, planned start, estimate, labels, several assignees, a project and your own fields.
- **Blockers.** Blocking a card asks for the reason. The card stays in its column, still counts towards the limit and records how long it was stuck.
- **Checklists, subtasks and dependencies.** Link tasks on the same board. Circular links are refused.
- **Comments and mentions.** Write Markdown, notify people with `@name`, or watch a task without being assigned to it.
- **Attachments and time.** Files of up to 2 MiB are stored in the database. Log minutes by hand; the time in each stage is measured for you.
- **Copies and recurring work.** Duplicate a task with its checklist, keep templates for work that repeats, or let a task come back every few days.
- **History, archive and trash.** The history shows who changed what and when. Archived and deleted tasks can be restored. Only an administrator removes them for good.

<p align="center">
  <img src="doc/assets/task.png" width="720" alt="A blocked task with its reason, checklist, dependencies, labels and assignees">
</p>

### Your day

- **Dashboard.** Your open, due, overdue and blocked tasks. Each number opens the matching list.
- **Inbox.** Assignments, changes, mentions and reminders before and after a due date.
- **Task list.** Tasks from all boards with filters and sorting. Select several to assign, prioritize or archive them together.
- **Backlog.** Ideas without a board, in the order you set.
- **Search.** Finds boards, tasks, comments and labels.

<p align="center">
  <img src="doc/assets/dashboard.png" width="720" alt="The dashboard with four counters, the next tasks by due date and recent activity">
</p>

### Planning and flow metrics

- **Calendar and timeline.** Planned starts, due dates and recurring tasks for each month. Bars in the timeline turn amber while a dependency is open.
- **Calendar feed.** Download an iCal file or subscribe to your own tasks with a private link that is valid for 90 days.
- **Flow metrics.** Work in progress, throughput, age and cycle time over 7 to 180 days, for one board or all of them.
- **Cumulative flow and cycle times.** See where work piles up and within how many days 50, 85 and 95 percent of the completed tasks were finished.
- **Lost time.** Time in each stage, waiting time and the most frequent blockers.
- **Export.** CSV and Excel files with daily values and single measurements.

<p align="center">
  <img src="doc/assets/planning.png" width="720" alt="The timeline for one month with bars from planned start to due date, amber where dependencies are open">
</p>

<p align="center">
  <img src="doc/assets/analytics.png" width="720" alt="Flow analytics in the dark theme with key figures, a cumulative flow diagram, a cycle time scatter plot and the time by stage">
</p>

### Automation and connections

- **Rules.** When a card is created, moved, completed or blocked, set its priority, add a label, assign someone or set a due date.
- **Daily maintenance.** Creates recurring tasks, sends reminders to the inbox and archives completed cards after the number of days you choose.
- **REST API.** Personal tokens with an expiry date, read-only or with write access, never with more rights than their owner.
- **Outbound events.** A signed webhook, Slack or Microsoft Teams for task events. GitHub and GitLab get an issue for each new card.
- **Single sign-on.** People connect Google or Microsoft Entra ID to their existing account.

### On your phone

There is no separate app to install. In a phone browser boards scroll sideways, the calendar lists the chosen day and the navigation moves into a menu.

<p align="center">
  <img src="doc/assets/phone-board.png" width="196" alt="A board on a phone with one column in view">
  <img src="doc/assets/phone-task.png" width="196" alt="A task on a phone with its checklist">
  <img src="doc/assets/phone-dashboard.png" width="196" alt="The dashboard on a phone">
  <img src="doc/assets/phone-planning.png" width="196" alt="The calendar on a phone with the tasks of the chosen day">
</p>

## Who can do what

| | Viewer | Editor | Board manager | Administrator |
| --- | :---: | :---: | :---: | :---: |
| Read and search boards and tasks, export reports and calendars | ✓ | ✓ | ✓ | ✓ |
| Watch tasks, mark favorites, save private views | ✓ | ✓ | ✓ | ✓ |
| Create, edit, move, archive and comment on tasks | — | ✓ | ✓ | ✓ |
| Share saved views with the board | — | ✓ | ✓ | ✓ |
| Change columns, limits, transition rules and automation | — | — | ✓ | ✓ |
| Give people access to the board | — | — | ✓ | ✓ |
| Change the visibility of a board, appoint board managers | — | — | — | ✓ |
| Create, delete, import and export boards, manage templates | — | — | — | ✓ |
| Move tasks out of a restricted board, empty the trash | — | — | — | ✓ |
| Manage accounts, teams, invitations and outbound connections, read the audit log | — | — | — | ✓ |

A team board is visible to every account, and everyone with the role User can edit it unless they are set to Viewer on that board. On a restricted board only administrators, members and teams with a grant see anything at all. A role given directly to a person takes precedence over the team. The details are in [board access](doc/collaboration.md#board-access).

## Install

You need Node.js 24 or newer.

### On your computer

```sh
git clone https://github.com/rfoerthe/kanban.git
cd kanban
npm ci
cp .env.example .env
```

Open `.env`, remove the `#` in front of `SEED_ADMIN_PASSWORD` and enter a password of 15 to 256 characters. Then create the database and start the app:

```sh
npx prisma generate
npm run db:migrate
npm run db:seed
npm run dev
```

Open http://localhost:3000, sign in as `admin` and delete the password from `.env`. The seed adds one sample board and runs only on an empty local database.

### With demo data

```sh
npm run db:demo
```

This adds the fictional CRM project from the screenshots with 24 people, 5 teams, 7 boards and 312 tasks. Their sign-ins are saved in `.env.dev`. `npm run db:demo -- --remove` deletes everything again. The [demo guide](prisma/demo/README.md) (German) lists the teams and all options.

### On Vercel

1. Create a [Turso](https://turso.tech) database. Add `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` to the Production environment of the Vercel project.
2. Add a long random `CRON_SECRET`. The daily maintenance job needs it.
3. Deploy to production. The build applies pending database migrations once it has succeeded.
4. Create the first administrator with `npm run db:bootstrap`.

The [setup guide](doc/setup.md#vercel-production) explains each step and what happens when a migration fails.

### On your own server

```sh
npm ci
npm run build
npm run db:migrate
npm run db:bootstrap   # only for a new installation, reads ADMIN_PASSWORD
npm start
```

Run it behind a reverse proxy with HTTPS and call the maintenance route once a day. The [setup guide](doc/setup.md#your-own-server) has the settings.

### Update

Back up the database first. Then get the new version, run `npm ci`, `npm run build` and `npm run db:migrate`, and restart the app. On Vercel a production deployment runs the migrations for you.

## Private by default

Tasks, comments, attachments, sessions and history are stored in the database you choose. The server contacts another service only after you set it up: Resend for invitation emails, Google or Microsoft for sign-in, and outbound events, which you also have to enable for each board. Fonts and scripts come from the app itself, and images linked in Markdown appear as text.

A restricted board stays hidden from everyone without access, including in search, notifications, exports and the API. People who lose access are also removed from its tasks. Passwords are stored as salted hashes, and session, API and invitation tokens only as digests.

<p align="center">
  <img src="doc/assets/access.png" width="720" alt="The administration page with a team, its members and board grants, and the invitations to a board">
</p>

The Next.js command line reports [anonymous usage data](https://nextjs.org/telemetry) when you develop or build. `npx next telemetry disable` turns that off. The guides to [authentication](doc/authentication.md) and [board access](doc/collaboration.md) describe the rest.

## What you need

- Node.js 24 or newer
- A SQLite file or a [Turso](https://turso.tech) database
- HTTPS, except on your own computer
- A daily call to the maintenance route for recurring tasks, reminders and automatic archiving. On Vercel the schedule is included and only needs a `CRON_SECRET`.

### Work on the code

```sh
npx playwright install chromium   # once, for the browser tests
npm run check                     # types, lint, tests, build and browser tests
```

The tests create their own temporary databases and never use the one in your `.env`. The [architecture guide](doc/architecture.md) shows how the code is organized.

## When something misbehaves

See [troubleshooting](doc/troubleshooting.md) for problems with migrations, sign-in, live updates, scheduled work and outbound events, or open an [issue](https://github.com/rfoerthe/kanban/issues).

## Documentation

- [User guide](doc/kanban.md) (German), from the first board to the metrics
- [Operations and API](doc/integrations.md) (German), scheduled work, sign-in providers, REST API and outbound events
- [Setup](doc/setup.md), installation, environment variables, updates and checks
- [Troubleshooting](doc/troubleshooting.md), error messages and what to do about them
- [Demo data](prisma/demo/README.md) (German), the CRM project and its file format
- [Documentation index](doc/index.md), with the developer guides to architecture, database and interface

## License

[Apache License 2.0](LICENSE)

<p align="center">
  <sub>Maintained by <a href="https://github.com/rfoerthe">@rfoerthe</a></sub>
</p>
