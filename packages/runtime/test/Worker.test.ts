import { assert, it } from "@effect/vitest"
import { RunId } from "@envoyos/sdk/Identifiers"
import { Command, make } from "@envoyos/sdk/Jobs"
import { ConfigProvider, Deferred, Effect, Fiber, Queue, Schema, Stream } from "effect"
import { FetchHttpClient, HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { InstalledSession } from "../src/Installed.ts"
import { JobFailed, run, service, WorkerError } from "../src/Worker.ts"

it.effect("interrupts a lost lease and continues its trace on a new generation", () =>
  Effect.gen(function*() {
    const id = RunId.make(randomUUID())
    const installation = randomUUID()
    const credential = randomUUID()
    const binding = {
      _tag: "Data",
      allowed: true,
      installation,
      application: "notes",
      origin: "https://notes.example.org",
      issuer: "https://api.example.org"
    }
    const traceId = randomUUID().replaceAll("-", "")
    const parentSpanId = traceId.slice(0, 16)
    const started = yield* Deferred.make<void>()
    const operations: Array<string> = []
    const parents: Array<string> = []
    let interrupted = false
    let generation = 0
    const job = make({
      name: "document.create",
      version: 1,
      timeout: 60000,
      attempts: 2,
      concurrency: 1,
      input: Schema.String,
      output: Schema.String
    })
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpRouter.add(
        "POST",
        "/installed/worker",
        Effect.gen(function*() {
          const request = yield* HttpServerRequest.HttpServerRequest
          assert.strictEqual(request.headers.authorization, "Bearer " + credential)
          const { operation } = yield* HttpServerRequest.schemaBodyJson(Command)
          operations.push(operation._tag)
          if (operation._tag === "Claim") {
            if (generation === 2) return HttpServerResponse.empty({ status: 403 })
            assert.equal(operation.availability?.capacity, 1)
            return HttpServerResponse.jsonUnsafe({
              generation: 1,
              assignments: [{
                id,
                owner: randomUUID(),
                installation,
                installationRevision: 1,
                restoreGeneration: 1,
                inputDigest: "input",
                operationKey: "key",
                traceId,
                parentSpanId,
                job: job.name,
                version: 1,
                generation: ++generation,
                input: "Notes",
                deadline: 60000
              }]
            })
          }
          if (operation._tag === "Service") {
            assert.equal(request.headers.traceparent?.split("-")[1], traceId)
            assert.equal(operation.generation, 2)
            if (operation.capability === "intelligence.use") {
              if (Schema.is(Schema.Struct({ action: Schema.Literal("availability") }))(operation.payload)) {
                return HttpServerResponse.jsonUnsafe({ ...binding, value: true })
              }

              const frames = [
                { ...binding, value: "text" },
                { ...binding, application: operation.resource === "alternate" ? "other" : "notes", value: "done" }
              ]
              return HttpServerResponse.text(frames.map((frame) => JSON.stringify(frame)).join("\n"), {
                contentType: "application/x-ndjson"
              })
            }
            return HttpServerResponse.jsonUnsafe(id)
          }
          if (operation._tag === "Renew") return HttpServerResponse.empty({ status: 409 })
          assert.deepStrictEqual(operation, { _tag: "Complete", id, generation: 2, output: "Notes" })
          return HttpServerResponse.jsonUnsafe(true)
        }).pipe(Effect.orDie)
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))
    const worker = yield* run({
      id: "notes",
      version: "1.0.0",
      format: 1,
      profile: "background",
      name: "Notes",
      description: "Test",
      jobs: [job],
      database: { minimum: 3, recommended: 5, listeners: 1, workflows: 1, requiresIssuer: true },
      capabilities: { required: ["jobs.run"], optional: [] }
    }, {
      [job.name]: (assignment) => Effect.gen(function*() {
        parents.push((yield* Effect.currentSpan).traceId)
        if (assignment.generation === 1) {
          yield* Deferred.succeed(started, undefined)
          return yield* Effect.never.pipe(Effect.onInterrupt(() =>
            Effect.sync(() => {
              interrupted = true
            })
          ))
        }
        const sent = yield* service(assignment, "notifications.send", "summary.ready", { dedupe: id })
        assert.equal(sent, id)
        const session = yield* InstalledSession
        assert.isTrue(yield* session.invoke("intelligence.use", "drafting", { action: "availability" }))
        assert.equal(yield* session.invoke("notifications.preferences", "*", null), id)
        const frames = yield* Stream.runCollect(session.stream!("drafting", { action: "stream" }))
        assert.deepStrictEqual(frames, ["text", "done"])

        const invalid = yield* Stream.runDrain(session.stream!("alternate", { action: "stream" })).pipe(Effect.flip)
        assert.strictEqual(invalid._tag, "IssuerUnavailable")

        return assignment.input
      })
    }, 8).pipe(
      Effect.provideService(FetchHttpClient.Fetch, (url, init) => {
        const request = new Request(url, init)
        assert.equal(request.url, "http://" + installation + ".issuer.invalid:8081/installed/worker")
        assert.equal(request.redirect, "error")
        return handler(request)
      }),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        DATABASE_POOL_MAX: "5",
        ENVOYOS_INSTALLATION: installation,
        ENVOYOS_TRANSPORT: "private",
        ENVOYOS_CREDENTIAL: credential,
        ENVOYOS_ISSUER: binding.issuer,
        ENVOYOS_ORIGIN: binding.origin
      }))),
      Effect.flip,
      Effect.forkChild
    )
    yield* Deferred.await(started)
    yield* TestClock.adjust("12 seconds")
    assert.strictEqual((yield* Fiber.join(worker))._tag, "WorkerError")
    assert.isTrue(interrupted)
    assert.deepStrictEqual(operations, [
      "Claim",
      "Renew",
      "Claim",
      "Service",
      "Service",
      "Service",
      "Service",
      "Service",
      "Complete",
      "Claim"
    ])
    assert.deepStrictEqual(parents, [traceId, traceId])
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("isolates handler denials and defects while bounding renewal retries by the lease", () =>
  Effect.gen(function*() {
    const id = RunId.make(randomUUID())
    const installation = randomUUID()
    const credential = randomUUID()
    const renewed = yield* Deferred.make<void>()
    const operations: Array<string> = []
    const failures: Array<typeof Command.Type["operation"]> = []
    let generation = 0
    let renewals = 0
    const job = make({
      name: "document.create",
      version: 1,
      timeout: 60000,
      attempts: 2,
      concurrency: 1,
      input: Schema.String,
      output: Schema.String
    })
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpRouter.add(
        "POST",
        "/installed/worker",
        Effect.gen(function*() {
          const { operation } = yield* HttpServerRequest.schemaBodyJson(Command)
          operations.push(operation._tag)

          if (operation._tag === "Claim") {
            if (generation === 4) return HttpServerResponse.empty({ status: 403 })

            assert.equal(operation.availability?.capacity, 1)
            return HttpServerResponse.jsonUnsafe({
              generation: 1,
              assignments: [{
                id,
                owner: randomUUID(),
                installation,
                installationRevision: 1,
                restoreGeneration: 1,
                inputDigest: "input",
                operationKey: "key",
                traceId: null,
                parentSpanId: null,
                job: job.name,
                version: 1,
                generation: ++generation,
                input: "Notes",
                deadline: 600000
              }]
            })
          }
          if (operation._tag === "Renew") {
            if (++renewals !== 2) return HttpServerResponse.empty({ status: 503 })

            yield* Deferred.succeed(renewed, undefined)
            return HttpServerResponse.jsonUnsafe(true)
          }
          if (operation._tag === "Service") return HttpServerResponse.empty({ status: 403 })
          if (operation._tag === "Fail") {
            failures.push(operation)
            return HttpServerResponse.jsonUnsafe(true)
          }

          assert.deepStrictEqual(operation, { _tag: "Complete", id, generation: 2, output: "Notes" })
          return HttpServerResponse.jsonUnsafe(true)
        }).pipe(Effect.orDie)
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    const worker = yield* run({
      id: "notes",
      version: "1.0.0",
      format: 1,
      profile: "background",
      name: "Notes",
      description: "Test",
      jobs: [job],
      capabilities: { required: ["jobs.run"], optional: [] }
    }, {
      [job.name]: (assignment) => {
        if (assignment.generation === 1) return Effect.die("handler defect")
        if (assignment.generation === 2) return Deferred.await(renewed).pipe(Effect.as(assignment.input))
        if (assignment.generation === 3) return Effect.sleep("50 seconds").pipe(Effect.as("stale"))

        return service(assignment, "notifications.send", "summary.ready", {})
      }
    }, 1).pipe(
      Effect.provideService(FetchHttpClient.Fetch, (url, init) => handler(new Request(url, init))),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        ENVOYOS_INSTALLATION: installation,
        ENVOYOS_CREDENTIAL: credential,
        ENVOYOS_ISSUER: "https://api.example.org"
      }))),
      Effect.flip,
      Effect.forkChild
    )

    // Each renewal sleep starts only after the previous HTTP round trip, so advance time in small steps.
    while (worker.pollUnsafe() === undefined) {
      yield* TestClock.adjust("1 second")
      yield* TestClock.withLive(Effect.sleep("1 millis"))
    }

    assert.deepStrictEqual(yield* Fiber.join(worker), new WorkerError({ reason: "Denied" }))
    assert.deepStrictEqual(failures, [
      { _tag: "Fail", id, generation: 1, retry: true },
      { _tag: "Fail", id, generation: 4, retry: false }
    ])
    assert.deepStrictEqual(operations, [
      "Claim",
      "Fail",
      "Claim",
      "Renew",
      "Renew",
      "Complete",
      "Claim",
      "Renew",
      "Renew",
      "Renew",
      "Claim",
      "Service",
      "Fail",
      "Claim"
    ])
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("ends only the refused run and reports rejected output without stopping other slots", () =>
  Effect.gen(function*() {
    const installation = randomUUID()
    const [paused, active] = [randomUUID(), randomUUID()]
    const interrupted = yield* Deferred.make<void>()
    const completed = yield* Deferred.make<void>()
    const operations: Array<string> = []
    let claims = 0
    const job = make({
      name: "document.create",
      version: 1,
      timeout: 60000,
      attempts: 2,
      concurrency: 2,
      input: Schema.String,
      output: Schema.String
    })
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpRouter.add(
        "POST",
        "/installed/worker",
        Effect.gen(function*() {
          const { operation } = yield* HttpServerRequest.schemaBodyJson(Command)
          operations.push(
            operation._tag + ("id" in operation ? ":" + (operation.id === paused ? "paused" : "active") : "")
          )

          if (operation._tag === "Claim") {
            if (claims++ > 0) {
              assert.strictEqual(operation.availability?.observed, 1)
              yield* Deferred.await(completed)
              return HttpServerResponse.empty({ status: 403 })
            }

            assert.equal(operation.availability?.capacity, 2)
            return HttpServerResponse.jsonUnsafe({
              generation: 1,
              assignments: [paused, active].map((id) => ({
                id,
                owner: randomUUID(),
                installation,
                installationRevision: 1,
                restoreGeneration: 1,
                inputDigest: "input",
                operationKey: "key",
                traceId: null,
                parentSpanId: null,
                job: job.name,
                version: 1,
                generation: 1,
                input: "Notes",
                deadline: 600000
              }))
            })
          }
          if (operation._tag === "Renew" && operation.id === paused) return HttpServerResponse.empty({ status: 403 })
          if (operation._tag === "Complete") {
            yield* Deferred.succeed(completed, undefined)
            return HttpServerResponse.empty({ status: 422 })
          }

          return HttpServerResponse.jsonUnsafe(true)
        }).pipe(Effect.orDie)
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    const worker = yield* run({
      id: "notes",
      version: "1.0.0",
      format: 1,
      profile: "background",
      name: "Notes",
      description: "Test",
      jobs: [job],
      capabilities: { required: ["jobs.run"], optional: [] }
    }, {
      [job.name]: (assignment) =>
        assignment.id === paused
          ? Effect.never.pipe(Effect.onInterrupt(() => Deferred.succeed(interrupted, undefined)))
          : Deferred.await(interrupted).pipe(Effect.as({ malformed: true }))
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

    // Only the installation-level claim refusal stops the worker. The active run settled before it.
    assert.deepStrictEqual(yield* Fiber.join(worker), new WorkerError({ reason: "Denied" }))
    assert.includeMembers(operations, ["Renew:paused", "Complete:active"])
    assert.notInclude(operations, "Fail:paused")
    assert.notInclude(operations, "Fail:active")
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("waits through the server's claim hold and keeps the lease of the work handed out at its end", () =>
  Effect.gen(function*() {
    const installation = randomUUID()
    const id = RunId.make(randomUUID())
    const parked = yield* Deferred.make<void>()
    const chunks = yield* Queue.unbounded<string>()
    const operations: Array<string> = []
    const job = make({
      name: "document.create",
      version: 1,
      timeout: 60000,
      attempts: 2,
      concurrency: 1,
      input: Schema.String,
      output: Schema.String
    })
    const lease = {
      id,
      owner: randomUUID(),
      installation,
      installationRevision: 1,
      restoreGeneration: 1,
      traceId: null,
      parentSpanId: null,
      job: job.name,
      version: 1,
      generation: 1,
      input: "Notes",
      deadline: 600000
    }
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpRouter.add(
        "POST",
        "/installed/worker",
        Effect.gen(function*() {
          const { operation } = yield* HttpServerRequest.schemaBodyJson(Command)
          operations.push(operation._tag)

          if (operation._tag !== "Claim") return HttpServerResponse.jsonUnsafe(true)
          if (operations.length > 1) return HttpServerResponse.empty({ status: 403 })

          yield* Deferred.succeed(parked, undefined)
          return HttpServerResponse.stream(
            Stream.fromQueue(chunks).pipe(Stream.takeUntil((chunk) => chunk !== " "), Stream.encodeText),
            { contentType: "application/json", headers: { "x-envoyos-claim-hold-ms": "240000" } }
          )
        }).pipe(Effect.orDie)
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    const worker = yield* run(
      {
        id: "notes",
        version: "1.0.0",
        format: 1,
        profile: "background",
        name: "Notes",
        description: "Test",
        jobs: [job],
        capabilities: { required: ["jobs.run"], optional: [] }
      },
      { [job.name]: (assignment) => Effect.sleep("1 second").pipe(Effect.as(assignment.input)) },
      1
    ).pipe(
      Effect.provideService(FetchHttpClient.Fetch, (url, init) => handler(new Request(url, init))),
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({
        ENVOYOS_INSTALLATION: installation,
        ENVOYOS_CREDENTIAL: randomUUID(),
        ENVOYOS_ISSUER: "https://api.example.org"
      }))),
      Effect.flip,
      Effect.forkChild
    )

    // The server pulses every 20 seconds and hands out work one minute into the hold.
    yield* Deferred.await(parked)
    for (let pulse = 0; pulse < 3; pulse++) {
      yield* Queue.offer(chunks, " ")
      yield* TestClock.withLive(Effect.sleep("5 millis"))
      yield* TestClock.adjust("20 seconds")
    }
    yield* Queue.offer(chunks, " ")
    yield* Queue.offer(chunks, JSON.stringify({ generation: 1, assignments: [lease] }))

    while (worker.pollUnsafe() === undefined) {
      yield* TestClock.adjust("1 second")
      yield* TestClock.withLive(Effect.sleep("1 millis"))
    }

    assert.deepStrictEqual(yield* Fiber.join(worker), new WorkerError({ reason: "Denied" }))
    assert.deepStrictEqual(operations, ["Claim", "Complete", "Claim"])
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("backs off and claims again after a malformed claim reply", () =>
  Effect.gen(function*() {
    const installation = randomUUID()
    const operations: Array<string> = []
    const job = make({
      name: "document.create",
      version: 1,
      timeout: 60000,
      attempts: 2,
      concurrency: 1,
      input: Schema.String,
      output: Schema.String
    })
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpRouter.add(
        "POST",
        "/installed/worker",
        Effect.gen(function*() {
          const { operation } = yield* HttpServerRequest.schemaBodyJson(Command)
          operations.push(operation._tag)

          if (operations.length === 1) return HttpServerResponse.text("{\"generation\":", { status: 200 })
          if (operations.length === 2) return HttpServerResponse.jsonUnsafe({ generation: 1, assignments: [] })
          return HttpServerResponse.empty({ status: 403 })
        }).pipe(Effect.orDie)
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    const worker = yield* run(
      {
        id: "notes",
        version: "1.0.0",
        format: 1,
        profile: "background",
        name: "Notes",
        description: "Test",
        jobs: [job],
        capabilities: { required: ["jobs.run"], optional: [] }
      },
      { [job.name]: (assignment) => Effect.succeed(assignment.input) },
      1
    ).pipe(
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
      yield* TestClock.withLive(Effect.sleep("1 millis"))
      yield* TestClock.adjust("1 second")
    }

    assert.deepStrictEqual(yield* Fiber.join(worker), new WorkerError({ reason: "Denied" }))
    assert.deepStrictEqual(operations, ["Claim", "Claim", "Claim"])
  }).pipe(Effect.provide(FetchHttpClient.layer)))

it.effect("fails a run without a retry and sends the first 1 KiB of the job's reason", () =>
  Effect.gen(function*() {
    const id = RunId.make(randomUUID())
    const installation = randomUUID()
    const failures: Array<typeof Command.Type["operation"]> = []
    let claims = 0
    const job = make({
      name: "note.find",
      version: 1,
      timeout: 60000,
      attempts: 3,
      concurrency: 1,
      input: Schema.String,
      output: Schema.String
    })
    const { handler, dispose } = HttpRouter.toWebHandler(
      HttpRouter.add(
        "POST",
        "/installed/worker",
        Effect.gen(function*() {
          const { operation } = yield* HttpServerRequest.schemaBodyJson(Command)

          if (operation._tag === "Fail") failures.push(operation)
          if (operation._tag !== "Claim") return HttpServerResponse.jsonUnsafe(true)
          if (claims++ > 0) return HttpServerResponse.empty({ status: 403 })

          return HttpServerResponse.jsonUnsafe({
            generation: 1,
            assignments: [{
              id,
              owner: randomUUID(),
              installation,
              installationRevision: 1,
              restoreGeneration: 1,
              inputDigest: "input",
              operationKey: "key",
              traceId: null,
              parentSpanId: null,
              job: job.name,
              version: 1,
              generation: 1,
              input: "Plan",
              deadline: 600000
            }]
          })
        }).pipe(Effect.orDie)
      ),
      { disableLogger: true }
    )
    yield* Effect.addFinalizer(() => Effect.promise(dispose))

    // Two bytes per character, so 600 of them exceed the limit and the cut keeps 512 whole characters.
    const reason = "é".repeat(600)
    const worker = yield* run(
      {
        id: "notes",
        version: "1.0.0",
        format: 1,
        profile: "background",
        name: "Notes",
        description: "Test",
        jobs: [job],
        capabilities: { required: ["jobs.run"], optional: [] }
      },
      { [job.name]: () => Effect.fail(new JobFailed({ message: reason })) },
      1
    ).pipe(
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

    assert.deepStrictEqual(yield* Fiber.join(worker), new WorkerError({ reason: "Denied" }))
    assert.deepStrictEqual(failures, [{ _tag: "Fail", id, generation: 1, retry: false, message: "é".repeat(512) }])
  }).pipe(Effect.provide(FetchHttpClient.layer)))
