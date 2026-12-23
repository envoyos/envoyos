# @envoyos/applications

Private. The installation registry for installed apps: signed release checks, installation state and credentials, the local operator protocol, access decisions, links between apps and Home intents. Server only. Its tables live in the `core` schema ([Schema.ts](src/Schema.ts)).

An installation UUID owns its grants, credentials, links and history. A slug or origin can pass to another installation after a purge, so never authorize by either alone.

## Modules

- [Release.ts](src/Release.ts): `verify` authenticates a publisher's signed release over its exact bytes (Ed25519, prefix `envoyos.app.v1`) and decodes the descriptor. It reads `format` first, so a newer descriptor fails as `Unsupported`. The host uses it too.
- [Registry.ts](src/Registry.ts): installation reads and owner changes. `active` and `requireCredential` serve backend calls and lock the row `FOR SHARE` unless asked not to. `listActive` is for discovery, and `inventory` is the owner's full list, including unhealthy and removed installations. `change` applies an owner change at the revision the owner saw. `record` writes history and audit rows.
- [Deployment.ts](src/Deployment.ts): `execute` runs one local operator command (plan, apply, enroll, activate, health, purge, remove and others) in one transaction. Only a freshly signed-in owner on the local origin may call it.
- [Access.ts](src/Access.ts) and [Decision.ts](src/Decision.ts): `decide` evaluates one access request at the execution boundary and records denials. `decideWith` evaluates from facts already read. Only an allow proceeds, and a preview never grants anything. The guest helpers (`guestGrant`, `guestLauncher`, `allowsLogin`) live here too.
- [Uses.ts](src/Uses.ts) and [Links.ts](src/Links.ts): what a release uses from other apps and what each provider offers. A granted link pins the provider's publisher and, for an operation, its contract digest. `Links.current` returns the live grant for one use, or `undefined` when the link is revoked, the provider changed publisher or contract, or the `apps` kill switch blocks either app. `filePeer` checks a `files` link before files move between apps.
- [ProofKey.ts](src/ProofKey.ts): the key Core signs proofs to an app with. It is derived from the app's credential and stored sealed under the vault.
- [Envelope.ts](src/Envelope.ts): seals a queued owner request so the inbox stores no cleartext settings.
- [Retention.ts](src/Retention.ts): `pruneIntents` for expired Home intents.

## Test

```sh
pnpm vitest run core/applications
pnpm test:database apps/server/test/database/Installations.test.ts apps/server/test/database/AppLinks.test.ts apps/server/test/database/CrossAppSecurity.test.ts
```

The first runs the release and decision unit tests. The database files need Docker. Other installation cases live in `apps/server/test/database/Installation*.test.ts`, `AppCalls.test.ts` and `Intents.test.ts`.

The server's operator, identity and workflow modules, `@envoyos/workflows`, `@envoyos/agents`, `@envoyos/integrations`, `@envoyos/mcp`, the host and the CLI depend on it.
