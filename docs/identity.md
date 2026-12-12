# Identity and sharing

One owner controls an installation. Guests need invitations. Passkeys belong to the configured auth hostname. Changing that hostname requires a recovery plan.

## Enroll the owner

1. Run `pnpm dev`. Use the project name and HTTPS port printed by the command. Use a browser that trusts the local development certificate and supports WebAuthn JSON methods.
2. Set `project` to the printed project name. In a private terminal run `docker exec -it "${project}-server-1" node apps/server/dist/Bootstrap.js`. With a standalone migrated runtime database, set `ENVOYOS_DATABASE_URL` through your secret provider and run `pnpm identity:bootstrap` instead.
3. At the printed auth URL, expand **Set up or recover access**. Enter the secret and select **Enroll owner**. Finish user verification. The secret expires in 15 minutes. Issuing another replaces it. Enrollment disables bootstrap permanently.
4. Save the eight recovery codes offline. Select **Continue**. Open **Manage owner access** and add a passkey on a second authenticator.

On the VPS use the server container's bootstrap command and `https://auth.envoyos.xyz`. Keep secrets out of URLs, command arguments, shell history, CI output and support tickets.

## Use an app session

Navigate to `/alpha/login` on the API host or `/api/login` on the Beta host. The server registers the callback from the app registry. It verifies a one-use code, S256 challenge and browser state before returning to the app. Each app gets its own host-only cookie. The auth host holds the seven-day session family. Use `/system/login` on the API host for owner discovery.

Send credentialed requests to the same API prefix. Read `GET /session` under the prefix and keep the returned `csrf` value in memory. Supply `X-EnvoyOS-CSRF` on protected writes. The typed fixture client includes cookies. Only registered origins can make credentialed cross-origin requests.

This example uses the Fetch HTTP client provided at the browser entry point.

```ts
const save = Effect.gen(function*() {
  const client = yield* makeClient(new URL("/alpha", apiOrigin))
  const { csrf } = yield* client.session()

  yield* client.createItem({
    headers: { "idempotency-key": crypto.randomUUID(), "x-envoyos-csrf": csrf },
    payload: { id: crypto.randomUUID(), message: "Sample" }
  })
})
```

Use `GET /items/<uuid>` under the same prefix to read a fixture. Append `/stream` for a server-sent event stream. Streams recheck authorization every second. Sign out on the auth host to end all app sessions in that browser family.

## Administer access

Send JSON to `POST /identity/<operation>` on the auth origin from that origin. Send `{}` for lists. The API reference lists operation names at `/docs`. Sensitive changes require a passkey verification in the last five minutes. Sign in again to renew it.

| Operations                                  | Inputs and effect                                                                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `sessions`, `terminate`                     | List session families. End one with `{ "id": "<family UUID>" }`.                                  |
| `passkeys`, `passkey-remove`                | Supply the credential ID to remove one of at least two keys. This signs the owner out everywhere. |
| `audit`                                     | Inspect the 100 most recent identity decisions. The runtime can append and read audit rows.       |
| `devices`, `rotate`, `revoke`               | Supply the device ID to rotate or revoke. Save the new token immediately.                         |
| `invitations`, `confirm`, `cancel`, `reset` | Inspect claims. Use the invitation ID to approve, revoke or clear its demo records.               |
| `disable`                                   | Supply `guestId` to disable a guest across applications.                                          |
| `shares`, `share-revoke`, `uploads`         | Inspect shares. Use the share ID to revoke access or read submitted text.                         |

### Pair a client

For an execute-only credential, follow [worker pairing](workers.md). Approve workloads separately after pairing.

Call `pair` with `label`, `kind` of `device`, `service` or `agent`, `app`, an `actions` array containing `read` or `create`, and an optional `resource` UUID. Show the returned code to the owner. Keep the separate `poll` secret on the client. At the auth host review the code, app, resource and requested actions before approving.

Send the poll secret to `poll` at most once every five seconds. Pairing expires after ten minutes. These two operations accept non-browser clients. An approved client receives a bearer token once. It expires in 30 days. Send it in `Authorization`. Revocation blocks new operations, including retries of completed writes.

### Invite a tester

Call `invite` with `{"label":"Tester","app":"alpha","role":"tester","days":7,"redeemHours":24}`. Send the invitation privately. The label does not prove identity. The recipient uses **Accept invitation** or signs in and selects **Use an existing guest account**. Verify the claimed guest ID over a separate trusted channel before calling `confirm`.

Only Alpha and Beta support demos. Guests use the app login and `GET /demo`. Testers can post a `message` of up to 256 characters with the app CSRF proof. Each grant holds ten notes. Readers cannot write. The fixture uses synthetic content and has no external operations. Do not register apps with real accounts for testing until an isolated database and worker without production credentials exist.

### Share a fixture

Call `share-create` with `app`, `resourceId`, `expiresAt` in Unix milliseconds, `actions` and `audience`. Supported actions are `preview`, `download` and `upload`. A `guest` audience requires `guestId`. A `link` can require a `passphrase` of 8 to 256 characters. Use `limit: 1` for a single redemption. Publishing with `public` requires `confirm: true`. To list a file name in [public search](workspace.md#find-records), also set `indexPublic: true`, allow preview and omit the redemption limit.

Append `/#` and the returned fragment to the share origin. The viewer clears the fragment and waits for explicit redemption. A session lasts up to 15 minutes. The [shared attempt limits](workspace.md#choose-a-cache-profile) apply across server processes. Five failed passphrase attempts block redemption for the rest of the one-minute window. A changed resource, deletion, expiration or revocation blocks subsequent access. Downloaded copies remain with the recipient.

The viewer supports [files, collections and upload drops](storage.md). Text remains the default resource type. Each text share accepts up to ten submissions of 4096 characters. The viewer never runs uploaded code.

## Recover and rotate keys

On a clean browser enter an offline code and select **Recover account**. Register a new passkey and replace the offline codes. Recovery removes old owner keys, clears session families, revokes devices and shares, disables guests and suspends stored credentials. Review the audit history. Pair devices again and issue new invitations and shares individually.

The vault reads `ENVOYOS_VAULT_FILE`. The [host instructions](operations/host.md) encrypt the key ring with SOPS and mount it separately from PostgreSQL. Keep the offline age key separate from database backups. Passkey recovery cannot restore a lost encryption key.

1. Add a fresh 32-byte random key as 64 lowercase hex characters under a new key ID in `keys`. Set `current` to that ID. Preserve old versions. Encrypt the updated file and verify offline decryption before replacing the deployed secret.
2. Remount the updated file and recreate the server container. Call `vault-rotate` repeatedly. Each request commits one record. Resume after interruption until `complete` is true.
3. Inspect `vault` for old versions and suspended records. Use `vault-resume` with one reviewed record ID after recovery. Retain old keys in offline escrow as long as any retained backup needs them.

## Verify on disposable data

`pnpm test:database` creates disposable PostgreSQL instances. The browser identity journey requires a fresh installation and `ENVOYOS_TEST_BOOTSTRAP`. It replaces the owner credentials during recovery. Run it only on disposable data. CI sets the variable for its own stack. Local browser runs skip that journey by default.
