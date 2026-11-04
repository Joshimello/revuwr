# Revuwr

Revuwr runs event applications and reviews. Admin and Platform use the same SQLite database and upload directory.

## Local development

Use Bun 1.4.4 and Node 24. From the repo root:

```sh
bun install
bun run db:migrate
bun run db:seed
bun run dev
```

The local database and uploads are in `.data/`. The dev seed adds Admin account `admin@example.test` with password `revuwr-local-dev`. Vite uses the ports it prints at startup. Set `PUBLIC_PLATFORM_URL` for Admin to the Platform origin when testing copied review links. Platform sign-in uses NTHU OAuth. In Vite dev, sign-in uses a synthetic identity. Outbound email requires both `MAIL_ENABLED=true` and a Resend key.

## Docker Compose

Copy `.env.example` to `.env`. For production, set both HTTPS origins before building the images, `PUBLIC_PLATFORM_URL` (including the Platform base path if used), and the NTHU OAuth credentials. The NTHU OAuth callback defaults to the existing registration at `https://fsga.et.nthu.edu.tw/api/auth/callback/nthu`. Set `NTHU_OAUTH_REDIRECT_URI` only if the callback registered with NTHU changes. Set `MAIL_ENABLED=true` and `RS_API_KEY` to enable production email.

```sh
docker compose up --build --wait
docker compose run --rm --no-deps admin bun /app/packages/db/bootstrap.ts
```

Use the same Compose file in Komodo. Run one replica per app on a single host with a local Docker volume. The published ports bind to loopback by default for a reverse proxy on the host. If Admin runs behind a trusted proxy that overwrites the client address header, set `ADMIN_ADDRESS_HEADER` and, for X-Forwarded-For, `ADMIN_XFF_DEPTH` to match the proxy chain. Otherwise Admin limits attempts using the direct peer address. The `migrate` service runs before either app and applies the checked-in Drizzle migrations. The `data` volume contains the database, its SQLite sidecars, and uploads.

When changing the schema, generate and commit a migration with `cd packages/db && bun --bun drizzle-kit generate --name <change>`. Stop both apps and back up the volume before upgrading, then run `docker compose up --build --wait`.

## Backup, restore, and cutover

Stop both apps before archiving the complete volume. Restart them after the archive is written.

```sh
docker compose stop admin platform
docker compose run --rm -T --no-deps admin tar -C /data -czf - . > revuwr-data.tar.gz
docker compose start admin platform
```

Restore into a fresh Compose project with unused app ports. Set its origins and Platform URL to match the new ports or domains. Run the restore before starting either app.

```sh
docker compose -p revuwr-restore build admin
docker compose -p revuwr-restore run --rm -T --no-deps admin tar -C /data -xzf - < revuwr-data.tar.gz
docker compose -p revuwr-restore up --build --wait
```

The SQLite stack starts empty. Before switching traffic, archive the PocketBase database and uploads, bootstrap the first Admin, and test sign-in, submissions, reviews, and exports on the new stack. If the new stack has accepted writes, preserve its volume and reconcile those records before switching traffic back. The old archive is available for manual data migration.

For an event limited to students or faculty, set each eligible applicant’s **Verified affiliation** under Admin → Users → Quick edit. Existing self-reported occupations do not establish eligibility.
