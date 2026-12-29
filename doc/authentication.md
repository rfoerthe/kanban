# Authentication and authorization

Server actions validate inputs with strict Zod schemas and check the authenticated user before accessing application data. The browser only receives the public user fields. The stored role is read on each session lookup.

## Sessions

The HTTP-only, same-site Lax cookie holds a random 256-bit opaque token. Production sets Secure. A server-side Session row stores the SHA-256 token digest, the user ID, a seven-day expiry and an optional revocation timestamp. Legacy JSON cookies are rejected. Logout revokes the matching session. A password reset revokes every session for that account. A self-service password change also starts a fresh session for the current browser.

## Passwords

New passwords must contain 15–256 characters. Passwords are stored with random per-user salts and PBKDF2-HMAC-SHA512 (220,000 iterations). The old format is accepted for existing accounts and upgraded on successful authentication. Matching uses a constant-time comparison. Five unsuccessful attempts within a 15-minute window limit further sign-ins for the normalized username. Successful login clears the counter. Each application instance shares the same database-backed counters.

## Permissions

Administrators manage boards, columns and users. Users can edit tasks within their [board permissions](collaboration.md). Viewers can read visible tasks and change their own password. Deleting your own account and demoting the last administrator are blocked. Credential changes and session revocation are transactional.

See [setup](setup.md) for first-time provisioning. Passwords, session tokens and environment files must stay out of version control.
