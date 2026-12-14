# EnvoyOS CLI

Use `envoyos` to manage a host, inspect a remote workspace or pair a worker. From source, use `pnpm envoyos` at the repository root. Run `envoyos --help` to see commands and `envoyos --completions zsh` for shell completions. A shell alias such as `alias pos=envoyos` works too.

## Connect a terminal

Use an unlocked macOS login keychain or Linux Secret Service with `secret-tool`. Approve the login at the Home address printed in your terminal.

```sh
envoyos context add home https://example.org
envoyos login --context home
envoyos apps list --context home --json
envoyos remote doctor
envoyos logs --follow
```

Adding a context selects it. Use `context list` and `context use home` to switch. Run `envoyos logout` before removing a context. Removing the name leaves the credential in the keychain.

Use `jobs list`, `traces list`, `storage usage` and `ai --help` to investigate activity. Revocation commands give you a link to confirm in the browser. Use [worker pairing](../worker/README.md) to authorize a machine separately.

## Operate the host

Follow the [installation guide](../../docs/operations/installation.md). Run `envoyos apps installed` inside the installation directory to inspect local apps. Use `envoyos operator --help` there for privileged server commands. These commands need local Docker access. Developer commands that generate source require a checkout with Node and workspace dependencies.
