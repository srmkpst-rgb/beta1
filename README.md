# SOVEREIGN · iPad upload edition

This is the five-file deployment kit. Upload **all five files in this folder** to the root of a new empty GitHub repository. Leave source.tar.gz compressed. Render extracts the game automatically. The full development ZIP is the editable source version.

## Deploy from Safari

1. In Files, extract sovereign-ipad-upload.zip, then open sovereign-ipad-upload.
2. Create an empty private GitHub repository. Choose Upload files. Select README.md, render.yaml, package.json, package-lock.json and source.tar.gz together. Commit at the repository root.
3. In Render, choose New → Blueprint, connect GitHub, select this repo and leave Root Directory blank.
4. Review the paid Starter service and Basic 256 MB PostgreSQL database. Apply Blueprint. Wait for database creation, build, migration, world seed and a green health check.
5. Before inviting friends, optionally add REGISTRATION_INVITE_CODE to the service environment and let Render redeploy. Copy the generated ADMIN_SETUP_CODE privately.
6. Open the service’s HTTPS address. Register. Enter the setup code under World administrator setup on the first administrator registration only.
7. Create your country. Open the capital, build a Farm and a Power Plant, and begin research. Share the URL privately.

The database holds the persistent world. Keep it when redeploying. Source and documentation are inside source.tar.gz alongside README-full.md and render-full.yaml. Use the original full development ZIP for future source edits.

If Render cannot find the Blueprint, check that render.yaml is at the root. If extraction fails, check source.tar.gz was uploaded intact without renaming. For a connection error, verify DATABASE_URL points to sovereign-world.
