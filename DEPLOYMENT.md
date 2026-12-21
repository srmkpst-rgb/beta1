# Deploy and operate Sovereign

[Follow the illustrated project README’s iPad steps](../README.md#deploy-from-ipad). The canonical repository has render.yaml, package.json, package-lock.json and client, server, shared and prisma directories at its root. A second compact upload kit is provided for mobile browsers that only accept files. It contains the same package manifests and a source.tar.gz archive. The compact Blueprint unpacks the archive during the build. Do not mix the kits.

## Render lifecycle

1. Render provisions **sovereign-world**, a private PostgreSQL database with external IP access disabled, and the **sovereign** Node web service. Confirm the prices shown for Basic 256 MB and Starter before applying.
2. The web service receives its internal DATABASE_URL from the Blueprint, a generated ADMIN_SETUP_CODE and production settings. Render supplies PORT. Both resources should be in the same region.
3. The build runs npm ci --include=dev and npm run build. Prisma generates a client for the build platform. Vite bundles the React UI. esbuild emits Node ESM entry points. The runtime uses installed production packages.
4. Before switching the service, npx prisma migrate deploy applies checked-in migrations and npm run seed:prod verifies or creates the world. Repeated deployment keeps existing land and countries. No destructive schema push is used.
5. npm start launches the production entry point. It reconciles the world before listening on all interfaces. GET /api/health checks the database. /, /login and /game serve the SPA. The /api and /socket.io namespaces remain separate.
6. Open the HTTPS address. Register the owner with the generated setup code. Use a separate invitation code for the group. Set it under Environment, save and let the service redeploy before inviting others.

## Acceptance checks on iPad

Register, create a country, open the capital and order a farm. Refresh /game. Verify the queue and balance survive. On another account confirm the new country appears in Diplomacy. The second player must not see the first player's reserves. Verify the connected indicator and that the bell opens Dispatches. A force close should preserve the world. Use Render Logs for startup errors and Events for failed builds.

## Recovery and updates

Keep the original database attached. A blank world often indicates a different connection URL or schema. Check the service environment without posting the URL publicly. Take database backups before changing migrations. Keep backups appropriate to the group's retention needs. If an update fails, redeploy a compatible previous build and inspect migration history. Do not delete the database or edit completed migrations to force success. If geometry changed unexpectedly, restore the original shared/world.json. A planned map replacement needs an explicit data migration or a new world.

Build artifacts live on the service filesystem. The database is the only authoritative persistent store. One instance is supported. Use Render's managed HTTPS address. Connections must preserve the public Host and allow Socket.IO upgrades.

## Maintainer validation

Use Node 24, the lockfile and a disposable local PostgreSQL database with permission to create schemas. The integration and campaign checks create unique schemas and remove them after execution. No live user data is needed. Production verification also requires OpenSSL and POSIX process groups, with ephemeral local ports available. The local temporary certificate is only for the check.

For browser tests, install Playwright's Chromium and WebKit browsers and their host libraries on the test machine, or provide CHROMIUM_PATH and WEBKIT_PATH. Chromium also detects /usr/bin/chromium. A running local non-production web service and a non-invite sample world are required for npm run qa and npm run qa:webkit. QA_URL defaults to http://127.0.0.1:3000 and refuses nonlocal hosts. These checks write screenshots under .qa. Browser setup is unnecessary on Render.

A local pass cannot confirm your GitHub permissions, Render billing status, account quotas, chosen domain, or physical mobile browser behavior. The packaged deployment uses standard Render build and migration commands and was verified locally.
