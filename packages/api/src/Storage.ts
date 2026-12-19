/**
 * Storage operations shared by application and share hosts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"
import { invalid, unauthorized, unavailable, uuid } from "./Contract.ts"
import { signedLink, uploadAttempt } from "./Transfers.ts"

const error = [
  invalid,
  unauthorized,
  Schema.Struct({ _tag: Schema.Literals(["Conflict", "Incomplete", "Integrity", "Rejected"]) }).annotate({
    httpApiStatus: 409
  }),
  Schema.Struct({ _tag: Schema.Literals(["QuotaExceeded", "Unscannable"]) }).annotate({ httpApiStatus: 413 }),
  unavailable
]
const params = { id: uuid }
const payload = Schema.Struct({})
const optionalId = Schema.optionalKey(uuid)
const ok = Schema.Struct({ ok: Schema.Boolean })
const file = Schema.Struct({
  id: uuid,
  name: Schema.String,
  mediaType: Schema.String,
  bytes: Schema.Int,
  sha256: Schema.String,
  rootId: uuid,
  version: Schema.Int,
  previousId: Schema.NullOr(uuid),
  sourceId: Schema.NullOr(uuid),
  variant: Schema.NullOr(Schema.String),
  collectionId: Schema.NullOr(uuid),
  createdAt: Schema.Int,
  expiresAt: Schema.NullOr(Schema.Int)
})
const files = Schema.Array(file)

/**
 * Creates the reservation, upload and verification contract for one access scope.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const storageGroup = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.post("start", "/uploads", {
      payload: Schema.Struct({
        key: Schema.String,
        name: Schema.String,
        bytes: Schema.Int,
        mediaType: Schema.String,
        sha256: Schema.String,
        previousId: optionalId,
        sourceId: optionalId,
        variant: Schema.optionalKey(Schema.String),
        collectionId: optionalId,
        temporary: Schema.optionalKey(Schema.Boolean)
      }),
      error,
      success: uploadAttempt
    }),
    HttpApiEndpoint.get("status", "/uploads/:id", { params, error, success: uploadAttempt }),
    HttpApiEndpoint.post("sign", "/uploads/:id/sign", {
      params,
      payload: Schema.Struct({ number: Schema.Int }),
      error,
      success: signedLink
    }),
    HttpApiEndpoint.post("abort", "/uploads/:id/abort", { params, payload, error, success: ok }),
    HttpApiEndpoint.post("complete", "/uploads/:id/complete", {
      params,
      payload,
      error,
      success: Schema.Struct({ id: uuid })
    }),
    HttpApiEndpoint.get("content", "/objects/:id/content", { params, error, success: Schema.Unknown }).annotate(
      OpenApi.Summary,
      "Stream one range or the full file. Use ?download=1 for attachments."
    ),
    HttpApiEndpoint.get("collection", "/collections/:id", { params, error, success: files })
  ).annotate(
    OpenApi.Description,
    "Send the application session and CSRF proof on mutations. The share host accepts only a current grant for the requested operation."
  )

/**
 * Creates the owner library contract for files, versions and derivatives.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const libraryGroup = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    HttpApiEndpoint.get("objects", "/objects", { error, success: files }),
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
    }),
    HttpApiEndpoint.get("versions", "/objects/:id/versions", { params, error, success: files }),
    HttpApiEndpoint.get("derivatives", "/objects/:id/derivatives", { params, error, success: files }),
    HttpApiEndpoint.post("direct", "/objects/:id/download", { params, payload, error, success: signedLink }).annotate(
      OpenApi.Summary,
      "Issue an owner download URL valid for five minutes"
    ),
    HttpApiEndpoint.post("move", "/objects/:id/collection", {
      params,
      payload: Schema.Struct({ collectionId: Schema.NullOr(uuid) }),
      error,
      success: ok
    }),
    HttpApiEndpoint.post("remove", "/objects/:id/delete", { params, payload, error, success: ok })
  )
