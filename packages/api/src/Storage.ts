/**
 * Storage operations for application owners and for redeemed shares on the share host.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { QuotaExceeded, UploadRejected } from "@envoyos/sdk/Errors"
import { ObjectId } from "@envoyos/sdk/Identifiers"
import { Upload } from "@envoyos/sdk/Storage"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from "effect/http-api"

import { cursorPage, operationErrors, Uuid } from "./Contract.ts"
import { OwnerSession, ShareGrant, Surface } from "./Security.ts"
import { SignedLink, Transfer } from "./Transfers.ts"

const error = [...operationErrors, UploadRejected, QuotaExceeded]
const params = { id: Uuid }
const object = { id: ObjectId }
const payload = Schema.Struct({})
const ok = Schema.Struct({ ok: Schema.Boolean })

/**
 * The verified object an upload produced.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Completed = Schema.Struct({ id: ObjectId })

/**
 * An upload was aborted, or was already closed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Aborted = Schema.Struct({ ok: Schema.Literal(true) })

const file = Schema.Struct({
  id: ObjectId,
  name: Schema.String,
  mediaType: Schema.String,
  bytes: Schema.Int,
  sha256: Schema.String,
  rootId: ObjectId,
  version: Schema.Int,
  previousId: Schema.NullOr(ObjectId),
  sourceId: Schema.NullOr(ObjectId),
  variant: Schema.NullOr(Schema.String),
  collectionId: Schema.NullOr(Uuid),
  createdAt: Schema.Int,
  expiresAt: Schema.NullOr(Schema.Int)
})
// A page of up to 100 files newest first. Pass `next` as `before` for the following page.
const files = cursorPage(file)
const query = { before: Schema.optionalKey(Schema.String.check(Schema.isPattern(/^\d{1,16}\.[0-9a-f-]{36}$/))) }

const transfers = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.post("start", "/uploads", { payload: Upload, error, success: Transfer }).annotate(
      OpenApi.Summary,
      "Start an upload"
    ),
    HttpApiEndpoint.get("status", "/uploads/:id", { params, error, success: Transfer }).annotate(
      OpenApi.Summary,
      "Read an upload's status"
    ),
    HttpApiEndpoint.post("sign", "/uploads/:id/sign", {
      params,
      payload: Schema.Struct({ number: Schema.Int }),
      error,
      success: SignedLink
    }).annotate(OpenApi.Summary, "Sign one upload part"),
    HttpApiEndpoint.post("abort", "/uploads/:id/abort", { params, payload, error, success: Aborted }).annotate(
      OpenApi.Summary,
      "Abort an upload"
    ),
    HttpApiEndpoint.post("complete", "/uploads/:id/complete", { params, payload, error, success: Completed }).annotate(
      OpenApi.Summary,
      "Complete an upload and verify the object"
    ),
    HttpApiEndpoint.get("content", "/objects/:id/content", {
      params: object,
      error,
      success: HttpApiSchema.StreamUint8Array()
    }).annotate(OpenApi.Summary, "Stream one range or the full file. Use ?download=1 for attachments."),
    HttpApiEndpoint.get("collection", "/collections/:id", { params, query, error, success: files }).annotate(
      OpenApi.Summary,
      "List the newest version of each file in a collection, a page at a time"
    )
  )

/**
 * Creates the reservation, upload and verification contract for one application. Only the owner may call it.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const storageGroup = <const App extends string>(app: App) =>
  transfers(`storage:${app}`).middleware(OwnerSession).annotate(Surface, app).annotate(
    OpenApi.Description,
    `Send the __Host-${app} session cookie, and the CSRF proof as x-csrf on POST.`
  )

/**
 * The same transfer contract on the share host, for a redeemed share. A drop link may upload, and a file or
 * collection link may read what it grants. Any other object answers `Missing`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const shareStorage = transfers("shareStorage").middleware(ShareGrant).annotate(
  OpenApi.Description,
  "Send the share session as x-share, or the __Host-resource cookie. A POST must come from the share origin."
)

/**
 * Creates the owner library contract for files, versions and derivatives.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const libraryGroup = <const App extends string>(app: App) =>
  HttpApiGroup.make(`library:${app}`).add(
    HttpApiEndpoint.get("objects", "/objects", { query, error, success: files }).annotate(
      OpenApi.Summary,
      "List stored files, a page at a time"
    ),
    HttpApiEndpoint.get("usage", "/usage", {
      error,
      success: Schema.Struct({
        stored: Schema.Int,
        reserved: Schema.Int,
        limit: Schema.Int,
        physical: Schema.Int,
        reclaimable: Schema.Int,
        locations: Schema.Array(Schema.String)
      })
    }).annotate(OpenApi.Summary, "Read storage usage"),
    HttpApiEndpoint.get("versions", "/objects/:id/versions", { params: object, query, error, success: files })
      .annotate(OpenApi.Summary, "List a file's versions, a page at a time"),
    HttpApiEndpoint.get("derivatives", "/objects/:id/derivatives", { params: object, query, error, success: files })
      .annotate(OpenApi.Summary, "List a file's derivatives, a page at a time"),
    HttpApiEndpoint.post("direct", "/objects/:id/download", { params: object, payload, error, success: SignedLink })
      .annotate(
        OpenApi.Summary,
        "Issue an owner download URL valid for five minutes"
      ),
    HttpApiEndpoint.post("move", "/objects/:id/collection", {
      params: object,
      payload: Schema.Struct({ collectionId: Schema.NullOr(Uuid) }),
      error,
      success: ok
    }).annotate(OpenApi.Summary, "Move a file to a collection"),
    HttpApiEndpoint.post("remove", "/objects/:id/delete", { params: object, payload, error, success: ok }).annotate(
      OpenApi.Summary,
      "Delete a file"
    )
  ).middleware(OwnerSession).annotate(Surface, app).annotate(
    OpenApi.Description,
    `Send the __Host-${app} session cookie, and the CSRF proof as x-csrf on POST.`
  )
