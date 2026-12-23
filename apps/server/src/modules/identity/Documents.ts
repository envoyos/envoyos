/**
 * Installed applications own the projection. The issuer controls the recipient, revision and lifetime.
 * @stability unstable
 * @since 0.0.1
 */
import * as ProofKey from "@envoyos/applications/ProofKey"
import { active, type Installation } from "@envoyos/applications/Registry"
import { sha256Hex } from "@envoyos/crypto/Digest"
import { CurrentTransaction, Database } from "@envoyos/database/Database"
import { outside } from "@envoyos/database/Isolation"
import { guests } from "@envoyos/identity/access/Schema"
import { CurrentActor, provideRequest, RequestContext } from "@envoyos/identity/Contract"
import { Credentials } from "@envoyos/identity/Credentials"
import { Conflict, Forbidden, Invalid, Malformed, Missing } from "@envoyos/sdk/Errors"
import { ShareId } from "@envoyos/sdk/Identifiers"
import { DocumentDescriptor, DocumentGrant, DocumentView } from "@envoyos/sdk/Sharing"
import { shares, shareUploads } from "@envoyos/sharing/Schema"
import { createShare, revokeShare } from "@envoyos/sharing/shares/Issue"
import type { Transact } from "@envoyos/sharing/shares/Resolution"
import { and, asc, desc, eq, gt, inArray, isNull, or } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"
import { Array, Clock, Effect, Schema, Stream } from "effect"
import { FetchHttpClient, HttpBody, HttpClient } from "effect/http"
import type { SqlError } from "effect/sql/SqlError"
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"

import * as Images from "../processing/Images.ts"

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
    Schema.Struct({ action: Schema.Literal("revoke"), id, shareId: ShareId })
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
    const key = yield* ProofKey.open(app)
    const proof = createHmac("sha256", key).update("envoyos:document:1:" + raw).digest("base64url")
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

    // Text can expand to six bytes per UTF-16 unit. Base64 adds at most four 350,000-byte strings.
    const chunks: Array<Uint8Array> = []
    let bytes = 0
    yield* Stream.runForEach(response.stream, (chunk) => {
      bytes += chunk.byteLength
      if (bytes > 610000 + 4 * 350000) return Effect.fail(new Malformed())
      chunks.push(chunk)
      return Effect.void
    })

    const body = Buffer.concat(chunks).toString()
    const expected = createHmac("sha256", key).update("envoyos:view:1:" + body).digest("base64url")
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return undefined
    const result = yield* reply(body)
    const { view } = result
    const { title, content, images } = view
    const revision = sha256Hex(JSON.stringify(images ? [title, content, images] : [title, content]))
    if (result.nonce !== nonce || view.revision !== revision) return undefined

    for (const encoded of images ?? []) {
      const jpeg = Buffer.from(encoded, "base64")
      if (jpeg.at(-2) !== 0xff || jpeg.at(-1) !== 0xd9) return undefined

      // `Effect.timeout` below only stops waiting: Node cannot cancel a running decode. Sharp's own timeout stops it.
      const sharp = yield* Images.sharp
      const image = sharp(jpeg, { limitInputPixels: 16_000_000 }).timeout({ seconds: 2 })
      const meta = yield* Effect.tryPromise({
        try: () => image.metadata(),
        catch: (cause) => new Images.ImageError({ reason: "Decode", cause })
      })
      if (meta.format !== "jpeg" || meta.exif || meta.iptc || meta.xmp || meta.comments?.length) return undefined

      // Check that the preview decodes. Never replace the bytes the owner reviewed.
      yield* Effect.tryPromise({
        try: () => image.resize(1, 1).raw().toBuffer(),
        catch: (cause) => new Images.ImageError({ reason: "Decode", cause })
      })
    }

    if (descriptor.expiresAt <= (yield* Clock.currentTimeMillis)) return undefined

    return JSON.stringify(view)
  },
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error", credentials: "omit", cache: "no-store" }),
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.timeout("2 seconds"),
  Effect.tapCause((cause) => Effect.logWarning("Shared document resolution fell back", cause)),
  Effect.orElseSucceed(() => undefined),
  outside("document.resolve")
)

/**
 * Manage the owner's private document links through the authenticated installed channel. Publishing returns an
 * effect that the installed route runs after its transaction commits. @internal
 */
export const documentOperation = Effect.fn("Sharing.documents")(function*(
  app: Installation,
  resource: string,
  payload: Schema.Json,
  origin: string
) {
  const transaction = yield* CurrentTransaction
  const actor = yield* CurrentActor
  const request = yield* RequestContext
  const { now } = request

  if (actor?.kind !== "owner" || !app.grants.includes("sharing.documents")) return yield* new Forbidden()
  if (!app.release.manifest.resources?.some((item) => item.name === resource)) {
    return yield* new Invalid({ field: "resource" })
  }

  const input = yield* operation(payload).pipe(Effect.mapError(() => new Invalid({ field: "payload" })))
  const source = and(
    eq(shares.app, app.id),
    eq(shares.resourceType, "document"),
    eq(shares.resourceName, resource),
    eq(shares.resourceId, input.id),
    isNull(shares.revokedAt)
  )

  if (input.action === "revoke") {
    const [row] = yield* transaction.select({ id: shares.id }).from(shares).where(
      and(source, eq(shares.id, input.shareId))
    )
    if (!row) return yield* new Missing()
    yield* revokeShare(row)
    return true
  }

  if (input.action === "list") {
    const rows = yield* transaction.select({
      id: shares.id,
      live: shares.live,
      expiresAt: shares.expiresAt,
      uses: shares.uses,
      actions: shares.actions
    }).from(shares).leftJoin(guests, eq(shares.guestId, guests.id)).where(and(
      source,
      eq(shares.installationRevision, app.revision),
      gt(shares.expiresAt, now),
      or(isNull(shares.guestId), eq(guests.disabled, false))
    ))
      .orderBy(desc(shares.createdAt))
    if (!rows.length) return []
    const responses = yield* transaction.select().from(shareUploads)
      .where(inArray(shareUploads.shareId, rows.map((row) => row.id))).orderBy(asc(shareUploads.id))

    const byShare = Array.groupBy(responses, (comment) => comment.shareId)
    return rows.map((row) => ({
      ...row,
      comments: byShare[row.id]?.map((comment) => comment.content) ?? []
    }))
  }

  const { options } = input
  // Each transaction reads the installation again, so a new release during the document read refuses the share. The
  // read itself runs between the transactions, after the installed request commits.
  type Refusal = Conflict | Missing | EffectDrizzleQueryError | SqlError
  const transact: Transact<Refusal, Database | HttpClient.HttpClient | Credentials> = (work) =>
    Effect.flatMap(
      // The core `Resolve` contract carries no services, so the runtime's client and vault travel with the resolver.
      Effect.all([Database, HttpClient.HttpClient, Credentials]),
      ([db, client, credentials]) =>
        db.transaction((tx) =>
          Effect.gen(function*() {
            const current = yield* active(app.id)
            if (current.revision !== app.revision) return yield* new Conflict()

            return yield* work(
              (_app, _id, _actions, _type, _live, descriptor) =>
                descriptor
                  ? resolveDocument(app, descriptor).pipe(
                    Effect.provideService(HttpClient.HttpClient, client),
                    Effect.provideService(Credentials, credentials)
                  )
                  : Effect.succeed(undefined)
            )
          }).pipe(
            // The share commits after this request, so it keeps the caller it was authorized for.
            provideRequest(tx, actor, { ...request, apps: [app.id] })
          )
        )
    )

  return createShare(
    transact,
    {
      ...options,
      app: app.id,
      resourceId: input.id,
      resourceType: "document",
      audience: options.guestId ? "guest" : "link",
      actions: options.actions ?? ["preview"]
    },
    { installationRevision: app.revision, resourceName: resource, revision: input.revision }
  ).pipe(Effect.map((result) => ({ id: result.id, token: result.fragment, url: origin + "/#" + result.fragment })))
})
