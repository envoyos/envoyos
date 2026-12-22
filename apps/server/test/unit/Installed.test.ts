/**
 * Tests protocol version negotiation for installed app exchanges.
 */
import { assert, it } from "@effect/vitest"
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Exchange } from "@envoyos/sdk/Installation"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect } from "effect"
import { randomUUID } from "node:crypto"

import { readVersioned } from "../../src/modules/identity/Installed.ts"

const session = {
  _tag: "Authorize" as const,
  installation: InstallationId.make(randomUUID()),
  application: "journal",
  issuer: "https://api.example.org",
  origin: "https://journal.example.org",
  token: "a".repeat(43)
}

it.effect("answers an exchange on another protocol version with the supported versions", () =>
  Effect.gen(function*() {
    assert.deepStrictEqual(yield* readVersioned(Exchange)({ ...session, protocol: 2 }), {
      _tag: "Unsupported",
      supported: [1]
    })
    assert.deepStrictEqual(yield* readVersioned(Exchange)({ ...session, protocol: 1 }), { ...session, protocol: 1 })
  }))

it.effect("rejects the removed Session and Check exchanges", () =>
  Effect.gen(function*() {
    const removed = { ...session, protocol: 1, operation: "entries.read", resource: "entry" }

    yield* readVersioned(Exchange)({ ...removed, _tag: "Session" }).pipe(expectFailure({ _tag: "SchemaError" }))
    yield* readVersioned(Exchange)({ ...removed, _tag: "Check" }).pipe(expectFailure({ _tag: "SchemaError" }))
  }))
