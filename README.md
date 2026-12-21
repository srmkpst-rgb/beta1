# SOVEREIGN

Govern one country on a shared continent that keeps moving while you are away. Build cities, unlock technology, organize armies, trade with friends and negotiate borders. Every declaration has a full hour of mobilization before combat can begin.

![A populated world with a selected capital](docs/images/capital.jpg)

One web address serves all players. Each account controls one nation. A new installation starts empty with 24 available starter zones and 144 provinces. The screenshots show a test campaign. No sample logins or countries ship in the database.

## DEPLOY FROM IPAD

You need a GitHub account and a Render account that can provision paid resources. The Blueprint requests **one Starter Node web service and one Basic 256 MB PostgreSQL database**. Check Render's displayed charges before applying. No computer, terminal, or local database is required.

1. Download **sovereign-complete.zip** to Files on your iPad.
2. Tap the ZIP in Files to extract it. Open the **sovereign** folder.
3. In Safari, open [GitHub](https://github.com/new). Create an empty private repository. Skip the initial README, license and gitignore.
4. Choose **uploading an existing file** or **Add file → Upload files**. From Files, upload the contents of the extracted folder, keeping its subfolders intact. Drag from Split View if supported. Commit the upload. At the top of the repo you must see **package.json**, **package-lock.json**, **render.yaml**, **client**, **server**, **shared** and **prisma**. Do not upload the outer folder or the original ZIP itself. If Safari cannot preserve folders, use the flat upload option below.
5. Open [Render Dashboard](https://dashboard.render.com/) in Safari.
6. Choose **New → Blueprint**.
7. Connect GitHub and grant Render access to this repository.
8. Select the repository and the branch containing the upload. Keep the root directory empty. The Blueprint path is **render.yaml**.
9. Review the service plans and select **Apply Blueprint**. Render may call this **Deploy Blueprint**.
10. Confirm that **sovereign-world** is created. Under the web service's Environment settings, DATABASE_URL should reference that database automatically. Keep the URL private.
11. Wait for dependency installation, frontend and server builds, migrations, seed verification and startup. Look for **Verified 144 provinces** and **Sovereign listening**. The health check should turn green.
12. Open the generated **HTTPS** address in Safari. For a private world, set REGISTRATION_INVITE_CODE in the web service environment and let it redeploy before sharing the address.
13. Register. To become the administrator, copy ADMIN_SETUP_CODE from the Render service environment and use **World administrator setup** during your first registration. Only the first account presenting the correct code receives that role. Keep it secret. Friends use the invitation code only if enabled.
14. Choose your country name, capital, uppercase tag, color and emblem. Tap **Create country**. Your three connected provinces, capital and 12-hour protection are assigned automatically.

### If Safari only uploads individual files

Use **sovereign-ipad-upload.zip** instead for step 1. Extract it and open **sovereign-ipad-upload**. Select all five visible files together in GitHub's file picker. Commit them at the root of an empty repository. Check for **render.yaml**, **package.json**, **package-lock.json**, **README.md** and **source.tar.gz**. Leave **source.tar.gz** compressed. The compact Blueprint extracts the complete source on Render before installation. Continue at step 5. Keep the full ZIP for editable source. Use one upload method per repository.

## First orders

- Open the capital. Build a Farm, queue a Power Plant, then open Defense and build Barracks. Tap Training after Barracks finish.
- Research runs separately. Choose an available first tier. The bell shows persistent dispatches.
- Tap a plus on neighboring neutral land to claim it. Reserved zones remain available for new players. The crosshair returns you to your capital.
- On phones use the bottom bar and the sheet's chevron. Drag to pan, pinch to zoom and tap to inspect. On desktop use a mouse wheel and the navigation rail.
- Use Country → Administration to manage registration, moderation and world activity. The production service has no world reset.

[Rules](docs/GAME_DESIGN.md) · [Atlas preview](docs/images/atlas.jpg) · [Phone preview](docs/images/mobile.jpg) · [Deployment details](docs/DEPLOYMENT.md) · [Implementation report](docs/FINAL_IMPLEMENTATION_REPORT.md)

## Repository and architecture

| Path | Responsibility |
|---|---|
| client/ | React, Vite, Canvas terrain, responsive controls and screens |
| server/ | Express API, authentication, Socket.IO, reconciliation, authoritative rules and PostgreSQL transactions |
| shared/ | TypeScript contracts, Zod validation, balance and committed world geometry |
| prisma/ | Relational schema and forward SQL migration |
| tests/ | Vitest engine and real database scenarios |
| scripts/ | World generator, viewport QA, full campaign and process restart checks |
| docs/ | Rules, security, operations and verification results |

The server uses one PostgreSQL world and a database row lock to serialize commands. Amounts are integers with saved subunit remainders. Offline reconciliation runs at historical completion timestamps. Energy is capacity. Passive income stops after 24 hours of absence. Movement, work, diplomacy deadlines and war timers continue. The 15 building types, 28 technologies and five unit categories are configured in shared/config.ts.

## Environment

| Variable | Use |
|---|---|
| DATABASE_URL | Required PostgreSQL connection. Render sets this through the Blueprint. |
| NODE_ENV | production on Render. Only an explicit development value permits a confirmed development reset. |
| PORT | Supplied by Render, defaults to 3000 for development. |
| REGISTRATION_INVITE_CODE | Optional registration secret for a private group. |
| ADMIN_SETUP_CODE | Private one-time administrator enrollment value, generated by the Blueprint. |
| TEST_DATABASE_URL | Optional isolated PostgreSQL test database. Tests use a random schema. |

Never publish a real .env file, passwords, setup codes or database connection credentials. No environment variable needs to be put into frontend source.

## Developer reference

These commands are for developers working from the complete repository. The iPad deployment above performs the deployment work on Render. Use Node 24 and PostgreSQL. For development, make a local .env from .env.example and supply a dedicated database URL.

```sh
npm install
npx prisma validate
npx prisma generate
npx prisma migrate deploy
npm run seed
npm run dev
```

Development builds both bundles and starts the server. Restart the development command to rebuild source edits. Production uses the following commands from the repository root.

```sh
npm ci --include=dev
npm run build
npx prisma migrate deploy
npm run seed:prod
npm start
```

The build writes dist/public, dist/index.mjs and dist/seed.mjs. These are regenerated automatically. The production server serves the app, API and realtime connection on one origin. Do not configure a separate Static Site.

### Verification

- **npm run lint** and **npm run typecheck** check the TypeScript project.
- **npm test** runs Vitest. A database user with schema creation rights is required. Use an isolated local PostgreSQL database for testing. Test clocks advance instantly.
- **npm run qa** tests a running local disposable world in Chromium. **npm run qa:webkit** tests WebKit. Both create or reuse a sample account. Browser checks expect Playwright browsers or the documented installed-browser overrides in docs/DEPLOYMENT.md.
- **npm run qa:campaign** runs a 24-country two-browser campaign after building. **npm run qa:production** tests a local HTTPS proxy, migration replay and actual server process restart. They use temporary schemas in a local database.
- **npm run world** regenerates geometry for a new world. Never run it during normal deployment.

## Troubleshooting

| Symptom | What to check in Safari |
|---|---|
| Render cannot find render.yaml | Open the repository root. Correct an extra outer folder or missing file. Check the branch and leave Root Directory empty. |
| Cannot find package.json or source files | Confirm the whole source tree was preserved, or upload the complete five-file compact kit including source.tar.gz. |
| Prisma connection error | Confirm database creation and the DATABASE_URL reference on the web service. Keep both resources in the same region. |
| Not Found after refresh | Use the Node web service's address. Check npm start, build output and the selected branch. /, /login and /game must return the app. |
| Registration unavailable | Check the admin registration switch, invitation code and 24-country capacity. |
| Wrong credentials | Usernames ignore case. Passwords are case sensitive. There is no email password recovery. |
| No realtime connection | Use the same HTTPS address for page and WebSocket. Reload to refresh the session and authoritative state. |
| Migration or map mismatch | Preserve the database. Restore the matching source or follow the migration guidance before upgrading. |

Keep the Render PostgreSQL database when redeploying. Deleting it deletes the shared world.
