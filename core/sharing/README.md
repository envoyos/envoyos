# Sharing

A share lets a recipient access a particular resource without an owner account. A link can expire, require a passphrase or limit the number of redemptions.

## Share one file version

1. Resolve the version the owner intends to share. Create a grant for that version and the required operation.
2. Send the resulting link to the recipient. Share a passphrase separately if you set one.
3. Open the link in a private window and redeem it. Use the recipient session for subsequent requests.

## Share an app document

An installed app [resolves one record](../../packages/runtime/README.md#publish-a-document). Core binds the grant to its installation revision, renderer format, actions and reviewed digest. A fixed grant also binds the stored preview. An incompatible descriptor fails before Core calls the app. Both live and fixed views require a fresh signed response. Revoke incompatible grants in Console and publish again after repair.

## Where to make changes

[Shares.ts](src/Shares.ts) creates grants, redeems links, and checks access to a resource. [Schema.ts](src/Schema.ts) separates grants, redemption records, and recipient sessions.

Check the live grant on each protected operation. A recipient can leave the [Share page](../../apps/share/README.md) open after the owner revokes access.

## Check the result

Redeem a single-use link in two independent browser sessions. Only one should succeed. Revoke the grant, then try another download from the winning session. An upload-only link should never allow a download.

See [identity and sharing](../../docs/platform/identity.md) and the [behavior checks](../../apps/server/test/database/Sharing.test.ts).
