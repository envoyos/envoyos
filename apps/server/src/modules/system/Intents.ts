/**
 * Intents between installed apps. An app asks Home to open, edit, share or capture an item. The owner picks one
 * handler app on the Home intent page, once, within ten minutes. That pick is the owner's consent for this one item, so
 * the two apps need no standing link: Core navigates to an open or edit handler, or runs a share or capture handler's
 * operation under an `IntentProof`, and hands an attached file to that app alone.
 * @stability unstable
 * @since 0.0.1
 */
import { type Capture, intents as intentGroup } from "@envoyos/api/Intents"
import { active, type Installation, listActive, visible } from "@envoyos/applications/Registry"
import { installations, intents, type StoredSubject } from "@envoyos/applications/Schema"
import { blocked } from "@envoyos/database/Capabilities"
import { CurrentTransaction } from "@envoyos/database/Database"
import { blockedCapabilities } from "@envoyos/database/schema/Workloads"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Conflict, Forbidden, Invalid, Missing } from "@envoyos/sdk/Errors"
import { type InstallationId, type RunId, Uuid } from "@envoyos/sdk/Identifiers"
import { acceptedParts, type Described, Dispatched, type Handler, IntentRequest, openUrl } from "@envoyos/sdk/Intents"
import { issue } from "@envoyos/storage/Handoffs"
import { lookup } from "@envoyos/storage/Objects"
import { IntentProof, submitIn } from "@envoyos/workflows/Installed"
import { eq } from "drizzle-orm"
import { Effect, Schema } from "effect"
import { HttpApi, HttpApiBuilder } from "effect/http-api"

import * as Failure from "../../platform/http/Failure.ts"
import { transact } from "../../platform/http/Request.ts"
import * as WorkflowsFailure from "../workflows/Failure.ts"

const lifetime = 10 * 60_000

const failure = Failure.declare(WorkflowsFailure.job)

const owner = Effect.gen(function*() {
  const actor = yield* CurrentActor
  if (actor?.kind !== "owner") return yield* new Forbidden()

  return actor
})

const described = ({ file, ...rest }: StoredSubject): Described =>
  file ? { ...rest, file: { name: file.name, mediaType: file.mediaType, bytes: file.bytes } } : rest

// Text the owner captured in Home has no source app.
const home = { app: "home", name: "Home" } as const

const app = (row: Installation) => ({
  app: row.slug,
  name: visible(row).name,
  ...(row.release.manifest.icon ? { icon: row.release.manifest.icon } : {})
})

// The installations the owner's `apps` kill switch leaves free to take part in intents.
const unblocked = Effect.fnUntraced(function*(rows: ReadonlyArray<Installation>) {
  const tx = yield* CurrentTransaction
  const ids = new Set(
    (yield* tx.select({ app: blockedCapabilities.app }).from(blockedCapabilities).where(
      eq(blockedCapabilities.capability, "apps")
    )).map((row) => row.app)
  )

  return rows.filter((row) => !ids.has(row.id))
})

// The handler of `target` that takes this intent, and the parts of the subject it accepts.
const handlerOf = (target: Installation, action: string, subject: Described, id?: string) => {
  const handler = target.release.manifest.handles?.find((item) =>
    item.action === action && (id === undefined || item.id === id)
  )

  return handler && { handler, parts: acceptedParts(handler, subject) }
}

/**
 * The installed operation `intents.create`, for an owner request of `client` on the resource `intent`. Stores the
 * intent and returns the Home page for it, `home + "/intent/" + id`. An attached file must be one of the app's own
 * live files, and the app needs `storage.objects.share` to attach it. Fails `Forbidden` for any actor but the owner
 * or while the owner's `apps` kill switch blocks the app, `Invalid` for a malformed payload and `Missing` for a file
 * the app does not hold.
 * @internal
 */
export const createIntent = Effect.fn("Intents.create")(
  function*(client: Installation, resource: string, payload: Schema.Json, home: string) {
    const tx = yield* CurrentTransaction
    const { now } = yield* RequestContext
    const actor = yield* owner

    const request = yield* Schema.decodeUnknownEffect(IntentRequest, { onExcessProperty: "error" })(payload).pipe(
      Effect.mapError(() => new Invalid())
    )
    if (resource !== "intent") return yield* new Invalid({ field: "resource" })
    if (yield* blocked(tx, "apps", [client.id])) return yield* new Forbidden()

    const { file: fileId, ...rest } = request.subject
    let subject: StoredSubject = rest
    if (fileId) {
      if (!client.grants.includes("storage.objects.share")) return yield* new Forbidden()

      const file = yield* lookup(tx, { app: client.id, owner: actor.id }, fileId, now)
      if (!file) return yield* new Missing()

      subject = { ...rest, file: { id: fileId, name: file.name, mediaType: file.mediaType, bytes: file.bytes } }
    }

    const expiresAt = now + lifetime
    const [row] = yield* tx.insert(intents).values({
      source: client.id,
      owner: actor.id,
      action: request.action,
      subject,
      createdAt: now,
      expiresAt
    }).returning({ id: intents.id })

    return { id: row.id, url: home + "/intent/" + row.id, expiresAt }
  }
)

const stored = Effect.fnUntraced(function*(id: string, lock: boolean) {
  const tx = yield* CurrentTransaction
  const actor = yield* owner
  if (!Schema.is(Uuid)(id)) return yield* new Missing()

  const query = tx.select({ intent: intents, source: installations }).from(intents).leftJoin(
    installations,
    eq(installations.id, intents.source)
  ).where(eq(intents.id, id))
  const [row] = lock ? yield* query.for("update", { of: intents }) : yield* query
  if (!row || row.intent.owner !== actor.id) return yield* new Missing()

  return { ...row, actor }
})

/**
 * The owner's view of intent `id`. The source app's name comes from the installation that made the intent, never
 * from the page URL. While the intent is open, lists every other running app with a handler for its action that
 * accepts part of its subject. An app the `apps` kill switch blocks, as source or handler, takes part in no intent.
 * Fails `Forbidden` for a guest and `Missing` for an unknown intent.
 * @internal
 */
export const intentView = Effect.fn("Intents.read")(function*(id: string) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext
  const { intent, source } = yield* stored(id, false)

  const subject = described(intent.subject)
  const state = intent.state === "dispatched" ? "dispatched" : intent.expiresAt <= now ? "expired" : "open"
  const sendable = state === "open" && !(source && (yield* blocked(tx, "apps", [source.id])))
  const candidates = sendable ? yield* unblocked(yield* listActive()) : []
  const handlers = candidates.flatMap((target) => {
    if (target.id === intent.source) return []

    return (target.release.manifest.handles ?? []).flatMap((handler: Handler) =>
      handler.action === intent.action && acceptedParts(handler, subject).length > 0
        ? [{ installation: target.id, ...app(target), handler: handler.id, title: handler.title }]
        : []
    )
  })

  return {
    id: intent.id,
    action: intent.action,
    state,
    expiresAt: intent.expiresAt,
    source: source ? app(source) : home,
    subject,
    handlers
  } as const
})

/**
 * Sends intent `id` to the handler the owner picked. An open or edit handler gets the page `origin + path` with the
 * reference as `?ref=`. A share or capture handler's operation, provided to Home, runs once with the accepted parts of
 * the subject; an accepted file is handed to that app alone, which adopts it by the intent before the run's deadline. Fails `Forbidden` for a guest or a
 * handler that accepts none of the subject or while the `apps` kill switch blocks either app, `Missing` for an unknown intent, app or handler, and `Conflict` once the
 * intent was sent or expired.
 * @internal
 */
export const dispatchIntent = Effect.fn("Intents.dispatch")(
  function*(id: string, pick: { readonly installation: InstallationId; readonly handler: string }) {
    const tx = yield* CurrentTransaction
    const { now } = yield* RequestContext
    const { intent, source, actor } = yield* stored(id, true)

    if (intent.state !== "open" || intent.expiresAt <= now) return yield* new Conflict()

    const target = yield* active(pick.installation)
    const subject = described(intent.subject)
    const found = target.id === source?.id ? undefined : handlerOf(target, intent.action, subject, pick.handler)
    if (!found) return yield* new Missing()

    const { handler, parts } = found
    if (parts.length === 0) return yield* new Forbidden()
    if (yield* blocked(tx, "apps", source ? [source.id, target.id] : [target.id])) return yield* new Forbidden()

    const settle = (run: RunId | null) =>
      tx.update(intents).set({ state: "dispatched", handler: target.id, handlerId: handler.id, run }).where(
        eq(intents.id, intent.id)
      )

    if (handler.path) {
      if (!subject.reference) return yield* new Forbidden()

      yield* settle(null)
      return Dispatched.make({ _tag: "Opened", url: openUrl(target.origin, handler.path, subject.reference) })
    }

    const { jobs, provides } = target.release.manifest
    const operation = provides?.find((item) =>
      item.name === handler.operation?.name && item.version === handler.operation.version &&
      item.audiences.includes("home")
    )
    const job = operation && jobs?.find((item) => item.name === operation.job)
    if (!job) return yield* new Missing()

    const file = parts.includes("file") ? intent.subject.file : undefined
    if (file && !(source && (yield* lookup(tx, { app: source.id, owner: actor.id }, file.id, now)))) {
      return yield* new Missing()
    }

    const input = {
      intent: intent.id,
      action: intent.action,
      source: source?.slug ?? "home",
      ...(parts.includes("reference") ? { reference: subject.reference } : {}),
      ...(parts.includes("text") ? { text: subject.text } : {}),
      ...(file ? { file: { name: file.name, mediaType: file.mediaType, bytes: file.bytes } } : {})
    }

    const run = yield* submitIn(
      tx,
      target.id,
      actor.id,
      { job: job.name, version: job.version, key: "intent:" + intent.id, input },
      undefined,
      IntentProof.make({ intent: intent.id })
    )
    // The handler adopts the file by the intent until its run's deadline, so the run's input holds no token.
    if (file && source) {
      yield* issue(tx, {
        app: source.id,
        owner: actor.id,
        objectId: file.id,
        recipient: target.id,
        now,
        intent: intent.id,
        expiresAt: run.deadline
      })
    }
    yield* settle(run.id)

    return Dispatched.make({ _tag: "Sent", run: run.id, app: visible(target).name })
  }
)

/**
 * Every handler of the active web apps the `apps` kill switch does not block, for "Open with" and quick capture in
 * Home. Fails `Forbidden` for a guest.
 * @internal
 */
export const homeHandlers = Effect.fn("Intents.handlers")(function*() {
  yield* owner
  const rows = yield* unblocked(yield* listActive())

  return rows.filter((row) => row.release.manifest.surfaces?.includes("web")).flatMap((row) =>
    (row.release.manifest.handles ?? []).map((handler: Handler) => ({
      installation: row.id,
      ...app(row),
      manifest: row.release.manifest.id,
      origin: row.origin,
      handler
    }))
  )
})

/**
 * Sends text the owner captured in Home to a capture handler. It stores an intent with no source app under the
 * request's `key` and sends it at once, so the handler runs under the same `IntentProof` as an intent another app
 * made. A retry with the same key and text answers with the run it started, and other text under that key fails
 * `Conflict`. Fails `Forbidden` for a guest or a handler that takes no text, and `Missing` for an unknown app or
 * handler.
 * @internal
 */
export const captureText = Effect.fn("Intents.capture")(function*(request: typeof Capture.Type) {
  const tx = yield* CurrentTransaction
  const { now } = yield* RequestContext
  const actor = yield* owner

  // A retry, or a concurrent request with the same key, answers with the run the first one started.
  const replay = Effect.fnUntraced(function*() {
    const [sent] = yield* tx.select().from(intents).where(eq(intents.id, request.key))
    if (!sent) return undefined
    if (
      sent.owner !== actor.id || sent.handler !== request.installation || !sent.run ||
      sent.subject.text !== request.text
    ) return yield* new Conflict()

    const target = yield* active(request.installation)
    return Dispatched.make({ _tag: "Sent", run: sent.run, app: visible(target).name })
  })

  const prior = yield* replay()
  if (prior) return prior

  const target = yield* active(request.installation)
  const found = handlerOf(target, "capture", { text: request.text }, request.handler)
  if (!found) return yield* new Missing()
  if (found.parts.length === 0) return yield* new Forbidden()

  const [stored] = yield* tx.insert(intents).values({
    id: request.key,
    source: null,
    owner: actor.id,
    action: "capture",
    subject: { text: request.text },
    createdAt: now,
    expiresAt: now + lifetime
  }).onConflictDoNothing().returning({ id: intents.id })
  if (!stored) return (yield* replay()) ?? (yield* new Conflict())

  return yield* dispatchIntent(request.key, { installation: request.installation, handler: request.handler })
})

/**
 * The owner routes of the Home intent page.
 * @stability unstable
 * @category layers
 * @since 0.0.1
 */
export const intentRoutes = (apps: ReadonlyArray<string>) => {
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(intentGroup),
    "intents",
    (handlers) =>
      handlers.handleAll({
        read: ({ params }) => transact(apps, intentView(params.id)).pipe(failure),
        dispatch: ({ params, payload }) => transact(apps, dispatchIntent(params.id, payload)).pipe(failure),
        handlers: () => transact(apps, homeHandlers()).pipe(failure),
        capture: ({ payload }) => transact(apps, captureText(payload)).pipe(failure)
      })
  )

  return { group: intentGroup, layer }
}
