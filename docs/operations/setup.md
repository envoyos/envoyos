# First installation checklist

Use the [portable CLI](installation.md#first-install) or the [Dokploy template](dokploy.md) from the same signed release as your images. Start with a private directory or a new Compose project. Both methods generate credentials, initialize one PostgreSQL cluster and run migrations. The host agent has Docker administrator access. Keep the socket and database private.

## Choose the addresses

Use a permanent domain for passkeys. You can also [start privately and connect it in Console](domains.md). For `example.org`, reserve these names.

- Home uses `example.org` by default. Use `--home-subdomain` or `OS_HOME_SUBDOMAIN=home` for `home.example.org` if the bare domain already serves another site.
- Core uses `api.example.org`, `console.example.org`, `share.example.org` and `mcp.example.org`.
- Give each app one unused name such as `tide.example.org`.

Choose **explicit** on a shared domain. Add each name to DNS, TLS and your proxy individually. Choose **wildcard** only when you control every matching subdomain. Route `*.example.org` and cover it with a certificate. The bare domain still needs its own record, certificate coverage and route if used.

Run `envoyos install` for the guided CLI or set `OS_DOMAIN` and `OS_ROUTING=explicit` or `wildcard` in Dokploy. The CLI equivalent is `--routing explicit` or `--routing wildcard`. Leave app storage unset until needed or use a private R2 bucket. Database backups use an encrypted local archive by default. Choose a separate [backup bucket](installation.md#automatic-backups) for off-host copies. Keep its credentials separate from app storage. For R2, supply a separate read-only key when prompted so the backup job can list and copy files.

Owner setup requires a private secret from `envoyos bootstrap` by default. `--browser-setup` or `OWNER_SETUP_MODE=browser` lets the first visitor who completes setup claim the workspace for 10 minutes from API startup. Use it only on a private network. [Managed HTTPS](quick-install.md) handles the proxy on a dedicated server.

## Verify and enroll

Point the HTTPS proxy at the CLI loopback port (default `127.0.0.1:8080`) or Dokploy service `edge` on port 8080. Keep the original Host header and allow streaming. Run each command in the project directory from a private terminal. Use the deployed project's environment and project name.

| Step                  | Portable CLI             | Dokploy                                                           |
| --------------------- | ------------------------ | ----------------------------------------------------------------- |
| Check HTTPS           | `envoyos setup`          | `docker compose exec -T agent node /opt/agent.mjs setup`          |
| Reopen expired setup  | `envoyos setup --reopen` | `docker compose exec -T agent node /opt/agent.mjs setup --reopen` |
| Protected setup only  | `envoyos bootstrap`      | `docker compose exec -T agent node /opt/agent.mjs bootstrap`      |
| Save an encrypted kit | `envoyos kit`            | `docker compose run --rm --no-deps keys kit`                      |
| Back up now           | `envoyos archive now`    | `docker compose run --rm -T --no-deps backup backup now`          |
| Test a restore        | `envoyos archive drill`  | `docker compose run --rm -T --no-deps backup backup drill`        |

1. Run the HTTPS check. It reads a temporary challenge from this project's edge at each Core hostname. Wildcard mode also tests a random subdomain. A redirect, wrong host, wrong project or invalid certificate fails the check. Check DNS from the host and allow `/.well-known/envoyos/*` through the proxy without redirects. Rerun setup as often as needed.
2. Open Home or Console. Choose the workspace name and logo and set an owner username and password. For protected setup, issue a secret privately and paste it into the setup form. Store recovery codes offline. Select **Continue**. Test sign-in in another browser. Restarting the server never extends the deadline. Reopening replaces pending requests and fails after enrollment.
3. Open **Console → Overview → Setup checklist → Open setup guide**. In **Backups**, choose **Create kit**. Save the download off-host and keep the passphrase separately. Choose **Verify saved kit** and open the file. A kit cannot replace the database archive or copies of your files.
4. Check **Backups** for a successful snapshot and isolated restore. The first runs automatically. Use **Back up now** and **Test recovery** to check databases, application permissions and files. Choose a separate off-site bucket in **Services** and check the copy in **Backups**.
5. Cache, AI, Telegram, external search and monitoring can stay off. A failed provider check needs attention if you rely on that feature. Console rechecks the API callback address before enabling Telegram. Uploads use local storage by default.
6. [Review an app](applications.md#install-from-console) and check its hostname. The agent verifies the exact HTTPS route even with wildcard routing. After the app opens, save a fresh kit and matching backup.
