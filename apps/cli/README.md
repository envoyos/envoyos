# Command-line client

Use this terminal client to inspect a running installation. Set `OS_DOMAIN` to its Home hostname and `HTTPS_PORT` if it uses a port other than 443.

Run these commands at the repository root.

```sh
pnpm personal-os --help
pnpm personal-os login
pnpm personal-os apps list --json
```

Approve the login at `/auth`. [Remote.ts](src/Remote.ts) keeps the credential in your OS keychain under that installation's HTTPS address. Run `pnpm personal-os logout` to end access.

For installation, upgrades, and backups, use [osctl](../../docs/operations/osctl.md) on the host.

## Inspect an installation

Use the same domain and port for login and every command that follows. For a local workspace, copy the HTTPS port printed by `pnpm dev`. For a public installation using standard HTTPS, set only the domain.

```sh
export OS_DOMAIN=example.org
pnpm personal-os login
pnpm personal-os apps list --json
pnpm personal-os telemetry status
```

Start with the app list to confirm which installation you reached. Use JSON output when another program consumes the result. Keep the interactive login separate from that program.

If a command asks you to sign in again, compare the address with the one you approved and check that the current OS user can unlock the keychain. On a shared machine, log out before leaving the terminal.
