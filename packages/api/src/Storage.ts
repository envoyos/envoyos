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

import { operationErrors, uuid } from "./Contract.ts"
import { OwnerSession, ShareGrant, Surface } from "./Security.ts"
import { signedLink, uploadAttempt } from "./Transfers.ts"

const error = [...operationErrors, UploadRejected, QuotaExceeded]
const params = { id: uuid }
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
export const completed = Schema.Struct({ id: ObjectId })

/**
 * An upload was aborted, or was already closed.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const aborted = Schema.Struct({ ok: Schema.Literal(true) })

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
  collectionId: Schema.NullOr(uuid),
  createdAt: Schema.Int,
  expiresAt: Schema.NullOr(Schema.Int)
})
const files = Schema.Array(file)

const transfers = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.post("start", "/uploads", { payload: Upload, error, success: uploadAttempt }).annotate(
      OpenApi.Summary,
      "Start an upload"
    ),
    HttpApiEndpoint.get("status", "/uploads/:id", { params, error, success: uploadAttempt }).annotate(
      OpenApi.Summary,
      "Read an upload's status"
    ),
    HttpApiEndpoint.post("sign", "/uploads/:id/sign", {
      params,
      payload: Schema.Struct({ number: Schema.Int }),
      error,
      success: signedLink
    }).annotate(OpenApi.Summary, "Sign one upload part"),
    HttpApiEndpoint.post("abort", "/uploads/:id/abort", { params, payload, error, success: aborted }).annotate(
      OpenApi.Summary,
      "Abort an upload"
    ),
    HttpApiEndpoint.post("complete", "/uploads/:id/complete", { params, payload, error, success: completed }).annotate(
      OpenApi.Summary,
      "Complete an upload and verify the object"
    ),
    HttpApiEndpoint.get("content", "/objects/:id/content", {
      params: object,
      error,
      success: HttpApiSchema.StreamUint8Array()
    }).annotate(OpenApi.Summary, "Stream one range or the full file. Use ?download=1 for attachments."),
    HttpApiEndpoint.get("collection", "/collections/:id", { params, error, success: files }).annotate(
      OpenApi.Summary,
      "List the files in a collection"
    )
  )

/**
 * Creates the reservation, upload and verification contract for one application. Only the owner may call it.
 *
 * @stability unstable
 * @category operations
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
 * @category operations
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
    HttpApiEndpoint.get("objects", "/objects", { error, success: files }).annotate(
      OpenApi.Summary,
      "List stored files"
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
    HttpApiEndpoint.get("versions", "/objects/:id/versions", { params: object, error, success: files }).annotate(
      OpenApi.Summary,
      "List a file's versions"
    ),
    HttpApiEndpoint.get("derivatives", "/objects/:id/derivatives", { params: object, error, success: files }).annotate(
      OpenApi.Summary,
      "List a file's derivatives"
    ),
    HttpApiEndpoint.post("direct", "/objects/:id/download", { params: object, payload, error, success: signedLink })
      .annotate(
        OpenApi.Summary,
        "Issue an owner download URL valid for five minutes"
      ),
    HttpApiEndpoint.post("move", "/objects/:id/collection", {
      params: object,
      payload: Schema.Struct({ collectionId: Schema.NullOr(uuid) }),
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
