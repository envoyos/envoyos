import { assert, it } from "@effect/vitest"
import { AccessDenied } from "@envoyos/sdk/Access"
import { client, type Contract } from "@envoyos/sdk/Contracts"
import { Conflict, Missing } from "@envoyos/sdk/Errors"
import { InstallationId, PrincipalId, RunId } from "@envoyos/sdk/Identifiers"
import { Command, make as job } from "@envoyos/sdk/Jobs"
import { expectFailure } from "@envoyos/testing/Failures"
import { provider } from "@envoyos/testing/Fixtures"
import { ConfigProvider, Deferred, Effect, Fiber, Layer, Schema } from "effect"
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import * as Apps from "../src/Apps.ts"
import { InstalledSession, IssuerUnavailable, type Refusal } from "../src/Installed.ts"
import * as Worker from "../src/Worker.ts"

interface Sent {
  readonly operation: string
  readonly resource: string
  readonly payload: Schema.Json
}

const session = (
  answer: (sent: Sent) => Effect.Effect<Schema.Json, AccessDenied | IssuerUnavailable | Refusal>,
  sent: Array<Sent> = []
) =>
  InstalledSession.of({
    installation: InstallationId.make(randomUUID()),
    actor: { id: PrincipalId.make(randomUUID()), kind: "owner", fresh: false },
    csrf: "",
    revision: 1,
    name: "Tide",
    check: () => Effect.die("unused"),
    invoke: (operation, resource, payload) => {
      sent.push({ operation, resource, payload })
      return answer({ operation, resource, payload })
    }
  })

const run = RunId.make(randomUUID())

it.effect("sends the provider, operation and version as the resource of an `apps.call` request", () => {
  const sent: Array<Sent> = []

  return Effect.gen(function*() {
    yield* Apps.call("notes", "create_note", 3, { title: "Plan" }, { key: "plan-1" })

    assert.deepStrictEqual(sent, [{
      operation: "apps.call",
      resource: "notes/create_note@3",
      payload: { action: "call", key: "plan-1", input: { title: "Plan" } }
    }])
  }).pipe(
    Effect.provideService(InstalledSession, session(() => Effect.succeed({ run, status: "running" }), sent))
  )
})

it.effect("caps the wait Core holds a call open to 25 seconds", () => {
  const sent: Array<Sent> = []

  return Effect.gen(function*() {
    yield* Apps.call("notes", "create_note", 3, {}, { key: "long", waitMs: 60_000 })
    yield* Apps.call("notes", "create_note", 3, {}, { key: "short", waitMs: 2_000 })

    assert.deepStrictEqual(sent.map(({ payload }) => payload), [
      { action: "call", key: "long", input: {}, waitMs: 25_000 },
      { action: "call", key: "short", input: {}, waitMs: 2_000 }
    ])
  }).pipe(
    Effect.provideService(InstalledSession, session(() => Effect.succeed({ run, status: "running" }), sent))
  )
})

it.effect("polls a running call with `inspect` until it returns the decoded output", () => {
  const sent: Array<Sent> = []
  const output = Schema.Struct({ id: Schema.String })

  return Effect.gen(function*() {
    const started = yield* Apps.call("notes", "create_note", 3, { title: "Plan" }, { key: "plan-1", output })

    assert.strictEqual(started.status, "running")
    assert.isUndefined(started.output)

    const finished = yield* Apps.inspect(started, output)

    assert.deepStrictEqual(finished, {
      provider: "notes",
      name: "create_note",
      version: 3,
      run,
      status: "succeeded",
      output: { id: "note-1" }
    })
    assert.deepStrictEqual(sent[1], {
      operation: "apps.call",
      resource: "notes/create_note@3",
      payload: { action: "inspect", run }
    })
  }).pipe(
    Effect.provideService(
      InstalledSession,
      session(
        ({ payload }) =>
          Effect.succeed(
            Schema.is(Schema.Struct({ action: Schema.Literal("inspect") }))(payload)
              ? { run, status: "succeeded", output: { id: "note-1" } }
              : { run, status: "running" }
          ),
        sent
      )
    )
  )
})

it.effect("fails with `Malformed` when the output does not match the caller's schema", () =>
  Apps.call("notes", "create_note", 3, {}, { key: "plan-1", output: Schema.Struct({ id: Schema.String }) }).pipe(
    expectFailure({ _tag: "ServiceError", reason: "Malformed" }),
    Effect.provideService(
      InstalledSession,
      session(() => Effect.succeed({ run, status: "succeeded", output: { id: 1 } }))
    )
  ))

it.effect("maps Core's refusals to the service reasons a caller can handle", () =>
  Effect.gen(function*() {
    const answers: ReadonlyArray<
      readonly [Effect.Effect<Schema.Json, AccessDenied | IssuerUnavailable | Refusal>, string]
    > = [
      [Effect.succeed({ failure: "Denied" }), "Denied"],
      [Effect.succeed({ failure: "Missing" }), "Missing"],
      [Effect.succeed({ failure: "Conflict" }), "Conflict"],
      [Effect.succeed({ failure: "Limited" }), "Limited"],
      [Effect.succeed({ failure: "Unavailable" }), "Unavailable"],
      [Effect.succeed({ failure: "Budget" }), "Unavailable"],
      [Effect.fail(new AccessDenied()), "Denied"],
      [Effect.fail(new Missing()), "Missing"],
      [Effect.fail(new Conflict()), "Conflict"],
      [Effect.fail(new IssuerUnavailable()), "Unavailable"]
    ]

    const reasons = yield* Effect.forEach(
      answers,
      ([answer]) =>
        Apps.cancel({ provider: "notes", name: "create_note", version: 3, run }).pipe(
          Effect.map(({ status }) => status as string),
          Effect.catchTag("ServiceError", (error) => Effect.succeed(error.reason)),
          Effect.provideService(InstalledSession, session(() => answer))
        )
    )

    assert.deepStrictEqual(reasons, answers.map(([, reason]) => reason))
  }))

it.effect("refuses `apps.call` from a worker job that does not declare it, without asking Core", () =>
  Effect.gen(function*() {
    const installation = randomUUID()
    const [declared, undeclared] = [randomUUID(), randomUUID()]
    const settled = yield* Deferred.make<void>()
    const services: Array<string> = []
    const outcomes: Array<unknown> = []
    let settlements = 0
    let claims = 0
    const contract = { timeout: 60000, attempts: 1, concurrency: 2, input: Schema.String, output: Schema.String }
    const linked = job({ ...contract, name: "notes.link", version: 1, capabilities: ["apps.call"] })
    const plain = job({ ...contract, name: "notes.plain", version: 1 })
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpRouter.add(
        "POST",
        "/installed/worker",
        Effect.gen(function*() {
          const { operation } = yield* HttpServerRequest.schemaBodyJson(Command)

          if (operation._tag === "Claim") {
            if (claims++ > 0) {
              yield* Deferred.await(settled)
              return HttpServerResponse.empty({ status: 403 })
            }

            return HttpServerResponse.jsonUnsafe({
              generation: 1,
              assignments: [[declared, linked.name], [undeclared, plain.name]].map(([id, name]) => ({
                id,
                owner: randomUUID(),
                installation,
                installationRevision: 1,
                restoreGeneration: 1,
                traceId: null,
                parentSpanId: null,
                job: name,
                version: 1,
                generation: 1,
                input: "Plan",
                deadline: 600000
              }))
            })
          }
          if (operation._tag === "Service") {
            services.push(operation.capability + ":" + (operation.id === declared ? "declared" : "undeclared"))
            return HttpServerResponse.jsonUnsafe({ value: { run, status: "succeeded", output: { id: "note-1" } } })
          }
          if (operation._tag === "Complete" || operation._tag === "Fail") {
            if (++settlements === 2) yield* Deferred.succeed(settled, undefined)
          }

          return HttpServerResponse.jsonUnsafe(true)
        }).pipe(Effect.orDie)
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    const worker = yield* Worker.run({
      id: "tide",
      version: "1.0.0",
      format: 1,
      profile: "background",
      name: "Tide",
      description: "Test",
      jobs: [linked, plain],
      capabilities: { required: ["jobs.run", "apps.call"], optional: [] }
    }, {
      [linked.name]: (assignment) =>
        Worker.call(assignment, "notes", "create_note", 3, {}, { key: "plan-1" }).pipe(
          Effect.tap((result) => Effect.sync(() => outcomes.push(result.output))),
          Effect.as("linked")
        ),
      [plain.name]: (assignment) =>
        Effect.gen(function*() {
          const leased = yield* Worker.call(assignment, "notes", "create_note", 3, {}, { key: "plan-1" }).pipe(
            Effect.map(({ status }) => status as string),
            Effect.catch((error) => Effect.succeed(error.reason))
          )
          const session = yield* Apps.call("notes", "create_note", 3, {}, { key: "plan-1" }).pipe(
            Effect.map(({ status }) => status as string),
            Effect.catch((error) => Effect.succeed(error.reason))
          )
          outcomes.push(leased, session)

          return "plain"
        })
    }, 2).pipe(
      Effect.provideService(FetchHttpClient.Fetch, (url, init) => handler(new Request(url, init))),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        ENVOYOS_INSTALLATION: installation,
        ENVOYOS_CREDENTIAL: randomUUID(),
        ENVOYOS_ISSUER: "https://api.example.org"
      }))),
      Effect.flip,
      Effect.forkChild
    )

    while (worker.pollUnsafe() === undefined) {
      yield* TestClock.adjust("1 second")
      yield* TestClock.withLive(Effect.sleep("1 millis"))
    }

    yield* Fiber.join(worker)
    assert.deepStrictEqual(services, ["apps.call:declared"])
    assert.sameDeepMembers(outcomes, [{ id: "note-1" }, "Denied", "Denied"])
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("serves `Apps` from a fake provider in unit tests, typed by the provider's contract", () => {
  const Notes = {
    app: "notes",
    operations: {
      create_note: {
        v1: {
          name: "create_note",
          version: 1,
          risk: "write",
          digest: "a".repeat(64),
          input: Schema.Struct({ title: Schema.String }),
          output: Schema.Struct({ id: Schema.String })
        }
      }
    }
  } as const satisfies Contract

  return Effect.gen(function*() {
    const notes = client(Notes, yield* Apps.Apps)
    const created = yield* notes.create_note.v1.call({ title: "Plan" }, { key: "plan-1" })

    assert.deepStrictEqual([created.status, created.output], ["succeeded", { id: "note-plan" }])
  }).pipe(
    Effect.provide(Layer.effect(
      Apps.Apps,
      provider(Notes, { create_note: { v1: ({ title }) => Effect.succeed({ id: "note-" + title.toLowerCase() }) } })
    ))
  )
})
