# @envoyos/testing

Test doubles for EnvoyOS apps: grants, a simulated issuer with its own clock, a metered provider, fake provider apps, installed sessions and a typed failure assertion. Nothing touches the network or global state. Use these modules in tests only.

## Install

```sh
pnpm add -D @envoyos/testing @envoyos/sdk effect @effect/vitest
```

The peer is `effect` in `>=4.2.1 <4.3.0`. The examples use Effect Vitest.

## Test a grant that expires

```ts
import { assert, it } from "@effect/vitest"
import { AccessDenied, Authority } from "@envoyos/sdk/Access"
import { grantUntil } from "@envoyos/testing/Access"
import { expectFailure } from "@envoyos/testing/Failures"
import { fixtures } from "@envoyos/testing/Fixtures"
import { Clock, Effect } from "effect"

const operation = {
  installation: "home",
  app: "notes",
  actor: "owner",
  capability: "notes.read",
  resource: "note-1"
}

// The code under test: allow the read while a grant for it is current.
const readNote = Effect.gen(function*() {
  const { grants } = yield* Authority.use((authority) => authority.current)
  const now = yield* Clock.currentTimeMillis
  const allowed = grants.some((grant) =>
    grant.capability === operation.capability && grant.resource === operation.resource && now < grant.expiresAt
  )
  if (!allowed) return yield* new AccessDenied()

  return "Hello"
})

it.effect("a grant ends at its deadline", () =>
  Effect.gen(function*() {
    const fixture = yield* fixtures(operation, [grantUntil(operation, 1000)])

    assert.strictEqual(yield* readNote.pipe(Effect.provide(fixture.layer)), "Hello")

    yield* fixture.advance(1000)
    yield* readNote.pipe(Effect.provide(fixture.layer), expectFailure({ _tag: "AccessDenied" }))
  }))
```

`fixtures(principal, grants, availability)` returns a layer with `Authority`, `Discovery` and a test clock that starts at zero. Keep the same fixture across calls and change it between them:

- `advance(milliseconds)` moves the clock.
- `replaceGrants(grants)` swaps the current grants.
- `set(name, availability)` changes what `Discovery` reports for a capability. Undeclared capabilities report `NotConfigured`.
- `revoke` makes `Authority` fail with `AccessDenied` and `Discovery` report `Denied`.

`grantUntil(operation, expiresAt)` builds a schema-checked grant. `expiresAt` is an exclusive deadline in Unix milliseconds.

## Assert a typed failure

`expectFailure(pattern)` runs an effect and succeeds with the failure that matches. Name a tagged failure by its `_tag` and any of its fields, or a string failure by the exact text or a `RegExp`. It dies with `FailureMismatch` when the effect succeeds or fails differently. A pattern that names no failure of the effect fails to compile.

## Simulate providers

- `limited(limit)` from `@envoyos/testing/Fixtures` meters a provider. Wrap each call in `model.call(effect)`. Each attempt uses one unit, failed calls included. Past the limit, calls fail with `QuotaExceeded`. `model.outage(true)` makes calls fail with `Unavailable`. Read the count with `model.remaining`.
- `provider(contract, handlers)` from the same module fakes another installed app from the contract that `envoyos app contract` generated. It answers like Core: a failing handler ends the run `failed`, and an unknown provider answers `Missing`. For several providers, use `simulate` from `@envoyos/sdk/Contracts`.

## Test an installed app without Core

`@envoyos/testing/Installed` covers apps that run on their own host:

- `session({ installation, operations, data })` builds the value routes read as `InstalledSession` from `@envoyos/runtime/Installed`. Provide it with `Layer.succeed(InstalledSession, yield* session(...))`. `check` allows exactly the granted operations. `invoke` passes granted calls to `data`. It fails with a `SchemaError` when an id is not a UUID.
- `issuer(options)` is an `HttpClient` that answers `installed()` the way Core does, with decisions signed under the credential's proof key. Provide it with the matching `ENVOYOS_*` settings.

## Entry points

- `@envoyos/testing/Access`: `grantUntil`.
- `@envoyos/testing/Fixtures`: `fixtures`, `limited` and `provider`.
- `@envoyos/testing/Failures`: `expectFailure`, `FailureMismatch` and the `FailurePattern` type.
- `@envoyos/testing/Installed`: `session`, `issuer` and the `Grantee`, `DataCall` and `DataHandler` types.

## Stability

Every export is `@stability unstable` during the beta. Breaking changes can land in any beta release.
