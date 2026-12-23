/**
 * Reference resolution across installed apps. Core asks each provider, in one signed batch, what the viewer may see of
 * its records, and shows a title only where the provider grants access and the caller holds the grant to ask.
 * @stability unstable
 * @since 0.0.1
 */
import { references } from "@envoyos/api/References"
import { allowsLogin, decideWith, guestGrant } from "@envoyos/applications/Access"
import { current } from "@envoyos/applications/Links"
import * as ProofKey from "@envoyos/applications/ProofKey"
import type { Installation } from "@envoyos/applications/Registry"
import { displayName, providers } from "@envoyos/applications/Uses"
import { ReadCache } from "@envoyos/cache/ReadCache"
import { Database } from "@envoyos/database/Database"
import { outside } from "@envoyos/database/Isolation"
import { CurrentActor, RequestContext } from "@envoyos/identity/Contract"
import { Forbidden, Invalid, Malformed } from "@envoyos/sdk/Errors"
import { type Resolution, Resolved, ResolveReply, ResolveRequest, type Viewer } from "@envoyos/sdk/References"
import { format, type Reference } from "@envoyos/sdk/Resource"
import { Projection } from "@envoyos/sdk/Search"
import { documents } from "@envoyos/search/Schema"
import { and, eq, inArray } from "drizzle-orm"
import { Array, Clock, Effect, Schema, Stream } from "effect"
import { FetchHttpClient, HttpBody, HttpClient } from "effect/http"
import { HttpApi, HttpApiBuilder } from "effect/http-api"
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"

import { transact } from "../../platform/http/Request.ts"

const decodeReply = Schema.decodeUnknownEffect(Schema.fromJsonString(ResolveReply), { onExcessProperty: "error" })

// Fifty titles of 1,024 characters and paths of 512, at up to six bytes per character, with room for the envelope.
const replyBytes = 524288

/** One provider's share of a request: the references to ask it about, and where each sits in the request. */
interface Batch {
  readonly provider: Installation & { readonly credential: string }
  // `own`, `owner`, or the caller's link id and revision. It keys the cache, so a revoked link never reads it.
  readonly grant: string
  readonly positions: ReadonlyArray<number>
  readonly references: ReadonlyArray<Reference>
}

/** What the request transaction decided: the answers it already knows, and the batches to send after it commits. */
interface Plan {
  readonly viewer: Viewer
  readonly known: ReadonlyMap<number, Resolution>
  readonly batches: ReadonlyArray<Batch>
  readonly size: number
}

const serving = (row: Installation | undefined): row is Installation & { readonly credential: string } =>
  row !== undefined && row.status === "active" && row.healthy && !row.restoring && row.credential !== null

const appOf = (provider: Installation | undefined, reference: Reference): Resolution["app"] => {
  if (!provider) return { name: reference.app }

  const manifest = provider.release.manifest
  const icon = manifest.resources?.find((resource) => resource.name === reference.kind)?.icon ?? manifest.icon

  return { name: displayName(provider), ...(icon ? { icon: provider.origin + icon } : {}) }
}

const refused = (
  reference: Reference,
  state: "missing" | "denied" | "unavailable",
  provider?: Installation
): Resolution => ({ reference, state, app: appOf(provider, reference), access: "none" })

/**
 * Decides, inside the request transaction, which references the current actor may ask about and through which grant.
 * `caller` is the installed app asking, with whether it holds `references.resolve`; Home and Console pass none and
 * resolve as the owner. A caller's own references always resolve. Another app's need the owner, the capability and a
 * granted `references` link. A guest also needs to be able to sign in to the provider.
 */
const plan = Effect.fnUntraced(function*(
  caller: { readonly installation: Installation; readonly granted: boolean } | undefined,
  references: ReadonlyArray<Reference>
) {
  const actor = yield* CurrentActor
  if (!actor) return yield* new Forbidden()

  const known = new Map<number, Resolution>()
  const batches: Array<Batch> = []
  const installed = caller ? new Map<string, Installation>() : yield* providers(references.map(({ app }) => app))
  const byApp = new Map<string, Array<number>>()
  references.forEach((reference, position) => byApp.set(reference.app, [...byApp.get(reference.app) ?? [], position]))

  for (const [app, positions] of byApp) {
    const own = caller?.installation.slug === app
    const held = caller && !own && actor.kind === "owner" && caller.granted
      ? yield* current(caller.installation.id, { provider: app, kind: "references", name: "*", version: 0 })
      : undefined
    const provider = own ? caller.installation : held?.provider ?? installed.get(app)
    const answer = (state: "missing" | "denied" | "unavailable", shown?: Installation) => {
      for (const position of positions) known.set(position, refused(references[position]!, state, shown))
    }

    if (caller && !own && !held) {
      answer("denied")
      continue
    }
    if (!serving(provider)) {
      answer("unavailable")
      continue
    }
    if (actor.kind === "guest" && !(yield* allowsLogin(provider))) {
      answer("denied")
      continue
    }

    const resolvable = new Set(
      provider.release.manifest.resources?.filter((resource) => resource.resolve).map((resource) => resource.name)
    )
    const asked = positions.filter((position) => resolvable.has(references[position]!.kind))
    for (const position of positions) {
      if (!resolvable.has(references[position]!.kind)) {
        known.set(position, refused(references[position]!, "missing", provider))
      }
    }
    if (!asked.length) continue

    batches.push({
      provider,
      grant: own ? "own" : held ? held.link.id + ":" + held.link.revision : "owner",
      positions: asked,
      references: asked.map((position) => references[position]!)
    })
  }

  return { viewer: { kind: actor.kind, id: actor.id }, known, batches, size: references.length } satisfies Plan
})

// Posts one signed batch to the provider and checks the signed reply against the query.
const ask = Effect.fnUntraced(
  function*(batch: Batch, viewer: Viewer) {
    const { provider, references } = batch
    const at = yield* Clock.currentTimeMillis
    const nonce = randomUUID()
    const raw = JSON.stringify({ viewer, references: references.map(({ kind, id }) => ({ kind, id })), at, nonce })
    const key = yield* ProofKey.open(provider)
    const proof = createHmac("sha256", key).update("envoyos:resolve:1:" + raw).digest("base64url")

    const client = yield* HttpClient.HttpClient
    const response = yield* client.post(provider.origin + "/envoyos/resolve", {
      headers: { "x-envoyos-proof": proof },
      body: HttpBody.text(raw, "application/json")
    })
    const signature = response.headers["x-envoyos-proof"]
    if (response.status !== 200 || !signature || !/^[\w-]{43}$/.test(signature)) {
      yield* response.stream.pipe(Stream.take(1), Stream.runDrain, Effect.ignore)
      return yield* new Malformed()
    }

    const chunks: Array<Uint8Array> = []
    let bytes = 0
    yield* Stream.runForEach(response.stream, (chunk) => {
      bytes += chunk.byteLength
      if (bytes > replyBytes) return Effect.fail(new Malformed())
      chunks.push(chunk)
      return Effect.void
    })

    const body = Buffer.concat(chunks).toString()
    const expected = createHmac("sha256", key).update("envoyos:resolved:1:" + body).digest("base64url")
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return yield* new Malformed()

    // The reply's paths follow the projection rules, so a path to another origin fails here and the batch with it.
    const reply = yield* decodeReply(body).pipe(Effect.mapError(() => new Malformed()))
    const matches = reply.nonce === nonce && reply.items.length === references.length &&
      reply.items.every((item, i) => item.kind === references[i]!.kind && item.id === references[i]!.id)
    if (!matches) return yield* new Malformed()

    return reply.items
  },
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error", credentials: "omit", cache: "no-store" }),
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.timeout("2 seconds")
)

const shown = (batch: Batch, reference: Reference, item: typeof Resolved.Type): Resolution => {
  const { provider } = batch
  if (!item.found) return refused(reference, "missing", provider)
  if (item.access === "none") return refused(reference, "denied", provider)

  return {
    reference,
    state: "ok",
    app: appOf(provider, reference),
    access: item.access,
    title: item.title,
    ...(item.path ? { url: provider.origin + item.path } : {}),
    ...(item.mediaType ? { mediaType: item.mediaType } : {})
  }
}

// The owner's own search index still knows a title when the provider is slow or down. Nobody else gets it.
const fallback = Effect.fnUntraced(function*(batch: Batch, viewer: Viewer) {
  const { provider, references } = batch
  if (viewer.kind !== "owner") return references.map((reference) => refused(reference, "unavailable", provider))

  const db = yield* Database
  const rows = yield* db.select({
    kind: documents.kind,
    id: documents.id,
    title: documents.title,
    path: documents.localPath
  })
    .from(documents).where(and(
      eq(documents.app, provider.id),
      eq(documents.owner, viewer.id),
      eq(documents.deleted, false),
      inArray(documents.id, references.map((reference) => reference.id))
    ))

  return references.map((reference): Resolution => {
    const row = rows.find((item) => item.kind === reference.kind && item.id === reference.id)
    if (!row) return refused(reference, "unavailable", provider)

    return {
      reference,
      state: "ok",
      app: appOf(provider, reference),
      access: "read",
      title: row.title,
      ...(row.path && Schema.is(Projection.fields.path)(row.path) ? { url: provider.origin + row.path } : {}),
      stale: true
    }
  })
})

/**
 * Asks every provider in the plan at once, after the request transaction commits, and answers in request order. A
 * provider's answer for a viewer and batch is cached for 15 seconds under the provider's revision and the grant the
 * plan used. A provider that fails, answers late, or sends a reply that does not match the query is unavailable.
 */
const run = Effect.fnUntraced(
  function*(input: Plan) {
    const cache = yield* ReadCache

    const answered = yield* Effect.forEach(input.batches, (batch) =>
      cache.read(
        {
          operation: "references",
          app: batch.provider.id,
          audience: input.viewer.kind + ":" + input.viewer.id,
          revision: batch.provider.revision + ":" + batch.grant,
          args: batch.references.map(format)
        },
        Schema.Array(Resolved),
        ask(batch, input.viewer)
      ).pipe(
        Effect.map((items) =>
          Array.zipWith(batch.references, items, (reference, item) => shown(batch, reference, item))
        ),
        Effect.tapCause((cause) => Effect.logWarning("Reference resolution fell back", cause)),
        Effect.catchCause(() => fallback(batch, input.viewer)),
        Effect.map((items) => ({ batch, items }))
      ), { concurrency: "unbounded" })

    const answers = new Map(input.known)
    for (const { batch, items } of answered) {
      batch.positions.forEach((position, i) => answers.set(position, items[i]!))
    }

    return { items: Array.makeBy(input.size, (position) => answers.get(position)!) }
  },
  outside("references.resolve")
)

/**
 * The installed `references.resolve` operation. Runs for any signed-in app session, holding the capability or not,
 * because an app's own references always resolve. Fails `Invalid` for a payload that is not up to 50 references.
 * Returns the step that asks the providers, for the installed route to run after its transaction commits.
 * @internal
 */
export const installedReferences = Effect.fn("Installed.references")(function*(
  caller: Installation,
  payload: Schema.Json
) {
  const actor = yield* CurrentActor
  const { now } = yield* RequestContext

  const request = yield* Schema.decodeUnknownEffect(ResolveRequest, { onExcessProperty: "error" })(payload).pipe(
    Effect.mapError(() => new Invalid({ field: "payload" }))
  )
  const decision = decideWith(caller, actor, yield* guestGrant(caller), {
    operation: "references.resolve",
    resource: "*"
  }, now)

  return run(yield* plan({ installation: caller, granted: decision.decision === "allow" }, request.references))
})

/**
 * Resolves references for the owner in Home and Console, across every installed app that resolves them. Fails
 * `Forbidden` for anyone but the owner. Returns the step that asks the providers, to run after the transaction.
 *
 * A reference names the manifest id, not the publisher, and this path pins none. That holds because deployment keeps
 * the id with its publisher until the owner purges the app; only links pin a publisher.
 * @internal
 */
export const ownerReferences = Effect.fn("References.owner")(function*(references: ReadonlyArray<Reference>) {
  const actor = yield* CurrentActor
  if (actor?.kind !== "owner") return yield* new Forbidden()

  return run(yield* plan(undefined, references))
})

/**
 * Builds the owner's reference resolution for Home and Console.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ownerReferenceRoutes = (apps: ReadonlyArray<string>) => {
  const layer = HttpApiBuilder.group(
    HttpApi.make("workspace").add(references),
    "references",
    (handlers) =>
      handlers.handle(
        "resolve",
        ({ payload }) =>
          transact(apps, ownerReferences(payload.references)).pipe(
            Effect.flatten,
            // Only the owner check and the payload refuse a request. Anything else is an outage.
            Effect.catch((error) =>
              error instanceof Forbidden || error instanceof Invalid ? Effect.fail(error) : Effect.die(error)
            )
          )
      )
  )

  return { group: references, layer }
}
