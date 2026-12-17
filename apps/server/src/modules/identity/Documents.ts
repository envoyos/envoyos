/**
 * Installed applications own the projection. The issuer controls the recipient, revision and lifetime.
 * @stability unstable
 * @since 0.0.1
 */
import type { Installation } from "@envoyos/applications/Registry"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { guests } from "@envoyos/identity/access/Schema"
import { type Call, denied } from "@envoyos/identity/Contract"
import { DocumentDescriptor, DocumentGrant, DocumentView } from "@envoyos/sdk/Sharing"
import { shares, shareUploads } from "@envoyos/sharing/Schema"
import { createShare, sharing } from "@envoyos/sharing/Shares"
import { and, asc, desc, eq, gt, inArray, isNull, or } from "drizzle-orm"
import { Array, Clock, Effect, Schema, Stream } from "effect"
import { FetchHttpClient, HttpBody, HttpClient } from "effect/http"
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"

const id = DocumentDescriptor.fields.id
const operation = Schema.decodeUnknownEffect(
  Schema.Union([
    Schema.Struct({
      action: Schema.Literal("publish"),
      id,
      revision: DocumentView.fields.revision,
      options: DocumentGrant
    }),
    Schema.Struct({ action: Schema.Literal("list"), id }),
    Schema.Struct({ action: Schema.Literal("revoke"), id, shareId: id })
  ]),
  { onExcessProperty: "error" }
)
const reply = Schema.decodeUnknownEffect(
  Schema.fromJsonString(Schema.Struct({
    nonce: id,
    view: DocumentView
  })),
  { onExcessProperty: "error" }
)

/** Only the registered HTTPS origin receives a short-lived proof. Never forward an actor or bearer token. @internal */
export const resolveDocument = Effect.fn("Sharing.resolveDocument")(
  function*(
    app: Installation | undefined,
    descriptor: typeof DocumentDescriptor.Type
  ) {
    if (
      !app?.credential || app.id !== descriptor.installation || app.restoring || !app.healthy ||
      app.status !== "active" ||
      !app.grants.includes("sharing.documents") ||
      !app.release.manifest.resources?.some((item) => item.name === descriptor.resource)
    ) return undefined

    const at = yield* Clock.currentTimeMillis
    const nonce = randomUUID()
    const raw = JSON.stringify({ descriptor, at, nonce })
    const proof = createHmac("sha256", app.credential).update("envoyos:document:1:" + raw).digest("base64url")
    const client = yield* HttpClient.HttpClient
    const response = yield* client.post(app.origin + "/envoyos/document", {
      headers: { "x-envoyos-proof": proof },
      body: HttpBody.text(raw, "application/json")
    })
    const signature = response.headers["x-envoyos-proof"]
    if (response.status !== 200 || !signature || !/^[\w-]{43}$/.test(signature)) {
      yield* response.stream.pipe(Stream.take(1), Stream.runDrain)
      return undefined
    }

    // 100,000 UTF-16 units may each need six bytes of JSON escaping.
    const chunks: Array<Uint8Array> = []
    let bytes = 0
    yield* Stream.runForEach(response.stream, (chunk) => {
      bytes += chunk.byteLength
      if (bytes > 610000) return denied
      chunks.push(chunk)
      return Effect.void
    })

    const body = Buffer.concat(chunks).toString()
    const expected = createHmac("sha256", app.credential).update("envoyos:view:1:" + body).digest("base64url")
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return undefined
    const result = yield* reply(body)
    const { view } = result
    if (
      result.nonce !== nonce || view.revision !== sha256Hex(JSON.stringify([view.title, view.content])) ||
      descriptor.expiresAt <= (yield* Clock.currentTimeMillis)
    ) return undefined
    return JSON.stringify(view)
  },
  Effect.provide(FetchHttpClient.layer),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error", credentials: "omit", cache: "no-store" }),
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.timeout("2 seconds"),
  Effect.orElseSucceed(() => undefined)
)

/** Manage the owner's private document links through the authenticated installed channel. @internal */
export const documentOperation = Effect.fn("Sharing.documents")(function*(
  call: Call,
  app: Installation,
  resource: string,
  payload: Schema.Json,
  origin: string
) {
  if (
    call.actor?.kind !== "owner" || !app.grants.includes("sharing.documents") ||
    !app.release.manifest.resources?.some((item) => item.name === resource)
  ) return yield* denied
  const input = yield* operation(payload).pipe(Effect.catch(() => denied))
  const source = and(
    eq(shares.app, app.id),
    eq(shares.resourceType, "document"),
    eq(shares.resourceName, resource),
    eq(shares.resourceId, input.id),
    isNull(shares.revokedAt)
  )

  if (input.action === "revoke") {
    const [row] = yield* call.tx.select({ id: shares.id }).from(shares).where(and(source, eq(shares.id, input.shareId)))
    if (!row) return yield* denied
    yield* sharing(call, "share-revoke", row, () => Effect.succeed(undefined))
    return true
  }

  if (input.action === "list") {
    const rows = yield* call.tx.select({
      id: shares.id,
      live: shares.live,
      expiresAt: shares.expiresAt,
      uses: shares.uses,
      actions: shares.actions
    }).from(shares).leftJoin(guests, eq(shares.guestId, guests.id)).where(and(
      source,
      eq(shares.installationRevision, app.revision),
      gt(shares.expiresAt, call.now),
      or(isNull(shares.guestId), eq(guests.disabled, false))
    ))
      .orderBy(desc(shares.createdAt))
    if (!rows.length) return []
    const responses = yield* call.tx.select().from(shareUploads)
      .where(inArray(shareUploads.shareId, rows.map((row) => row.id))).orderBy(asc(shareUploads.id))

    const byShare = Array.groupBy(responses, (comment) => comment.shareId)
    return rows.map((row) => ({
      ...row,
      comments: byShare[row.id]?.map((comment) => comment.content) ?? []
    }))
  }

  const { options } = input
  const result = yield* createShare(
    { ...call, apps: [app.id] },
    {
      ...options,
      app: app.id,
      resourceId: input.id,
      resourceType: "document",
      audience: options.guestId ? "guest" : "link",
      actions: options.actions ?? ["preview"]
    },
    (_app, _id, _actions, _type, _live, descriptor) =>
      descriptor ? resolveDocument(app, descriptor) : Effect.succeed(undefined),
    { installationRevision: app.revision, resourceName: resource, revision: input.revision }
  )

  return { id: result.id, token: result.fragment, url: origin + "/#" + result.fragment }
})
