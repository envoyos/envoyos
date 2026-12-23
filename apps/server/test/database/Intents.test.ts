/**
 * Home intents: an app hands the owner an item, and the owner sends it once, within ten minutes, to one app whose
 * handler accepts it. The pick is the only consent, so it is owner-only and the run it starts stands only for it.
 */
import { assert, describe, layer } from "@effect/vitest"
import { intents } from "@envoyos/applications/Schema"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { Database } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import type { Actor } from "@envoyos/identity/Contract"
import { GuestId, type InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { Dispatched, Intent } from "@envoyos/sdk/Intents"
import { make } from "@envoyos/sdk/Jobs"
import { StoredFile } from "@envoyos/sdk/Storage"
import { expectFailure } from "@envoyos/testing/Failures"
import { runs } from "@envoyos/workflows/Schema"
import { eq } from "drizzle-orm"
import { Clock, Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { randomUUID } from "node:crypto"

import { storageOperation } from "../../src/modules/storage/Installed.ts"
import {
  captureText,
  createIntent,
  dispatchIntent,
  homeHandlers,
  intentView
} from "../../src/modules/system/Intents.ts"
import { seedInstallation } from "../fixtures/Installation.ts"
import { identified, inStorage } from "../fixtures/InstalledStorage.ts"
import { installedWorker } from "../fixtures/InstalledWorker.ts"
import { asRequest } from "../fixtures/Request.ts"
import { Postgres } from "../setup/Postgres.ts"

const home = "https://home.example.org"

const storage = [
  "storage.objects.share",
  "storage.objects.read",
  "storage.objects.reserve",
  "storage.objects.write",
  "storage.objects.publish"
]

const receive = { name: "receive", version: 1 }

// Alpha saves shared text, takes shared images and opens Beta's entries. Its operation takes any delivery.
const alphaManifest = {
  id: "alpha",
  profile: "background" as const,
  surfaces: ["web" as const, "api" as const, "worker" as const],
  capabilities: { required: ["jobs.run", ...storage], optional: [] },
  jobs: [
    make({
      name: "intent.receive",
      version: 1,
      timeout: 60000,
      attempts: 1,
      concurrency: 1,
      input: Schema.Struct({ intent: Schema.String, action: Schema.String, source: Schema.String }),
      output: Schema.Struct({ id: Schema.String })
    })
  ],
  provides: [{
    ...receive,
    job: "intent.receive",
    title: "Receive",
    description: "Save what the owner sends",
    risk: "write" as const,
    audiences: ["home" as const]
  }],
  handles: [
    {
      id: "note",
      action: "share" as const,
      title: "Save as a note",
      accepts: { text: true as const },
      operation: receive
    },
    {
      id: "photo",
      action: "share" as const,
      title: "Add to the album",
      accepts: { mediaTypes: ["image/*"] },
      operation: receive
    },
    {
      id: "inbox",
      action: "capture" as const,
      title: "Capture to the inbox",
      accepts: { text: true as const },
      operation: receive
    },
    {
      id: "entry",
      action: "open" as const,
      title: "Open in Alpha",
      accepts: { kinds: ["beta/entry" as const] },
      path: "/items"
    }
  ]
}

// Runs `work` in its own transaction as `actor`, at the test clock's time, as a request would.
const at = Effect.fnUntraced(function*<A, E, R>(actor: Actor, work: Effect.Effect<A, E, R>) {
  const db = yield* Database
  const now = yield* Clock.currentTimeMillis

  return yield* db.transaction((tx) =>
    work.pipe(asRequest({ tx, actor, now, apps: [], origin: "local", traceId: randomUUID() }))
  )
})

// Beta makes intents and holds files. Alpha handles them and has a worker.
const apps = Effect.gen(function*() {
  const beta = yield* seedInstallation({ slug: "beta", name: "Beta", grants: [...storage, "intents.create"] })
  const alpha = yield* seedInstallation({
    slug: "alpha",
    name: "Alpha",
    owner: beta.owner,
    grants: ["jobs.run", ...storage],
    features: ["postgres"],
    manifest: alphaManifest
  })
  const { actor } = beta

  const create = (payload: Schema.Json, by: Actor = actor) =>
    at(by, createIntent(beta.installation, "intent", payload, home)).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Intent))
    )
  const share = (text = "Buy milk") => create({ action: "share", subject: { text } })
  // Other cases' apps share the database, so a view keeps only this case's handlers.
  const view = (id: string, by: Actor = actor) =>
    at(by, intentView(id)).pipe(Effect.map((intent) => ({
      ...intent,
      handlers: intent.handlers.filter((item) => item.installation === alpha.installation.id)
    })))
  const send = (id: string, handler: string, by: Actor = actor, installation: InstallationId = alpha.installation.id) =>
    at(by, dispatchIntent(id, { installation, handler })).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Dispatched)))

  const file = Effect.fnUntraced(function*(mediaType: string) {
    const body = Buffer.from("abc")
    const { id } = yield* beta.invoke("objects.reserve", {
      key: randomUUID(),
      name: "file",
      mediaType,
      bytes: body.length,
      sha256: sha256Hex(body)
    }).pipe(Effect.flatMap(identified))
    yield* beta.invoke("objects.write", { id, body: body.toString("base64") })

    return (yield* beta.invoke("objects.publish", { id, consent: false }).pipe(Effect.flatMap(identified))).id
  })
  const adopt = Effect.fnUntraced(function*(from: { token: string } | { intent: string }, by = alpha.installation) {
    const value = yield* at(actor, storageOperation(by, "storage.objects.adopt", "entry", from))

    return yield* Schema.decodeUnknownEffect(StoredFile)(Effect.isEffect(value) ? yield* value : value)
  })

  const capture = (handler: string, key: string = randomUUID(), by: Actor = actor, text = "Call the plumber") =>
    at(by, captureText({ installation: alpha.installation.id, handler, key, text })).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Dispatched))
    )
  const handlers = (by: Actor = actor) =>
    at(by, homeHandlers()).pipe(
      Effect.map((items) => items.filter((item) => item.installation === alpha.installation.id))
    )

  const block = (installation: InstallationId) =>
    beta.db.insert(blockedCapabilities).values({ app: installation, capability: "apps" })

  return { db: beta.db, beta, alpha, actor, create, share, view, send, file, adopt, capture, handlers, block }
})

const guest = { kind: "guest", id: GuestId.make(randomUUID()), fresh: true } as const

layer(Postgres.storage, { timeout: "90 seconds" })("Intents", (it) => {
  describe("dispatch", () => {
    it.effect("sends an intent once, to a run the handler's worker receives with the intent", () =>
      inStorage(Effect.gen(function*() {
        const { db, alpha, beta, share, send } = yield* apps
        const intent = yield* share()

        const sent = yield* send(intent.id, "note")
        yield* send(intent.id, "note").pipe(expectFailure({ _tag: "Conflict" }))

        assert.strictEqual(sent._tag, "Sent")
        const worker = yield* installedWorker(alpha.installation, alpha.token)
        assert.containsSubset(yield* worker.claim, {
          intent: { id: intent.id, source: beta.installation.release.manifest.id, action: "share" },
          input: { intent: intent.id, action: "share", source: beta.installation.slug, text: "Buy milk" }
        })
        assert.lengthOf(yield* db.select().from(runs).where(eq(runs.app, alpha.installation.id)), 1)
      })))

    it.effect("leases the run only while its intent names it", () =>
      inStorage(Effect.gen(function*() {
        const { db, alpha, share, send } = yield* apps
        const intent = yield* share()
        yield* send(intent.id, "note")

        yield* db.update(intents).set({ run: RunId.make(randomUUID()) }).where(eq(intents.id, intent.id))
        const worker = yield* installedWorker(alpha.installation, alpha.token)

        assert.isNull(yield* worker.claim)
        const [run] = yield* db.select().from(runs).where(eq(runs.app, alpha.installation.id))
        assert.containsSubset(run, { status: "failed", failure: "Denied", checkpoint: { intent: intent.id } })
      })))

    it.effect("expires after ten minutes", () =>
      inStorage(Effect.gen(function*() {
        const { share, send, view } = yield* apps
        const intent = yield* share()

        assert.strictEqual(intent.expiresAt, (yield* Clock.currentTimeMillis) + 600_000)
        yield* TestClock.adjust("10 minutes")

        yield* send(intent.id, "note").pipe(expectFailure({ _tag: "Conflict" }))
        assert.containsSubset(yield* view(intent.id), { state: "expired", handlers: [] })
      })))
  })

  describe("handlers", () => {
    it.effect("must accept the subject's kind or media type", () =>
      inStorage(Effect.gen(function*() {
        const { alpha, create, view, send, file } = yield* apps
        const text = yield* create({ action: "share", subject: { file: yield* file("text/plain") } })
        const image = yield* create({ action: "share", subject: { file: yield* file("image/png") } })
        const other = yield* create({ action: "open", subject: { reference: "envoyos://gamma/entry/1" } })
        const entry = yield* create({ action: "open", subject: { reference: "envoyos://beta/entry/1" } })

        assert.deepStrictEqual((yield* view(text.id)).handlers, [])
        yield* send(text.id, "photo").pipe(expectFailure({ _tag: "Forbidden" }))
        yield* send(other.id, "entry").pipe(expectFailure({ _tag: "Forbidden" }))

        assert.deepStrictEqual((yield* view(image.id)).handlers.map((item) => item.handler), ["photo"])
        assert.strictEqual((yield* send(image.id, "photo"))._tag, "Sent")
        assert.deepStrictEqual(yield* send(entry.id, "entry"), {
          _tag: "Opened",
          url: alpha.installation.origin + "/items?ref=envoyos%3A%2F%2Fbeta%2Fentry%2F1"
        })
      })))

    it.effect("hand an accepted file to the chosen app alone, without a link between the apps", () =>
      inStorage(Effect.gen(function*() {
        const { db, alpha, beta, create, send, file, adopt } = yield* apps
        const intent = yield* create({ action: "share", subject: { file: yield* file("image/png") } })

        const gamma = yield* seedInstallation({ slug: "gamma", name: "Gamma", owner: beta.owner, grants: storage })

        yield* send(intent.id, "photo")
        yield* adopt({ intent: intent.id }, beta.installation).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* adopt({ intent: intent.id }, gamma.installation).pipe(expectFailure({ _tag: "Forbidden" }))

        assert.containsSubset(yield* adopt({ intent: intent.id }), { mediaType: "image/png", bytes: 3 })
        yield* adopt({ intent: intent.id }).pipe(expectFailure({ _tag: "Forbidden" }))
        const [run] = yield* db.select().from(runs).where(eq(runs.app, alpha.installation.id))
        assert.deepStrictEqual(run?.input, {
          intent: intent.id,
          action: "share",
          source: beta.installation.slug,
          file: { name: "file", mediaType: "image/png", bytes: 3 }
        })
      })))

    it.effect("send only to the installation that offers the handler", () =>
      inStorage(Effect.gen(function*() {
        const { beta, share, send } = yield* apps
        const gamma = yield* seedInstallation({ slug: "gamma", name: "Gamma", owner: beta.owner, grants: storage })
        const intent = yield* share()

        yield* send(intent.id, "note", beta.actor, gamma.installation.id).pipe(expectFailure({ _tag: "Missing" }))
        yield* send(intent.id, "note", beta.actor, beta.installation.id).pipe(expectFailure({ _tag: "Missing" }))
        assert.strictEqual((yield* send(intent.id, "note"))._tag, "Sent")
      })))

    it.effect("hand over no file the sender deleted after making the intent", () =>
      inStorage(Effect.gen(function*() {
        const { beta, create, send, file, adopt } = yield* apps
        const id = yield* file("image/png")
        const intent = yield* create({ action: "share", subject: { file: id } })

        yield* beta.invoke("objects.delete", { id })

        yield* send(intent.id, "photo").pipe(expectFailure({ _tag: "Missing" }))
        yield* adopt({ intent: intent.id }).pipe(expectFailure({ _tag: "Forbidden" }))
      })))

    it.effect("expire an accepted file with the run that receives it", () =>
      inStorage(Effect.gen(function*() {
        const { create, send, file, adopt } = yield* apps
        const intent = yield* create({ action: "share", subject: { file: yield* file("image/png") } })
        yield* send(intent.id, "photo")

        yield* TestClock.adjust("60 seconds")

        yield* adopt({ intent: intent.id }).pipe(expectFailure({ _tag: "Forbidden" }))
      })))
  })

  describe("Home", () => {
    it.effect("lists every handler of the active web apps with the app's origin", () =>
      inStorage(Effect.gen(function*() {
        const { alpha, handlers } = yield* apps
        const listed = yield* handlers()

        assert.deepStrictEqual(listed.map((item) => item.handler.id), ["note", "photo", "inbox", "entry"])
        assert.containsSubset(listed[0], {
          app: alpha.installation.slug,
          name: "Alpha",
          origin: alpha.installation.origin
        })
      })))

    it.effect("captures text once, to a run the handler's worker receives from Home", () =>
      inStorage(Effect.gen(function*() {
        const { db, alpha, actor, capture } = yield* apps
        const key = randomUUID()

        const sent = yield* capture("inbox", key)
        assert.deepStrictEqual(yield* capture("inbox", key), sent)
        yield* capture("inbox", key, actor, "Call the electrician").pipe(expectFailure({ _tag: "Conflict" }))
        yield* capture("note").pipe(expectFailure({ _tag: "Missing" }))

        const worker = yield* installedWorker(alpha.installation, alpha.token)
        assert.containsSubset(yield* worker.claim, {
          intent: { id: key, source: "home", action: "capture" },
          input: { intent: key, action: "capture", source: "home", text: "Call the plumber" }
        })
        assert.lengthOf(yield* db.select().from(runs).where(eq(runs.app, alpha.installation.id)), 1)
      })))
  })

  describe("authority", () => {
    it.effect("keeps a guest from making, reading or sending an intent", () =>
      inStorage(Effect.gen(function*() {
        const { create, share, view, send } = yield* apps
        const intent = yield* share()

        yield* create({ action: "share", subject: { text: "Hi" } }, guest).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* view(intent.id, guest).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* send(intent.id, "note", guest).pipe(expectFailure({ _tag: "Forbidden" }))
      })))

    it.effect("keeps a guest from listing handlers or capturing from Home", () =>
      inStorage(Effect.gen(function*() {
        const { db, alpha, capture, handlers } = yield* apps

        yield* handlers(guest).pipe(expectFailure({ _tag: "Forbidden" }))
        yield* capture("inbox", randomUUID(), guest).pipe(expectFailure({ _tag: "Forbidden" }))
        assert.lengthOf(yield* db.select().from(runs).where(eq(runs.app, alpha.installation.id)), 0)
      })))

    it.effect("honor the apps kill switch on the source and on the handler", () =>
      inStorage(Effect.gen(function*() {
        const { alpha, beta, share, view, send, capture, handlers, block } = yield* apps
        const intent = yield* share()

        yield* block(alpha.installation.id)

        assert.deepStrictEqual((yield* view(intent.id)).handlers, [])
        assert.deepStrictEqual(yield* handlers(), [])
        yield* send(intent.id, "note").pipe(expectFailure({ _tag: "Forbidden" }))
        yield* capture("inbox").pipe(expectFailure({ _tag: "Forbidden" }))

        yield* block(beta.installation.id)
        yield* share().pipe(expectFailure({ _tag: "Forbidden" }))
      })))

    it.effect("names the source from Core, whatever the app puts in its request", () =>
      inStorage(Effect.gen(function*() {
        const { beta, create, share, view } = yield* apps

        yield* create({ action: "share", subject: { text: "Hi" }, source: { name: "Alpha" } }).pipe(
          expectFailure({ _tag: "Invalid" })
        )
        const intent = yield* share("Alpha says hi")

        assert.strictEqual(intent.url, home + "/intent/" + intent.id)
        assert.containsSubset(yield* view(intent.id), {
          source: { app: beta.installation.slug, name: "Beta" },
          handlers: [{ name: "Alpha", handler: "note", title: "Save as a note" }]
        })
      })))
  })
})
