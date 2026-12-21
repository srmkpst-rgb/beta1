# Architecture

## Runtime

One Node.js process serves Express 5, static Vite assets and Socket.IO on the same port. The React client owns navigation, forms, touch gestures, time interpolation and the Canvas atlas. It cannot advance world time. Shared TypeScript defines the command protocol, configuration, read models, terrain, prices and duration previews. The server computes every result again.

- `server/http.ts` handles sessions, commands, role checks, rate limits, socket authorization, presence and response projection.
- `server/store.ts` serializes transactions in one process. Inside a Prisma interactive transaction, PostgreSQL locks the singleton World row. A revision mismatch invalidates the local cache. The store loads bounded domain rows, clones state, reconciles, applies the command and persists differences. The cache is published only after commit. Exceptions discard the clone and roll back the database transaction.
- `server/engine.ts` schedules the next event and builds authorized client views. `base.ts`, `jobs.ts`, `combat.ts` and `diplomacy.ts` implement domain rules.
- `shared/model.ts` distinguishes public nations from full countries. `shared/validation.ts` defines strict Zod unions. `shared/rules.ts` contains calculations reused by the UI.
- `client/Map.tsx` and `client/art.ts` draw the world. Other client files group related screens. The mobile layout uses a bottom navigation bar, a resizable sheet, safe areas and scrollable interiors.

## Command flow

Each HTTP command includes an action, the player's last observed country version and a UUID. The server checks authentication again inside the locked transaction. A receipt from the same account makes a retry a read of current state. A reused key from another account fails. Distinct requests with the same country version cannot both spend. Counterparty actions also revalidate live ownership, offer existence, stock and conflict eligibility under the lock.

## Event order

1. Choose the earliest job finish, affordable blocked head, war activation, movement arrival, battle end, offer expiry or truce expiry.
2. Accrue up to the earlier of the event and request time at the previous rates. The passive-income cap applies individually.
3. Finish jobs in ID order, activate wars, resolve arrivals then battles in ID order, expire offers and truces, then launch eligible queue heads.
4. Repeat until caught up. Execute the incoming command and consider any newly affordable work.

A one-second wake-up checks for due events. It does not increment balances per second. Presence checkpoints happen roughly once a minute and on connections, commands, state reads and disconnects. Missing a wake-up is harmless because the authoritative times are persisted. A test application may receive a clock function. The production entry point uses the system clock. No browser clock override exists.

## Scope

This design targets a single friends' world and a single web instance. The database lock protects concurrent writers during restarts. Live fanout uses process-local Socket.IO sockets, so horizontal scaling needs a shared adapter and cross-process invalidation. Global serialization suits the 24-country limit. Monitor transaction latency and history growth before increasing it.
