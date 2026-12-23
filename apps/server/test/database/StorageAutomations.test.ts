import { NodeServices } from "@effect/platform-node"
import { assert, layer } from "@effect/vitest"
import { installations } from "@envoyos/applications/Schema"
import { sha256Base64Url, sha256Hex } from "@envoyos/crypto/Digest"
import { outbox, rules } from "@envoyos/events/Schema"
import { RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { allowedTool } from "@envoyos/mcp/Installed"
import * as Inbox from "@envoyos/notifications/Inbox"
import { InstallationId, ObjectId } from "@envoyos/sdk/Identifiers"
import { Command, make } from "@envoyos/sdk/Jobs"
import { processingJobs } from "@envoyos/storage/uploads/Schema"
import { expectFailure } from "@envoyos/testing/Failures"
import { exchange } from "@envoyos/workflows/Leases"
import { eq } from "drizzle-orm"
import { Clock, Effect, Layer, Schema } from "effect"
import { FetchHttpClient, HttpServerRequest } from "effect/http"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"
import { createServer } from "node:http"
import sharp from "sharp"

import { tick } from "../../src/modules/events/Automations.ts"
import { change, overview } from "../../src/modules/events/Rules.ts"
import { storageOperation } from "../../src/modules/storage/Installed.ts"
import { context } from "../../src/platform/http/Request.ts"
import { installedContext } from "../fixtures/Installation.ts"
import { freshOwner } from "../fixtures/Owner.ts"
import { asRequest } from "../fixtures/Request.ts"
import { configured } from "../fixtures/ServerServices.ts"
import { Postgres } from "../setup/Postgres.ts"

const processors = Effect.gen(function*() {
  const calls: Array<string> = []
  const traces: Array<string | undefined> = []
  const token = randomUUID()
  const server = createServer((request, response) => {
    request.resume()
    const path = request.url ?? ""
    calls.push(path)
    traces.push(request.headersDistinct.traceparent?.[0]?.split("-")[1])
    if (path === "/scan" && request.headers.authorization === "Bearer " + token) {
      response.end(JSON.stringify({ clean: true }))
    } else if (path === "/v1/images:annotate" && request.headers["x-goog-api-key"] === token) {
      response.end(JSON.stringify({ responses: [{ fullTextAnnotation: { text: "receipt" } }] }))
    } else response.writeHead(403).end()
  })
  yield* Effect.acquireRelease(
    Effect.callback<void>((resume) => {
      server.listen(0, "127.0.0.1", () => resume(Effect.void))
    }),
    () =>
      Effect.sync(() => {
        server.closeAllConnections()
        server.close()
      })
  )
  const address = server.address()
  if (!address || typeof address === "string") return yield* Effect.die("No processing receiver port")
  const origin = "http://127.0.0.1:" + address.port
  const forward: typeof fetch = (url, init) => fetch(origin + new URL(String(url)).pathname, init)
  const settings = configured({
    SCAN_PROVIDER: "managed",
    PROCESSING_URL: origin,
    PROCESSING_TOKEN: token,
    OCR_PROVIDER: "google",
    GOOGLE_VISION_KEY: token
  })
  return {
    calls,
    traces,
    step: tick.pipe(Effect.provide(settings), Effect.provideService(FetchHttpClient.Fetch, forward))
  }
})

// Seeds a fresh owner, a storage source and a Journal installation with one job, and saves no rule yet. `save` stores
// a rule that scans and OCRs JPEG uploads, waits one minute for approval, records the text in Journal and notifies.
const receipts = Effect.gen(function*() {
  yield* freshOwner
  const { calls, traces, step } = yield* processors
  const { db, actor, installation, invoke } = yield* installedContext

  // Each step runs the due executions of every owner, and a processing step calls the receiver this case counts.
  yield* db.update(rules).set({ paused: true })

  const journal = InstallationId.make(randomUUID())
  const slug = "journal-" + journal.slice(0, 8)
  const worker = randomUUID()
  const token = randomUUID()
  const grants = ["jobs.run"]
  const job = make({
    name: "receipt.record",
    version: 1,
    timeout: 300000,
    attempts: 2,
    concurrency: 1,
    input: Schema.Struct({ text: Schema.String, name: Schema.String }),
    output: Schema.Struct({ id: Schema.String })
  })

  yield* db.insert(installations).values({
    ...installation,
    id: journal,
    slug,
    origin: "https://" + slug + ".os.localhost",
    grants,
    digest: randomUUID(),
    credential: sha256Base64Url(token),
    release: {
      ...installation.release,
      manifest: {
        format: 1,
        id: "journal",
        name: "Journal",
        description: "Journal",
        version: "1.0.0",
        profile: "background",
        capabilities: { required: grants, optional: [] },
        jobs: [job],
        provides: [{
          name: "record_receipt",
          version: 1,
          job: job.name,
          title: "Record receipt",
          description: "Records a receipt's text.",
          risk: "write",
          audiences: ["automations"]
        }]
      }
    }
  })

  const poll = Effect.fnUntraced(function*(wire: typeof Command.Encoded["operation"]) {
    const operation = yield* Schema.decodeUnknownEffect(Command.fields.operation)(wire).pipe(Effect.orDie)
    const now = yield* Clock.currentTimeMillis

    return yield* db.transaction((tx) =>
      exchange(token, {
        protocol: 1,
        installation: journal,
        application: slug,
        release: "1.0.0",
        worker,
        operation
      }, allowedTool).pipe(
        asRequest({ tx, actor: undefined, origin: "local", traceId: randomUUID(), now, apps: [] })
      )
    )
  })

  const definition = {
    name: "Transcribe receipts",
    source: installation.slug,
    topic: "storage.object.created",
    version: 1,
    daily: 10,
    maxCost: 0,
    filter: { field: "event.mediaType", equals: "image/jpeg" },
    steps: [
      { _tag: "scan", id: "scan", collection: "entry", consent: true },
      { _tag: "approval", id: "approve", minutes: 1 },
      { _tag: "ocr", id: "extract", collection: "entry", consent: true },
      {
        _tag: "operation",
        id: "record",
        app: slug,
        operation: "record_receipt",
        version: 1,
        mapping: { text: "extract.text", name: "event.name" }
      },
      { _tag: "notify", id: "notify", title: "Receipt recorded" }
    ]
  } as const

  const save = change(actor.id, { _tag: "save", definition, revision: 0 })

  return { db, actor, installation, invoke, calls, traces, step, poll, definition, save }
})

const image = Effect.promise(() =>
  sharp({ create: { width: 80, height: 50, channels: 3, background: "red" } }).jpeg().toBuffer()
)

const uploaded = Schema.decodeUnknownEffect(Schema.Struct({ id: Schema.String }))

const published = Schema.decodeUnknownEffect(Schema.Struct({ id: ObjectId }))

// Saves the rule, publishes a receipt as the owner in the browser, scans it and approves the held execution. Returns
// the execution state, the processing jobs of the receipt and the trace of the publish request.
const approved = Effect.gen(function*() {
  const scenario = yield* receipts
  const { db, actor, installation, invoke, step, save } = scenario
  const receipt = yield* image

  yield* save

  const upload = yield* uploaded(
    yield* invoke("objects.reserve", {
      key: randomUUID(),
      bytes: receipt.length,
      sha256: sha256Hex(receipt),
      name: "receipt.jpg",
      mediaType: "image/jpeg"
    })
  )
  yield* invoke("objects.write", { id: upload.id, body: receipt.toString("base64") })

  const request = HttpServerRequest.fromWeb(new Request("https://api.os.localhost/installed", { method: "POST" }))
  const { file, trace } = yield* Effect.gen(function*() {
    const { value, trace } = yield* db.transaction((tx) =>
      Effect.gen(function*() {
        const inRequest = yield* context(tx, request, [])

        return yield* inRequest(
          Effect.gen(function*() {
            const value = yield* storageOperation(installation, "storage.objects.publish", "entry", {
              id: upload.id,
              consent: false
            })

            return { value, trace: (yield* RequestContext).traceId }
          }),
          actor
        )
      })
    )

    return { file: yield* published(Effect.isEffect(value) ? yield* value : value), trace }
  }).pipe(Effect.withSpan("Browser.publish"))

  const [event] = yield* db.select({ id: outbox.id }).from(outbox).where(eq(outbox.resourceId, file.id))
  const state = overview(actor.id).pipe(
    Effect.map(({ recent }) => recent.find((run) => run.event === event.id)!)
  )
  const jobs = db.select().from(processingJobs).where(eq(processingJobs.objectId, file.id))

  // The outbox trigger uses PostgreSQL time while the worker uses TestClock.
  yield* TestClock.setTime(Math.max(yield* Clock.currentTimeMillis, (yield* state).due))
  yield* step
  const scanned = yield* jobs
  yield* step
  const held = yield* state
  yield* change(actor.id, { _tag: "decide", id: held.id, approve: true, step: 1 })

  return { ...scenario, jobs, state, trace, scanned, held }
})

// Runs OCR on the approved receipt and dispatches the Journal job.
const dispatched = Effect.gen(function*() {
  const scenario = yield* approved

  yield* scenario.step
  yield* scenario.step

  return scenario
})

const inWorkspace = Effect.fnUntraced(function*<A, E, R>(test: Effect.Effect<A, E, R>) {
  const { runtime } = yield* Postgres

  // Event times come from the database's clock, so the test clock starts at the live clock. Set it before the pool
  // starts: moving it later would fire the pool's own timers.
  yield* TestClock.setTime(yield* TestClock.withLive(Clock.currentTimeMillis))

  return yield* test.pipe(
    Effect.provide([runtime, Credentials.optionalLayer.pipe(Layer.provide(FetchHttpClient.layer))]),
    Effect.provide(NodeServices.layer)
  )
})

layer(Postgres.storage, { timeout: "90 seconds" })("Storage automations", (it) => {
  it.effect("rejects OCR of a collection the rule did not scan", () =>
    inWorkspace(Effect.gen(function*() {
      const { actor, definition } = yield* receipts

      yield* change(actor.id, {
        _tag: "preview",
        definition: {
          ...definition,
          steps: [definition.steps[0], { ...definition.steps[2], collection: "draft" }]
        }
      }).pipe(expectFailure({ _tag: "EventError", reason: "Invalid" }))
    })))

  it.effect("forbids a processing rule whose source cannot write objects", () =>
    inWorkspace(Effect.gen(function*() {
      const { db, actor, installation, definition } = yield* receipts

      yield* db.update(installations).set({
        grants: installation.grants.filter((grant) => grant !== "storage.objects.write")
      }).where(eq(installations.id, installation.id))

      yield* change(actor.id, { _tag: "preview", definition }).pipe(expectFailure({ _tag: "Forbidden" }))
    })))

  it.effect("scans a published receipt before holding it for approval", () =>
    inWorkspace(Effect.gen(function*() {
      const { scanned, held, calls } = yield* approved

      assert.containsSubset(scanned, [{ kind: "scan", state: "completed" }])
      assert.equal(held.state, "approval")
      assert.deepEqual(calls, ["/scan"])
    })))

  it.effect("expires an approval the dispatcher reaches after its window without running OCR", () =>
    inWorkspace(Effect.gen(function*() {
      const { state, jobs, calls, step } = yield* approved

      yield* TestClock.adjust("61 seconds")
      yield* step

      assert.equal((yield* state).state, "expired")
      assert.lengthOf(yield* jobs, 1)
      assert.deepEqual(calls, ["/scan"])
    })))

  it.effect("runs OCR after approval and stores the text as an object", () =>
    inWorkspace(Effect.gen(function*() {
      const { state, jobs, step, invoke } = yield* approved

      yield* step

      assert.equal((yield* state).step, 3)
      const ocr = (yield* jobs).find((job) => job.kind === "ocr")
      assert.equal(ocr?.state, "completed")
      assert.containsSubset(yield* invoke("objects.read", { id: ocr!.output! }), {
        body: Buffer.from("receipt").toString("base64")
      })
    })))

  it.effect("hands Journal the mapped OCR text under the publish request's trace", () =>
    inWorkspace(Effect.gen(function*() {
      const { state, trace, traces, calls, poll } = yield* dispatched

      assert.equal((yield* state).state, "waiting")
      const claim = yield* poll({ _tag: "Claim" })
      if (!claim || claim === true) return assert.fail("Expected a Journal assignment")

      assert.equal(claim.traceId, trace)
      assert.deepEqual(claim.input, { text: "receipt", name: "receipt.jpg" })
      assert.deepEqual(traces, [trace, trace])
      assert.deepEqual(calls, ["/scan", "/v1/images:annotate"])
    })))

  it.effect("refuses a Journal completion for another generation", () =>
    inWorkspace(Effect.gen(function*() {
      const { poll } = yield* dispatched
      const claim = yield* poll({ _tag: "Claim" })
      if (!claim || claim === true) return assert.fail("Expected a Journal assignment")

      yield* poll({ _tag: "Complete", id: claim.id, generation: claim.generation + 1, output: { id: randomUUID() } })
        .pipe(expectFailure({ _tag: "JobError", reason: "Conflict" }))
    })))

  it.effect("notifies only after the Journal job completes", () =>
    inWorkspace(Effect.gen(function*() {
      const { actor, state, step, poll } = yield* dispatched
      const claim = yield* poll({ _tag: "Claim" })
      if (!claim || claim === true) return assert.fail("Expected a Journal assignment")
      const titles = Inbox.list(actor.id, {}).pipe(Effect.map((items) => items.map((item) => item.content.title)))
      assert.notInclude(yield* titles, "Receipt recorded")

      assert.strictEqual(
        yield* poll({ _tag: "Complete", id: claim.id, generation: claim.generation, output: { id: randomUUID() } }),
        true
      )
      yield* TestClock.adjust("4 seconds")
      yield* step
      yield* step

      assert.equal((yield* state).state, "completed")
      assert.include(yield* titles, "Receipt recorded")
    })))

  // The approval window bounds when the approved step may start, not when its job finishes.
  it.effect("hands over a dispatched Journal job after its approval window passes", () =>
    inWorkspace(Effect.gen(function*() {
      const { poll } = yield* dispatched

      yield* TestClock.adjust("61 seconds")
      const claim = yield* poll({ _tag: "Claim" })
      assert.isObject(claim)
    })))
})
