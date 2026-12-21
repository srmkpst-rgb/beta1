# PostgreSQL data model

Prisma schema and the checked-in SQL migration live in `prisma/`. Apply with `npx prisma migrate deploy`. The non-destructive seed inserts missing geometry, verifies province count and rejects a mismatching map fingerprint.

| Records | Invariants and purpose |
|---|---|
| User, Session | Unique normalized username, salted password hash, server role and suspension. A hashed bearer token indexes each expiring session. |
| World, Receipt | One revision, logical clock, serial allocator, signup switch and map fingerprint. Unique command key and user FK prevent replay. |
| Country, Balance | Unique user FK, tag, normalized name and capital. Profile JSON includes identity, protection, research levels, tutorial steps and last presence. Balance is one-to-one with integer stock, carry and last calculation time. |
| Province, City | Static geometry, nullable owner, occupier and war FKs. City ID is its province FK, enforcing one city per province. Building levels are a bounded JSON map. |
| Job | Enum-discriminated build, train, claim, found and research orders. Lane and finish indexes support queue inspection. Details contain order, cost, level, start and due time. |
| Army, Combat | Position and country FKs, unit stacks, recovery and optional movement details. Each battlefield has a unique province and references a war. |
| Relation, Offer | Canonically ordered unique pair per pact or truce. Typed offer details cover trade, pact, call and peace terms, with sender, recipient and expiry indexes. |
| War, Participant | Enum state, goal, leaders, battle points, mobilization deadline and settlement. Unique participant per war and country, with side and join reason. |
| Notification, AdminAuditLog | Chronological country feed with read state. Separate moderation history records actor and action. |

Bounded value objects such as a city's 15 level slots, army composition and technology tiers are embedded in their owning rows. Indexed routing fields mirror the transactional JSON records. Most entities use IDs from the locked world counter. Province and country IDs use deterministic geography. Time columns use epoch milliseconds in BIGINT, converted to safe integers at the engine boundary. Authentication dates use PostgreSQL timestamps.

## Maintenance

Retain regular PostgreSQL backups outside the web service filesystem. Before changing balance formats, geometry, or enum members, take a snapshot and test forward migrations on a restored copy. Preserve the World row, all ownership and all active job details together. Replaying seed is safe for matching geometry. Never remove the migration history to fix a deployment. Sessions are cleaned on credential exchange. The most recent 200 events per country are retained and the latest 100 shown. Closed wars, receipts and moderation audit records persist. Review their growth in long-lived deployments.
