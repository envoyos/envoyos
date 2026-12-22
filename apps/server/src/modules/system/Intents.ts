/**
 * Intents between installed apps. An app asks Home to open, edit, share or capture an item. The owner picks one
 * handler app on the Home intent page, once, within ten minutes. That pick is the owner's consent for this one item, so
 * the two apps need no standing link: Core navigates to an open or edit handler, or runs a share or capture handler's
 * operation under an `IntentProof`, and hands an attached file to that app alone.
 * @stability unstable
 * @since 0.0.1
 */
import { intents as intentGroup } from "@envoyos/api/Intents"
import { active, type Installation, listActive, visible } from "@envoyos/applications/Registry"
import { installations, intents, type StoredSubject } from "@envoyos/applications/Schema"
import { CurrentTransaction } from "@envoyos/database/Database"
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

const app = (row: Installation) => ({
  app: row.slug,
  name: visible(row).name,
  ...(row.release.manifest.icon ? { icon: row.release.manifest.icon } : {})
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
 * live files, and the app needs `storage.objects.share` to attach it. Fails `Forbidden` for any actor but the owner,
 * `Invalid` for a malformed payload and `Missing` for a file the app does not hold.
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

  const query = tx.select({ intent: intents, source: installations }).from(intents).innerJoin(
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
 * accepts part of its subject. Fails `Forbidden` for a guest and `Missing` for an unknown intent.
 * @internal
 */
export const intentView = Effect.fn("Intents.read")(function*(id: string) {
  const { now } = yield* RequestContext
  const { intent, source } = yield* stored(id, false)

  const subject = described(intent.subject)
  const state = intent.state === "dispatched" ? "dispatched" : intent.expiresAt <= now ? "expired" : "open"
  const candidates = state === "open" ? yield* listActive() : []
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
    source: app(source),
    subject,
    handlers
  } as const
})

/**
 * Sends intent `id` to the handler the owner picked. An open or edit handler gets the page `origin + path` with the
 * reference as `?ref=`. A share or capture handler's operation, provided to Home, runs once with the accepted parts of
 * the subject; an accepted file arrives as a handoff token bound to that app. Fails `Forbidden` for a guest or a
 * handler that accepts none of the subject, `Missing` for an unknown intent, app or handler, and `Conflict` once the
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
    const found = target.id === source.id ? undefined : handlerOf(target, intent.action, subject, pick.handler)
    if (!found) return yield* new Missing()

    const { handler, parts } = found
    if (parts.length === 0) return yield* new Forbidden()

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
    if (file && !(yield* lookup(tx, { app: source.id, owner: actor.id }, file.id, now))) return yield* new Missing()

    const handoff = file
      ? yield* issue(tx, {
        app: source.id,
        owner: actor.id,
        objectId: file.id,
        recipient: target.id,
        now,
        intent: intent.id
      })
      : undefined
    const input = {
      intent: intent.id,
      action: intent.action,
      source: source.slug,
      ...(parts.includes("reference") ? { reference: subject.reference } : {}),
      ...(parts.includes("text") ? { text: subject.text } : {}),
      ...(file && handoff
        ? { file: { ...handoff, name: file.name, mediaType: file.mediaType, bytes: file.bytes } }
        : {})
    }

    const run = yield* submitIn(
      tx,
      target.id,
      actor.id,
      { job: job.name, version: job.version, key: "intent:" + intent.id, input },
      undefined,
      IntentProof.make({ intent: intent.id })
    )
    yield* settle(run.id)

    return Dispatched.make({ _tag: "Sent", run: run.id, app: visible(target).name })
  }
)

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
        dispatch: ({ params, payload }) => transact(apps, dispatchIntent(params.id, payload)).pipe(failure)
      })
  )

  return { group: intentGroup, layer }
}
