# Security and moderation

## Trust boundaries

- Use a single HTTPS origin. Production issues a random 256-bit token as a Secure, HttpOnly, SameSite=Strict, host-only cookie at /. The database stores its SHA-256 digest and a 14-day expiration. Sessions are revoked on logout and suspension. No token is written to browser storage.
- Passwords use Node scrypt with a fresh 16-byte salt, N=32768, r=8, p=3 and 64 derived bytes. Login uses a timing-safe comparison. Passwords and setup codes stay out of public views and admin audit messages.
- JSON writes require the X-Sovereign header, JSON content type and a matching Origin when supplied. The server grants no cross-origin API access. Socket origins are checked. Helmet sets response protections. React renders user strings as text. Canvas labels never become HTML.
- Strict Zod schemas constrain IDs, enums, names, quantities and action shapes. The server checks the authenticated owner, permissions, current state and legal target. Receipts and optimistic actor versions complement the database world lock. No client can submit a timer, combat strength, balance or ownership for adoption.
- Per-IP in-memory limits cover login, registration, general API activity and commands. A whole class behind one network may hit a shared limit. Wait for the displayed retry period before retrying. Render acts as the trusted proxy hop.
- Keep registration private for a friends' game. Configure REGISTRATION_INVITE_CODE on Render. Do not put it in the repository or client environment. Use distinct strong passwords and avoid real student names. This edition has no email recovery. Protect the administrator credentials and use a password manager.

## Administrator

The Blueprint generates ADMIN_SETUP_CODE. Copy it privately from the service Environment page. Enter it under **World administrator setup** only when registering the initial administrator account. Ordinary registrations never acquire admin rights automatically. The database lock permits only one initial admin. Remove the setup variable after use if desired. Changing it does not grant access to an existing account.

Open Country → Administration after founding your country. Inspect accounts, countries, recent game activity and audit history. Disable or reopen registration, suspend or restore accounts, moderate city and country names, or request immediate reconciliation at real server time. Suspension ends sessions. It does not delete a country. The administrative role is checked on the server. The development reset requires the literal development environment and an exact confirmation. It clears game state but retains users and admin audit records. The production check exercises rejection even with the correct phrase.

## Operations

Use a private repository. Never upload .env, database dumps, local HTTPS keys or test reports with credentials. Keep one instance, restrict external database access, configure backups and keep dependencies current. Review accessibility and school privacy requirements before inviting students. Testing covers functional security behavior. It is not an independent penetration test.
