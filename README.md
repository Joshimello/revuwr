# Revuwr

Revuwr runs event applications and reviews. Admin and Platform use the same SQLite database and upload directory.

## Local development

Use Bun 1.4.4 and Node 24.7 or later in the Node 24 release line. From the repo root:

```sh
bun install
bun run db:migrate
bun run db:seed
bun run dev
```

The local database and uploads are in `.data/`. The dev seed adds Admin account `admin@example.test` with password `revuwr-local-dev`. Vite uses the ports it prints at startup. Set `PUBLIC_PLATFORM_URL` for Admin to the Platform origin when testing copied review links. Platform sign-in uses NTHU OAuth. In Vite dev, sign-in uses a synthetic identity. Outbound email requires both `MAIL_ENABLED=true` and a Resend key.

## Docker Compose

GitHub Actions builds and tests the Linux AMD64 images and publishes them to GHCR using the source commit as the tag. The production server runs Node 24 and pulls the images. Copy `.env.example` to `.env` and set `ADMIN_IMAGE` and `PLATFORM_IMAGE` to the two published image digests from the same release. If the packages are private, authenticate Docker to GHCR with a read-only package credential.

Configure `ACME_EMAIL` and the NTHU OAuth credentials on the host. The public addresses are `https://fsga-admin.nthumods.com` and `https://fsga.et.nthu.edu.tw`. The existing NTHU callback is `https://fsga.et.nthu.edu.tw/api/auth/callback/nthu`. Set `NTHU_OAUTH_REDIRECT_URI` only if the registration changes. Set `MAIL_ENABLED=true` and `RS_API_KEY` to enable production email.

```sh
docker compose up -d --wait
docker compose run --rm --no-deps admin node /app/packages/db/bootstrap.mjs
```

Run the second command only to create an Admin account. Traefik terminates TLS on ports 80 and 443. The apps are on the private Compose network and have no published ports. The `migrate` service applies the checked-in Drizzle migrations before either app starts. Keep the Compose project name stable. Its `data` volume holds SQLite, its sidecars, and uploads, and `tls` holds the proxy certificate state.

For a schema change, generate and commit a migration with `cd packages/db && bun --bun drizzle-kit generate --name <change>`. For upgrades, back up the volume, update both image digests in `.env`, then run `docker compose up -d --wait`.

## Backup, restore, and cutover

Stop both apps before archiving the complete data volume. Restart them after the archive is written. Archive the TLS volume separately and protect it as private key material.

```sh
docker compose stop admin platform
docker compose run --rm -T --no-deps admin tar -C /data -czf - . > revuwr-data.tar.gz
docker compose start admin platform
```

To verify a backup, restore it into a new Compose project and start the two apps there without the public proxy.

```sh
docker compose -p revuwr-restore run --rm -T --no-deps admin tar -C /data -xzf - < revuwr-data.tar.gz
docker compose -p revuwr-restore up -d --wait admin platform
```

A fresh volume starts empty. For the one-time PocketBase cutover, archive its database and uploads, import the final snapshot, and verify both public origins, live NTHU sign-in, submissions, reviews, and exports before reopening writes. Keep the old deployment and its data through the rollback window. If the new stack has accepted production writes, preserve its volume and reconcile those records before switching traffic back.

For an event limited to students or faculty, set each eligible applicant’s **Verified affiliation** under Admin → Users → Quick edit. Existing self-reported occupations do not establish eligibility.
