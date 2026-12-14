# Settings

Applications read effective preferences without knowing which device or account supplied the value. The most specific applicable override wins.

## Read and change a timezone

With the Alpha fixture enabled, call `GET /alpha/settings/timezone` on the API origin using an owner session. A fresh installation falls back to UTC.

Save an application override with the returned revision, then set a device override. Reset the device value to inherit the application setting again. Send the trusted origin and CSRF header with writes.

## Where to make changes

Register preference schemas, scopes, and fallback values in [Definitions.ts](src/Definitions.ts). [Settings.ts](src/Settings.ts) resolves overrides, evaluates feature flags, and checks the revision on writes.

Each owner has one revision per preference key across all applications and devices. A reset preserves the revision history. Refresh a stale reader before retrying a change. Keep deployment identity in [the installation configuration](../../packages/protocol/src/InstallationConfig.ts).

## Check the result

Open two readers at the same revision. Save a change in one and submit the older value from the other. The stale write should fail. Reload the current value before deciding whether to resubmit.

See [workspace preferences](../../docs/platform/workspace.md) and the [behavior checks](../../apps/server/test/database/Settings.test.ts).
