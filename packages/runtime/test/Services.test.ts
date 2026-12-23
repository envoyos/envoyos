import { assert, it } from "@effect/vitest"
import { Connections } from "@envoyos/sdk/Connections"
import { InstallationId, PrincipalId } from "@envoyos/sdk/Identifiers"
import { Intelligence } from "@envoyos/sdk/Intelligence"
import { expectFailure } from "@envoyos/testing/Failures"
import { Effect, type Schema, Stream } from "effect"
import { randomUUID } from "node:crypto"

import { InstalledSession } from "../src/Installed.ts"
import { services } from "../src/Services.ts"

const constraint = { id: randomUUID(), kind: "spend", period: "day", resetsAt: 1_800_000_000_000 } as const

const session = (frames: ReadonlyArray<Schema.Json>, value: Schema.Json = null) =>
  InstalledSession.of({
    installation: InstallationId.make(randomUUID()),
    actor: { id: PrincipalId.make(randomUUID()), kind: "owner", fresh: false },
    csrf: "",
    revision: 1,
    name: "Journal",
    check: () => Effect.die("unused"),
    invoke: () => Effect.succeed(value),
    stream: () => Stream.fromIterable(frames)
  })

const prompt = { role: "writer", key: "draft-1", input: "Write a line", privacy: "private" } as const

it.effect("fails a stream that ends with a failed chunk with the budget and its constraint", () =>
  Effect.gen(function*() {
    const intelligence = yield* Intelligence
    const error = yield* intelligence.stream(prompt).pipe(
      Stream.runDrain,
      expectFailure({ _tag: "ServiceError", reason: "Budget" })
    )

    assert.deepStrictEqual(error.constraint, constraint)
    assert.strictEqual(error.charge, "uncharged")
  }).pipe(
    Effect.provide(services),
    Effect.provideService(
      InstalledSession,
      session([
        { type: "started", id: randomUUID(), profile: "writer" },
        { type: "failed", reason: "Budget", charge: "uncharged", constraint }
      ])
    )
  ))

it.effect("fails a call answered with a failure frame with its reason", () =>
  Effect.gen(function*() {
    const intelligence = yield* Intelligence
    const error = yield* intelligence.generate(prompt).pipe(expectFailure({ _tag: "ServiceError", reason: "Budget" }))

    assert.deepStrictEqual(error.constraint, constraint)
  }).pipe(
    Effect.provide(services),
    Effect.provideService(InstalledSession, session([], { failure: "Budget", charge: "uncharged", constraint }))
  ))

it.effect("keeps the provider's explanation of a refused call", () =>
  Effect.gen(function*() {
    const intelligence = yield* Intelligence
    const error = yield* intelligence.generate(prompt).pipe(expectFailure({ _tag: "ServiceError", reason: "Invalid" }))

    assert.strictEqual(error.detail, "model_not_found: The model does not exist.")
  }).pipe(
    Effect.provide(services),
    Effect.provideService(
      InstalledSession,
      session([], { failure: "Invalid", charge: "uncharged", detail: "model_not_found: The model does not exist." })
    )
  ))

it.effect("reads a failure reason outside the service's subset as unavailable", () =>
  Effect.gen(function*() {
    const connections = yield* Connections

    yield* connections.list.pipe(expectFailure({ _tag: "ServiceError", reason: "Unavailable" }))
  }).pipe(
    Effect.provide(services),
    Effect.provideService(InstalledSession, session([], { failure: "Budget", charge: "uncharged" }))
  ))
