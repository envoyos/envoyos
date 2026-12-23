/**
 * Tests the host agent request queue, host liveness and the one-time recovery kit download.
 */
import { NodeServices } from "@effect/platform-node"
import * as NodeHttpPlatform from "@effect/platform-node/NodeHttpPlatform"
import { assert, it } from "@effect/vitest"
import { unseal } from "@envoyos/applications/Envelope"
import { secretHex } from "@envoyos/crypto/Random"
import { type Actor, CurrentActor } from "@envoyos/identity/Contract"
import { Ticket } from "@envoyos/protocol/Agent"
import { GuestId, InstallationId, OwnerId } from "@envoyos/sdk/Identifiers"
import { expectFailure } from "@envoyos/testing/Failures"
import { Clock, Effect, FileSystem, Layer, Option, Schema, Stream } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { HostDirectories } from "../../src/config/HostDirectories.ts"
import { queue, readHostStatus, reviewConfiguration } from "../../src/modules/system/Agent.ts"
import { downloadKit } from "../../src/modules/system/KitDownload.ts"

const agent = (root: string) => Layer.succeed(HostDirectories, { agent: Option.some(root), control: Option.none() })

it.effect("queues only a fresh owner's request and refuses replacement or tampering", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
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
        providers: { revision: 2, telegram: "environment", axiom: "environment", r2: "environment" },
        history: []
      })
    )
    const request = {
      action: "configure",
      slug: "test",
      id: InstallationId.make(randomUUID()),
      revision: 1,
      settings: { TEST_KEY: "private-value" }
    } as const
    const owner = OwnerId.make(randomUUID())
    const submit = (fresh: boolean) =>
      queue(request).pipe(
        Effect.provideService(CurrentActor, { kind: "owner", id: owner, fresh }),
        Effect.provide(agent(root))
      )
    yield* submit(false).pipe(expectFailure({ _tag: "Conflict" }))
    const { id } = yield* submit(true)
    yield* submit(true).pipe(expectFailure({ _tag: "Conflict" }))
    const envelope = yield* fs.readFileString(root + "/in/request")
    assert.notInclude(envelope, "private-value")
    const ticket = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Ticket))(unseal(key, envelope))
    assert.strictEqual(ticket.id, id)
    assert.deepStrictEqual(ticket.request, request)

    yield* fs.remove(root + "/in/request")
    yield* Effect.gen(function*() {
      const ownerActor = { kind: "owner", id: owner, fresh: true } as const
      const as = (actor: Actor | undefined) => Effect.provideService(CurrentActor, actor)
      const marker = secretHex()
      const edit = {
        action: "provider",
        revision: 2,
        provider: "telegram",
        mode: "apply",
        fields: { token: marker }
      } as const

      const proposal = yield* reviewConfiguration(edit)
      assert.notInclude(JSON.stringify(proposal), marker)

      const change = { action: "configuration", edit, operation: randomUUID(), approveRestart: true } as const
      yield* queue({ ...change, approveRestart: false }).pipe(as(ownerActor), expectFailure({ _tag: "Conflict" }))
      yield* queue({ ...change, edit: { ...edit, revision: 1 } }).pipe(
        as(ownerActor),
        expectFailure({ _tag: "Conflict" })
      )
      yield* queue(change).pipe(as({ ...ownerActor, fresh: false }), expectFailure({ _tag: "Conflict" }))
      yield* queue(change).pipe(
        as({ ...ownerActor, kind: "guest", id: GuestId.make(ownerActor.id) }),
        expectFailure({ _tag: "Conflict" })
      )
      yield* queue(change).pipe(as(undefined), expectFailure({ _tag: "Conflict" }))
      assert.strictEqual((yield* queue(change).pipe(as(ownerActor))).id, change.operation)
      assert.notInclude(yield* fs.readFileString(root + "/in/request"), marker)

      const status = JSON.parse(yield* fs.readFileString(root + "/out/status.json"))
      yield* fs.writeFileString(root + "/out/status.json", JSON.stringify({ ...status, at: status.at - 91000 }))
      yield* reviewConfiguration(edit).pipe(expectFailure({ _tag: "Conflict" }))
    }).pipe(Effect.provide(agent(root)))
    assert.throws(() => unseal(key, envelope.slice(0, 30) + (envelope[30] === "a" ? "b" : "a") + envelope.slice(31)))
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("reports the host offline after 90 seconds without a status write, by the server clock", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    yield* fs.makeDirectory(root + "/out")
    yield* TestClock.setTime(1_000_000)
    const write = (at: number) =>
      fs.writeFileString(
        root + "/out/status.json",
        JSON.stringify({ at, domain: "test.example", managed: [], catalog: [], capacity: 1, review: null, history: [] })
      )

    yield* write(1_000_000 - 120_000)
    const stale = yield* readHostStatus.pipe(Effect.provide(agent(root)))

    yield* write(1_000_000 - 2_000)
    const fresh = yield* readHostStatus.pipe(Effect.provide(agent(root)))

    assert.deepStrictEqual([stale?.offline, stale?.checkedAt], [true, 1_000_000])
    assert.strictEqual(fresh?.offline, false)
  }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)))

it.effect("reports a recovery kit as claimed after its one complete download", () =>
  Effect.gen(function*() {
    const fs = yield* FileSystem.FileSystem
    const root = yield* fs.makeTempDirectoryScoped()
    yield* fs.makeDirectory(root + "/out")
    yield* fs.makeDirectory(root + "/in")
    const owner = OwnerId.make(randomUUID())
    const id = randomUUID()
    yield* fs.writeFileString(root + "/out/kit-" + id, "sealed kit")
    yield* fs.writeFileString(
      root + "/out/status.json",
      JSON.stringify({
        at: 0,
        domain: "test.example",
        managed: [],
        catalog: [],
        capacity: 1,
        review: null,
        history: [{ id, owner, at: 0, action: "kit", message: "Kit ready", phase: "complete" }]
      })
    )
    const claimed = readHostStatus.pipe(
      Effect.map((status) => status?.history.map((receipt) => receipt.claimed)),
      Effect.provide(agent(root))
    )

    const download = downloadKit(id).pipe(
      Effect.provideService(CurrentActor, { kind: "owner", id: owner, fresh: true }),
      Effect.provide(agent(root)),
      Effect.flatMap(({ body }) =>
        body._tag === "Stream" ? Effect.succeed(Stream.orDie(body.stream)) : Effect.die("Not a stream")
      )
    )

    const before = yield* claimed
    // A connection that drops mid-transfer leaves the kit for another try.
    yield* download.pipe(
      Effect.flatMap(Stream.runForEach(() => Effect.fail("dropped" as const))),
      expectFailure("dropped")
    )
    const dropped = yield* claimed
    const bytes = yield* download.pipe(Effect.flatMap(Stream.runCollect))
    const after = yield* claimed

    assert.deepStrictEqual(before, [false])
    assert.deepStrictEqual(dropped, [false])
    assert.strictEqual(Buffer.concat(bytes).toString(), "sealed kit")
    assert.deepStrictEqual(after, [true])
    yield* download.pipe(expectFailure({ _tag: "Conflict" }))
  }).pipe(Effect.scoped, Effect.provide([NodeServices.layer, NodeHttpPlatform.layer])))
