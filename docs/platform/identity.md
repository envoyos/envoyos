# Enroll the owner and manage access

Each installation has one owner. Guests join by invitation. Owners can sign in with their password and add passkeys on their permanent Home hostname. Guest invitations require passkeys.

Use [envoyos](../operations/installation.md#first-install) for a signed installation. For a development checkout, follow the steps below. Both use the `/auth` route in Home. Keep the edge and API available until enrollment finishes.

## Enroll the owner

Use the private link from the [Linux installer](../operations/quick-install.md) or request a protected setup secret. For manual deployments on a public host, choose protected setup before starting the server.

1. Open Home or Console. Both use Home’s `/auth?setup`. Use a browser that trusts the certificate.
2. Choose the public workspace name and optional logo, then enter a username and password. Usernames are case-insensitive and contain 3–32 ASCII letters, digits, dots, underscores or hyphens. Start with a letter or digit. Passwords require at least 12 characters and fit in 128 UTF-16 code units. The server stores a salted Argon2id hash. Each process hashes two passwords at a time. A sign-in that waits more than 2 seconds for a turn gets `503 Unavailable` with `retry-after: 1`, and no denial is recorded.
3. Save the eight recovery codes offline and select **Continue**. On a permanent domain, open **More options → Manage owner access** in Home at `/auth`, verify with your password, then select **Add passkey**. `OS_PASSKEYS` turns passkeys `on` (the default) or `off`. The installer sets it to `off` for the private `workspace.localhost` address, and moving the installation to another domain turns passkeys back on.

Owner setup defaults to protected mode. In browser mode (`OWNER_SETUP_MODE=browser`, or `--browser-setup` at install) the first visitor can claim an empty workspace during the first 10 minutes after API startup. A restart preserves the original deadline. Only an administrator can reopen setup with `envoyos setup --reopen`, `pnpm dev setup` for a local app stack or `pnpm dev setup --fixtures` for fixtures. Issuing a new window or secret invalidates earlier challenges. Enrollment closes setup permanently. A quarantined restore always requires private enrollment.

In protected mode, run `envoyos bootstrap` privately and enter the 15-minute secret at `/auth?setup`. For a manual deployment use `node apps/server/bundle/Bootstrap.js` inside the server. Never send the secret in a query parameter, CI output or a support ticket.

Home and Console expose the workspace name and logo through `/public/owner.json` and `/public/owner.png`. The uncached JSON includes `setup` (`browser`, `expired`, `protected`, `recovery` or `complete`) and remaining milliseconds for open browser setup. The browser crops JPEG, PNG or WebP up to 10 MB. The server stores a 256 px PNG. Explicit brand icons and SEO images take precedence.

## Use an app session

Navigate to `/alpha/login` on the API host or `/api/login` on the Beta host. The server registers the callback from the app registry. It verifies a one-use code, S256 challenge and browser state before returning to the app. Each app gets its own host-only cookie. Home holds the seven-day session family in a host-only cookie. Keep all user content and third-party scripts off the Home origin. Use `/system/login` on the API host for owner discovery.

Send credentialed requests to the same API prefix. Read `GET /session` under the prefix and keep the returned `csrf` value in memory. Supply `X-CSRF` on protected writes. The typed fixture client, `makeClient` from `@envoyos/fixture-contract/Client`, includes cookies. Only registered origins can make credentialed cross-origin requests.

This example uses the Fetch HTTP client provided at the browser entry point.

```ts
const save = Effect.gen(function*() {
  const client = yield* makeClient(new URL("/alpha", apiOrigin))
  const { csrf } = yield* client.session()

  yield* client.createItem({
    headers: { "idempotency-key": crypto.randomUUID(), "x-csrf": csrf },
    payload: { id: crypto.randomUUID(), message: "Sample" }
  })
})
```

Use `GET /items/<uuid>` under the same prefix to read a fixture. Append `/stream` for a server-sent event stream. Streams recheck authorization every second. Sign out at `/auth` on Home to end all app sessions in that browser family.

## Administer access

Send JSON to `POST /identity/<operation>` from the Home origin. Send `{}` for lists. Each operation is its own endpoint in `@envoyos/api/Identity`, so a client can call it through `HttpApiClient`. With developer tools on, the API reference at `/docs` on the API origin lists each operation with its input and errors. Sensitive changes require password or passkey verification in the last five minutes. Sign in again to renew it.

`401` means the request has no valid Home session or sign-in. A signed-in caller who is refused gets `403`, and an unknown target gets `404`, so the browser keeps its session. A malformed body answers `400`. Too many attempts answer `429` with `retry-after`. A busy server answers `503`.

| Operations                                  | Inputs and effect                                                                                     |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `sessions`, `terminate`                     | List session families. End one with `{ "id": "<family UUID>" }`.                                      |
| `password`                                  | Set up, sign in, change credentials or recover. Changing either credential ends other owner sessions. |
| `passkeys`, `passkey-remove`                | Supply the credential ID. Keep one key unless a password is set. This signs the owner out everywhere. |
| `audit`                                     | Inspect the 100 most recent identity decisions. The runtime can append and read audit rows.           |
| `devices`, `rotate`, `revoke`               | Supply the device ID to rotate or revoke. Save the new token immediately.                             |
| `invitations`, `confirm`, `cancel`, `reset` | Inspect claims. Use the invitation ID to approve, revoke or clear its demo records.                   |
| `disable`                                   | Supply `guestId` to disable a guest across applications.                                              |
| `shares`, `share-revoke`, `uploads`         | Inspect shares. Use the share ID to revoke access or read submitted text.                             |

`password`, `begin` and `finish` accept `"expect": "owner"` or `"expect": "guest"`. A sign-in with the other account kind answers `401`, records a denial and sets no cookie. Home sends `owner` when it asks the owner to verify and `guest` when a guest claims an invitation.

### Pair a client

For an execute-only credential, follow [worker pairing](../execution/workers.md). Approve workloads separately after pairing.

Call `pair` with `label`, `kind` of `device`, `service` or `agent`, `app`, an `actions` array containing `read` or `create`, and an optional `resource` UUID. Show the returned code to the owner. Keep the separate `poll` secret on the client. At `/auth`, review the code, app, resource and requested actions before approving.

Send the poll secret to `poll` at most once every five seconds. Pairing expires after ten minutes. These two operations accept non-browser clients. An approved client receives a bearer token once. It expires in 30 days. Send it in `Authorization`. Revocation blocks new operations, including retries of completed writes. A verified owner can repeat `revoke` for the same device. Only the first revocation writes an audit entry.

### Invite a family member or tester

1. Open **Console → Applications**, select the installation and choose **Invite guest**. The app must declare workspace support and have a granted read action.
2. Choose a preset and review the actual actions. Readers can use declared `.read` and `.list` actions. Contributors can also use the selected write actions. Both use a named shared workspace. Choose 1 to 365 days or enter zero for ongoing access. Guests shows a review reminder for ongoing grants at least 90 days old.
3. For a tester, select an app that supports synthetic workspaces and choose 1 to 30 days. Core assigns a unique `test-<invitation ID>` namespace. The app supplies the example records. The access clock starts at issue.
4. Review the workspace, exposed records and actions. Send the one-time link privately. Console links can be claimed for up to 24 hours. Revoke a mistaken invitation in **Guests**.
5. The recipient opens the link and registers a passkey or signs in with an existing guest passkey. Check their claimed ID through a separate trusted channel. A label is only a reminder for the owner. A pending claim gives no access.
6. Confirm the recipient in **Guests** with a recently verified owner session. The recipient can now open Home. If another workspace for this installation is active, revoke it before confirming a replacement.

A guest may use several apps. Each installation accepts one active workspace grant per guest. In **Guests**, reduce actions, revoke one grant or disable the person across all apps. Changes require recent owner verification. To expand access, issue a new invitation. Audit records identify the invitation and operation. Revoking a shared workspace preserves contributions. Each app defines cleanup for synthetic records.

| Principal                 | Resource                                                  | Allowed action                                             |
| ------------------------- | --------------------------------------------------------- | ---------------------------------------------------------- |
| Owner                     | Console, installations and access                         | Administer, invite, reduce, revoke and disable             |
| Guest before confirmation | Own Home                                                  | Sign in and adjust personal Home preferences               |
| Reader                    | Named workspace                                           | Read only the records exposed by the selected read actions |
| Contributor               | Named workspace                                           | Read and perform selected app actions                      |
| Tester                    | Assigned synthetic workspace                              | Perform selected actions until expiry                      |
| Any guest                 | Owner services, Console, devices and unrelated workspaces | None                                                       |

AI spend, connected accounts and external sends remain unavailable to guests. Installation capabilities never delegate owner credentials. Core checks the grant on each request. The app must filter every query by the workspace. Revocation prevents new reads. An offline copy or existing signed URL follows the [storage limits](storage.md). Restoring an app database cannot recreate a Core grant. Owner recovery and full Core restore invalidate grants and sessions.

The identity API accepts `invite` with a slug in `app`, a `label`, `role`, `workspace`, `actions`, `days` and `redeemHours`. Use `confirm` with `id` and the verified `guestId`. Reduce a grant in **Guests**, which sends the current `revision` and the remaining `actions`. Keep at least one read action. A stale revision fails without changing the grant.

### Invite a demo tester

Call `invite` with `{"label":"Tester","app":"alpha","role":"tester","days":7,"redeemHours":24}`. Send the invitation privately. The label does not prove identity. An invitation link opens the guest flow. To enter a code manually, open **More options → Join a workspace** at `/auth`. Choose **Accept invitation** or **Use an existing guest account**. Verify the claimed guest ID over a separate trusted channel before calling `confirm`.

Only Alpha and Beta support demos. Guests use the app login and `GET /demo`. Testers can post a `message` of up to 256 characters with the app CSRF proof. Each grant holds ten notes. Readers cannot write. The fixture uses synthetic content and has no external operations. Do not register apps with real accounts for testing until an isolated database and worker without production credentials exist.

### Share a fixture

Call `share-create` with `app`, `resourceId`, `expiresAt` in Unix milliseconds, `actions` and `audience`. Supported actions are `preview`, `download` and `upload`. A `guest` audience requires `guestId`. A `link` can require a `passphrase` of 8 to 256 characters. Use `limit: 1` for a single redemption. Publishing with `public` requires `confirm: true`. To list a file name in [public search](workspace.md#find-records), also set `indexPublic: true`, allow preview and omit the redemption limit.

Append `/#` and the returned fragment to the share origin. The viewer clears the fragment and waits for explicit redemption. A session lasts up to 15 minutes. The [shared attempt limits](workspace.md#choose-a-cache-profile) apply across server processes. Each attempt counts before the passphrase is checked, so parallel guesses share one limit. After five failed passphrase attempts, each further failure doubles the wait before the next attempt, from 1 minute up to 1 day. A correct passphrase resets the count. Text and document previews and downloads are audited. A changed resource, deletion, expiration or revocation blocks subsequent access. Downloaded copies remain with the recipient.

The viewer supports [files, collections and upload drops](storage.md). Text remains the default resource type. Each text share accepts up to ten submissions of 4096 characters. The viewer never runs uploaded code.

## Share one document

Open **Share** on a private [Notes record](../development/standalone.md#share-a-private-note). Review the title and plain text before creating a link. A named guest must sign in as that guest on the Share host. For anyone with the link, send the optional passphrase separately. Links never appear in public search. Save the link when you create it. Core stores only a digest of its secret.

Read access shows the reviewed text and any image previews the app included. The download option offers a plain text file. A reader can always copy displayed text and images. Comments require read access. Each link accepts up to ten comments of 4096 characters each. Only the owner can read them. If a live note changes, review the new version before resending a comment.

A fixed link keeps the reviewed title, body and image previews in Core. A live link follows later edits. Both require the source to remain available. The viewer checks access when you return to the tab and every 30 seconds while visible. Core checks each request. An expired session requires another redemption.

Use **Console → Shares** to inspect the audience, scope, expiry and uses, or to revoke access even if the app is offline. **Audit** shows the original terms without the link, text or comments. Revocation removes the fixed copy immediately. Hourly cleanup removes expired copies and comments on ended links. App restore withdraws existing links. After a changed installation revision or an incompatible resolver, revoke the old grant, repair the app and review the source again before creating a new link.

## Recover and rotate keys

In a clean browser, open **More options → Recover access** at `/auth` and enter a recovery code. Choose new credentials and select **Reset with recovery code**, or use **Recover with a new passkey** on a permanent domain. Save the replacement codes offline. Recovery removes the old password and owner keys, clears session families, revokes devices and shares, disables guests and suspends stored credentials. Review the audit history. Pair devices again and issue new invitations and shares individually.

The owner’s credential inventory shows the service, purpose, key version, suspension state, creation and rotation times, last audited use and dependent models, app slots, webhooks and channels. Check these references before changing a key. Rotating the vault encryption key re-encrypts each stored value. It does not change a provider’s API key. To replace a provider key, reconnect that account and grant access again.

The vault reads `VAULT_FILE` by default. [Vault and AWS KMS](infrastructure.md) can supply the same ring. Restart all API and worker processes after updating the ring. The [host instructions](../operations/host.md) encrypt the key ring with SOPS and mount it separately from PostgreSQL. Keep the offline age key separate from database backups. Passkey recovery cannot restore a lost encryption key.

1. Add a fresh 32-byte random key as 64 lowercase hex characters under a new key ID in `keys`. Set `current` to that ID. Preserve old versions. Encrypt the updated file and verify offline decryption before replacing the deployed secret.
2. Remount the updated file and recreate the server container. Call `vault-rotate` repeatedly. Each request commits one record. Resume after interruption until `complete` is true.
3. Inspect `vault` for old versions and suspended records. Use `vault-resume` with one reviewed record ID after recovery or a restore. A restore suspends every vault service, as the [quarantine checklist](../operations/quarantine.md#verify-the-quarantine) lists. Retain old keys in offline escrow as long as any retained backup needs them.

## Verify on disposable data

`pnpm test:database` creates disposable PostgreSQL instances. The browser identity journey requires a fresh installation and `TEST_BOOTSTRAP`. It replaces the owner credentials during recovery. Run it only on disposable data. CI sets the variable for its own stack. Local browser runs skip that journey by default.
