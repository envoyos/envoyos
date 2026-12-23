# @envoyos/sharing

Owner grants that let a recipient reach one resource without an owner account. A share covers a `text`, `file`, `collection`, `drop` or app `document`, for a `link`, `guest` or `public` audience, with the actions `preview`, `download`, `upload` and `comment`. A share can expire, need a passphrase or limit its uses.

## Modules

- [shares/Issue.ts](src/shares/Issue.ts): `createShare` and `revokeShare`. A link share gets a random token and its fragment is `<shareId>.<token>`. Guest and public shares use `<shareId>` alone. Only the token's digest is stored.
- [shares/Redeem.ts](src/shares/Redeem.ts): `redeemShare` turns a fragment into a share session. From the fifth wrong passphrase, the share locks for a minute, doubling with each further failure up to a day. Every refusal other than a wrong passphrase or a lock fails with `Missing`, so a fragment never reveals whether its share exists.
- [shares/Access.ts](src/shares/Access.ts): `sessionShare` and `accessShare` check the live share on every request. Each request extends the session by 15 minutes, up to 12 hours from redemption and never past the share's expiry. A link accepts 10 texts in its life and 50 comments per document revision.
- [shares/Resolution.ts](src/shares/Resolution.ts): the `Resolve` and `Transact` contracts every operation runs through. The server supplies the resolver, which reads storage files or asks the app for a document. A document read never runs inside the transaction.
- [shares/Suspension.ts](src/shares/Suspension.ts): `suspendShares` stops every outstanding share of the installation.
- [Retention.ts](src/Retention.ts): `expireShares` erases the snapshot, token digest and passphrase of ended shares and keeps the row as the audit record. `pruneSessions` deletes expired sessions.
- [Schema.ts](src/Schema.ts): `core.shares`, `core.share_sessions` and `core.share_uploads`.
- [Purge.ts](src/Purge.ts): removes a purged app's shares.

Check the live grant on every protected operation. A recipient can keep the [Share page](../../apps/share/README.md) open after the owner revokes access.

## Tests

```sh
pnpm test:database apps/server/test/database/Sharing.test.ts apps/server/test/database/InstalledStorageShares.test.ts
```

`pnpm test:database` starts PostgreSQL clusters in Docker. The package has no tests of its own.

## Used by

`apps/server`: the [share host routes](../../apps/server/src/modules/identity/Shares.ts), app [documents](../../apps/server/src/modules/identity/Documents.ts), the [storage module](../../apps/server/src/modules/storage/Installed.ts) and retention. [@envoyos/recovery](../recovery/README.md) suspends every share in a restored cluster.
