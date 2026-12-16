import { NodeServices } from "@effect/platform-node"
import { assert, it } from "@effect/vitest"
import { unseal } from "@envoyos/applications/Envelope"
import { secretHex } from "@envoyos/crypto/Random"
import { Ticket } from "@envoyos/protocol/Agent"
import { Clock, ConfigProvider, Effect, FileSystem, Schema } from "effect"
import { randomUUID } from "node:crypto"

import { queue } from "../../src/modules/system/Agent.ts"

it.effect("queues only a fresh owner's request and refuses replacement or tampering", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    yield* fs.makeDirectory("research/scratchpad", { recursive: true })
    const root = yield* fs.makeTempDirectoryScoped({ directory: "research/scratchpad" })
    yield* fs.makeDirectory(root + "/out")
    yield* fs.makeDirectory(root + "/in")
    const key = secretHex()
    yield* fs.writeFileString(root + "/out/key", key)
    yield* fs.writeFileString(
      root + "/out/status.json",
      JSON.stringify({
        at: yield* Clock.currentTimeMillis,
        domain: "test.example",
        managed: [],
        catalog: [],
        capacity: 1,
        review: null,
        history: []
      })
    )
    const request = {
      action: "configure",
      slug: "test",
      id: randomUUID(),
      revision: 1,
      settings: { TEST_KEY: "private-value" }
    } as const
    const owner = randomUUID()
    const submit = (fresh: boolean) =>
      queue({ actor: { kind: "owner", id: owner, fresh } }, request).pipe(
        Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ OS_AGENT_DIR: root })))
      )
    yield* Effect.flip(submit(false))
    const { id } = yield* submit(true)
    yield* Effect.flip(submit(true))
    const envelope = yield* fs.readFileString(root + "/in/request")
    assert.notInclude(envelope, "private-value")
    const ticket = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Ticket))(unseal(key, envelope))
    assert.strictEqual(ticket.id, id)
    assert.deepStrictEqual(ticket.request, request)
    assert.throws(() => unseal(key, envelope.slice(0, 30) + (envelope[30] === "a" ? "b" : "a") + envelope.slice(31)))
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))
