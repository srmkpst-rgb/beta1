# Sovereign • implementation report

## Delivery

The repository implements one persistent multiplayer Meridian world. The standard archive contains editable source, lockfile, Prisma schema and SQL, Render Blueprint, world geometry, tests, QA scripts, documentation and sample screenshots. The five-file iPad upload archive is an alternative transport for Safari users. Its Blueprint unpacks the same application before building. Neither kit contains a live database, sample credentials, installed packages, build caches or local secrets.

## Implemented systems

| Area | Delivered behavior |
|---|---|
| Architecture | React and TypeScript on Vite. Express and Socket.IO share a Node listener. The bundled server serves assets and SPA routes. Zod-validated actions enter an authoritative event timeline. |
| Database | PostgreSQL and Prisma, 17 relational models, enums, indexed keys, one-to-one balances, JSON value objects and checked-in migration. Row locking, country versions and command receipts protect writes. |
| Map | Deterministic original coastline, 144 selectable polygons, reciprocal adjacency, 24 connected triples, 72 initial neutral provinces and six terrain types. Canvas terrain cache, political overlay, city models, routes, army and battle markers, occupation stripes and front lines. |
| Countries | One per account, normalized unique names and tags, preset colors and flags, one capital and 12 hours of protection. Server-side allocation occurs inside the command transaction. |
| Economy | Six integer reserves, carried fractions, capacity-based power, population taxes and recruitment, production breakdown, administration pressure and increasing claim prices. Passive income caps at 24 hours per absence. |
| Construction and cities | Timed expansion and founding, five-level development, 15 building types, city construction and separate training lanes, start-time payments, blocked heads, cancellation, ordering, reversible specialization and population from infrastructure. |
| Research | 28 technologies in seven four-tier branches, prerequisites, fixed start-time duration, unit unlocks and a second slot from level-four research facilities. |
| Military and logistics | Five counter types, training, named guards, split and merge, adjacent marches, supply paths, terrain, infrastructure, technology, organization, recovery and reinforcements. |
| Trade and diplomacy | Bilateral exchanges, pacts, defensive calls, full alliances, join or decline, direct leader calls only, truce cooldowns and private offers. |
| War | Costed goals, leader roles and mandatory 60-minute mobilization. At declaration plus 3,600,000 ms, active-war orders become legal. The server rejects orders one millisecond earlier. |
| Combat and peace | Persisted multi-minute battles, casualties, defenses, control separate from title, capital penalties, counterattacks, score, validated transfers, reparations and status quo. Settlement clears conflict state and repositions affected armies. |
| Realtime | Authenticated snapshots, field-level changes, private per-account economy and jobs, reconnect refresh, notifications and chronological dispatches. |
| Mobile | Touch pan, pinch, tap and zoom controls. Responsive sidebar on larger screens, bottom navigation and scrollable sheets on phones, dynamic height and safe area handling. |
| Security | Salted scrypt, hashed server sessions, secure host-only production cookies, Origin and header checks, rate limits, owner checks, strict inputs and restricted projections. |
| Admin | Account and country inspection, suspend/restore, city and country naming, registration switch, audit and event views, real-time reconciliation and development-only confirmed reset. |
| Balance | Shared tuning lives in shared/config.ts. See BALANCE.md for the index and GAME_DESIGN.md for the rules. |

## Validation

**94 passing Vitest tests** across three files. The tests include 49 world and development cases, 24 conflict cases and 21 account, database and end-to-end cases. Browser and production checks below are separate from the count.

- **Three-player HTTP and Socket.IO simulation passed.** Three independent starts, separate economies and queues, research, recruitment, movement, claim, second city, exchange, alliance, declaration payment, immediate and 59-minute rejection, exact 60-minute activation, capital capture, counterattack, score, invalid demands, legal settlement, reconstructed server and restored clients. The test clock advances without waiting real hours.
- **Full-world campaign passed.** Created 24 accounts and countries in a disposable PostgreSQL schema. Two live Chromium sessions used visible controls to train, research, trade, mobilize, invade, occupy and accept peace. This is functional coverage, not a 24-simultaneous-browser load benchmark.
- **Device checks passed.** Chromium and WebKit inspected 1920×1080, 1366×768, 1180×820, 820×1180, 390×844, 320×568 and 844×390. Tested login form reachability with a reduced keyboard-height viewport, country setup, navigation, sheets, city tabs, technology display, scrolling and session refresh. Chromium additionally verified a two-pointer pinch and drag do not accidentally select land. Screenshots were reviewed and the small-screen capital action and map positioning were adjusted.
- **Persistence checks passed.** Two independently cached stores serialized database updates. Tests cover a duplicate key, competing country versions, rejected second trade acceptance and unauthorized commands. A separate HTTPS check stopped the production process, replayed migration and seed, then restored the same session, ownership and exact queued completion instant.
- **Build and deployment checks passed.** Dependency installation, Prisma format, validation, generation, migration and repeatable seed, lint, typecheck, Vitest, frontend and server build, and npm start. The production check requested /, /login, /game, repeated /game and /game/cities, fetched linked assets, authenticated through a local TLS proxy, connected a WebSocket, checked cookie flags, verified JSON API errors and confirmed production reset denial. Both Blueprints were checked against Render's published JSON schema.

## iPad deployment

1. Download and extract sovereign-complete.zip in Files. Open the inner sovereign folder.
2. Create an empty private GitHub repository in Safari. Upload the inner contents with subfolders intact. Confirm render.yaml and package.json are at the root. If folder uploads fail, extract sovereign-ipad-upload.zip and upload its five files to an empty repository, keeping source.tar.gz compressed.
3. In Render, select New → Blueprint, connect GitHub and select that repository. Leave Root Directory blank. Check charges for the Starter web service and Basic 256 MB PostgreSQL plan before applying.
4. Apply Blueprint. Verify sovereign-world, the DATABASE_URL link, build, migration, 144-province seed and health check. Set REGISTRATION_INVITE_CODE privately if needed.
5. Open the generated HTTPS address. For administrator enrollment use the generated ADMIN_SETUP_CODE during registration. Create the first country. Keep the admin code private. Share only the game address and the separate invitation code with friends.

See [the complete guide](../README.md#deploy-from-ipad) and [deployment recovery](DEPLOYMENT.md).

## Limits of verification and design

No external GitHub repository or live Render deployment was created. Hosting permissions, pricing, cloud availability and billing remain account-specific. Device testing used browser engines and emulated viewports, without physical iOS hardware. The project supports one service instance and one fixed world per schema. Administrative recovery requires access to the service and database. There is no email recovery. Balance values are starting values for group play and have not been observed through a real multi-week campaign. Public map updates show battle sites and ownership. Enemy formation details remain private.
