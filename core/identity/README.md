# @envoyos/identity

Private. Who is acting and what they hold: owner enrollment and sign-in, app-scoped browser sessions, guests and invitations, paired devices, and the credential vault. Server only. Its tables live in the `core` schema ([Schema.ts](src/Schema.ts), [passkeys/Schema.ts](src/passkeys/Schema.ts), [access/Schema.ts](src/access/Schema.ts)).

Home owns the sign-in pages ([apps/home](../../apps/home/README.md)). Routes, redirects and cookies live in [the server identity module](../../apps/server/src/modules/identity).

## Modules

- [Contract.ts](src/Contract.ts): `Actor`, `CurrentActor`, `RequestContext` and `audit`, the request facts every authorization check reads.
- [Sessions.ts](src/Sessions.ts): one session family per owner sign-in (cookie `__Host-workspace`) and one session per app (`__Host-<app>`). An app session comes from a one-use authorization code that expires after 60 seconds. An owner's session ends after 90 days without use and renews at most once a day. A guest's ends after 7 days. A sign-in counts as recent for 15 minutes (`freshWindow`). A few sensitive changes need a recent one, and confirming with a passkey or password makes the current session recent again.
- [passkeys/](src/passkeys): owner enrollment, password sign-in (Argon2id), WebAuthn passkeys, recovery codes and first-owner setup.
- [access/](src/access): guests and their invitations ([Invitations.ts](src/access/Invitations.ts)), workspace grants for installed apps ([Workspaces.ts](src/access/Workspaces.ts)) and paired clients ([Devices.ts](src/access/Devices.ts)). A pairing is polled at most 120 times, at most once every 5 seconds.
- [Vault.ts](src/Vault.ts) and [Credentials.ts](src/Credentials.ts): the key ring and the `Credentials` service. Each vault record is sealed with `@envoyos/crypto/Seal`, with its owner, service, ID, purpose and key version bound as associated data, so a ciphertext moved to another record fails to open. `Credentials` restricts use by owner, service and purpose and rotates one record at a time.
- [SuspendedCredentials.ts](src/SuspendedCredentials.ts): credentials a restore left suspended, and the owner's resume of one service at a time.
- [Retention.ts](src/Retention.ts) and [Purge.ts](src/Purge.ts): audit, anonymous deny and expired proof retention, and app purge.

## First-owner setup

`OWNER_SETUP_MODE` is `protected` by default. The operator runs the server's [Bootstrap.ts](../../apps/server/src/Bootstrap.ts) entry to print a one-use enrollment secret. In `browser` mode, setup stays open in the browser for 10 minutes. `Bootstrap.ts --reopen` opens that window again.

## Key ring

`SECRETS_PROVIDER` picks where the vault key ring comes from:

- `database` (default): the ring file at `VAULT_FILE`. A fixture process may use `DEV_VAULT_KEY` instead.
- `vault`: HashiCorp Vault KV at `VAULT_KV_URL` with `VAULT_TOKEN`.
- `kms`: `KMS_RING`, decrypted with the AWS KMS key `KMS_KEY_ID` in `KMS_REGION`.

## Test

```sh
pnpm vitest run core/identity
pnpm test:database apps/server/test/database/Passkeys.test.ts apps/server/test/database/Credentials.test.ts apps/server/test/database/Access.test.ts apps/server/test/database/AppDevices.test.ts
```

The second line needs Docker. Guest and invitation cases live in `apps/server/test/database/Installation*.test.ts` and `InstalledGuestSessions.test.ts`.

Almost every Core package and the server depend on it.
