# Authentication

Kanban has its own accounts with a username and a password. Google and Microsoft Entra ID can be connected as a second way to sign in. The REST API and calendar subscriptions use separate tokens. What a signed-in person may see and change is described under [board access](collaboration.md#board-access).

## Secrets

| Secret | Where it comes from | Stored as | Valid for |
|---|---|---|---|
| Password | Chosen by the person or an administrator | Salted hash | Until it is changed |
| Session | Cookie after sign-in | SHA-256 digest | 7 days |
| API token `kan_…` | **Integrations**, shown once | SHA-256 digest | 1 to 365 days |
| Calendar address `cal_….ics` | **Integrations**, shown once | SHA-256 digest | 90 days |
| Invitation link | **Administration**, shown once or sent by email | SHA-256 digest | 7 days, one use |

## Sessions

- After sign-in the browser receives a random token of 256 bits in the cookie `kanban_session`. The cookie is HTTP-only and SameSite Lax. In production it is sent only over HTTPS.
- Every request looks up the session and the account in the database. A changed role, an ended session or a deleted account therefore takes effect at once.
- A session ends seven days after sign-in. Signing out ends it immediately, and so does a new sign-in in the same browser.
- Changing the password ends all other sessions, all API tokens and all calendar subscriptions of the account. When an administrator resets a password, the current session of that person ends as well.

## Passwords

New passwords have 15 to 256 characters. They are stored as PBKDF2-HMAC-SHA512 hashes with 220,000 iterations and a random salt for each account. Hashes from the first version still work and are replaced at the next sign-in. For an unknown username the server runs the same calculation before it refuses.

Five attempts are allowed for each username, in upper or lower case. The count starts again 15 minutes after the first attempt or after a successful sign-in. A new password does not reset it. The counters are in the database, so they apply to all running instances of the app.

## Single sign-on

A provider appears as soon as its [variables](setup.md#environment-variables) are complete. The [operations guide](integrations.md#einladungen-und-anmeldung) (German) explains how to register the app there.

1. A person signs in with the password and connects the provider under **Settings**.
2. Kanban stores the issuer and the subject ID of the provider account. It neither compares email addresses nor creates accounts.
3. From then on the button on the sign-in page leads to this account. The password keeps working.

The sign-in uses the authorization code flow with PKCE and checks the state, the nonce and the signature of the ID token. In the meantime a signed cookie called `kanban_oidc` holds the data of the attempt for ten minutes. A provider can be connected only from the session that started it.

## API tokens and calendar subscriptions

Everyone creates and revokes their own under **Integrations**.

- An API token has the current rights of its owner. Without **Allow task changes** it can only read. Accounts with the role Viewer can create only such tokens.
- A calendar address contains the titles and due dates of the owner's open tasks. Anyone who knows it can read them. It gives no access to the API.

## Invitations

An administrator invites people to one board, with the role Viewer or Editor.

- The link works once and for seven days. The token is behind the `#` of the address, so browsers do not send it when they open the page, and it stays out of access logs.
- The link is not tied to the email address. Anyone who has it can use it, so give it only to the intended person.
- People who are signed in receive the role on the board. A higher role that they already have stays.
- People without an account choose a username and a password. The new account gets the role Viewer or User and can also see all team boards.
- To send the link by email, `KANBAN_ORIGIN`, `RESEND_API_KEY` and `KANBAN_MAIL_FROM` have to be set. Otherwise it is shown for copying.

## Cookies

| Cookie | Content | Lifetime |
|---|---|---|
| `kanban_session` | Random session token | 7 days |
| `kanban_language` | `de` or `en` | 365 days |
| `kanban_oidc` | Signed data of a running single sign-on | 10 minutes |

## In the code

| Function | Use |
|---|---|
| `pageUser(path)` | Pages. Returns the user or redirects to the sign-in page |
| `getSession()` | Returns the user or `null`. The database is asked once per request |
| `requireAuth()` | Actions and queries. Throws without a session |
| `requireRole(roles)` | Actions. Throws unless the account has one of the roles |
| `manager(boardId)` | Actions for board settings. Throws unless the user may manage the board |
| `assertManagement(tx, …)` | The same check inside a transaction |

`visibleBoards()`, `editableBoards()`, `visibleTasks()` and `editableTasks()` in [access.ts](../src/features/boards/access.ts) return conditions for database queries. Use them in every query for boards or tasks. Do not load the records first and filter them afterwards.
