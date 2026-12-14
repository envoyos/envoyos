# Applications

This private package verifies signed releases and stores the host's installation registry in PostgreSQL. An installation UUID owns its grants, credentials, invitations and deployment history. A slug or origin can change hands after purge. Never authorize by either value alone.

## Use the registry

- Use `listActive` inside an owner session for discovery. Use `inventory` for administration. Only the latter includes unhealthy and removed installations.
- Use `requireCredential` inside a transaction for backend requests. Match issuer, slug, origin and installation before exchanging a code. Bind the app session to the current revision.
- Use `decide` on every operation. Only an allow can proceed. Applications still check that the target exists and belongs to the caller.
- Use `change` with the displayed revision. The operator lock takes precedence over the owner's name, then the publisher default. Reset removes the owner override. The registry stores the override alongside the revision so that discovery and session invalidation change together.

## Operate an installation

Follow the [operator guide](../../docs/operations/applications.md). Only the local operator can apply plans or change health. The registry stores credential hashes. Store the private deployment directory separately from app backups.

Console exports the newest 1,000 events for an installation. The database keeps history across purge. It records permission snapshots, actors, decisions, revisions and request IDs. It excludes credentials, invitation codes and resource contents.
