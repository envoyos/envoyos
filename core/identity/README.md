# Identity

Home handles owner enrollment, password and passkey sign-in. Each application receives its own session so the same owner can move between apps without sharing an application cookie.

## Enroll the first owner

1. Open Home within 10 minutes of first startup. Use [protected setup](../../docs/platform/identity.md#enroll-the-owner) before exposing an unclaimed workspace publicly.
2. Choose a username and password and save the recovery codes somewhere you can reach without the installation.
3. Optionally add a passkey on the permanent domain. Open Console and complete the redirect through `/auth`.

## Where to make changes

[WebAuthn.ts](src/passkeys/WebAuthn.ts) handles passkeys. [Sessions.ts](src/Sessions.ts) exchanges one-use authorization codes for app sessions. [Credentials.ts](src/Credentials.ts) handles encryption and rotation for service credentials.

The [Home app](../../apps/home/README.md) owns the sign-in page. Request routing and browser redirects live in [the server identity module](../../apps/server/src/modules/identity).

## Check the result

Sign out of Console and sign in again. A failed callback often points to a mismatch between the configured origin and the public hostname. For rejected writes, check the browser origin and the session's `X-CSRF` header.

See [sign-in and recovery](../../docs/platform/identity.md) and the [behavior checks](../../apps/server/test/database/Passkeys.test.ts).
