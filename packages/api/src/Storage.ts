import { Schema as S } from "effect"
import { HttpApiEndpoint as Endpoint, HttpApiGroup, OpenApi } from "effect/http-api"

const uuid = S.String.check(S.isUUID())
const error = [
  S.TaggedStruct("Invalid", {}).annotate({ httpApiStatus: 400 }),
  S.TaggedStruct("Unauthorized", {}).annotate({ httpApiStatus: 401 }),
  S.Struct({ _tag: S.Literals(["Conflict", "Incomplete", "Integrity"]) }).annotate({ httpApiStatus: 409 }),
  S.TaggedStruct("QuotaExceeded", {}).annotate({ httpApiStatus: 413 }),
  S.TaggedStruct("Unavailable", {}).annotate({ httpApiStatus: 503 })
]
const params = { id: uuid }
const payload = S.Struct({})
const optionalId = S.optionalKey(uuid)
const attempt = S.Struct({
  id: uuid,
  objectId: uuid,
  bytes: S.Int,
  sha256: S.String,
  partSize: S.Int,
  received: S.Array(S.Int),
  expiresAt: S.Int,
  state: S.String
})
const link = S.Struct({ url: S.String })
const ok = S.Struct({ ok: S.Boolean })
const file = S.Struct({
  id: uuid,
  name: S.String,
  mediaType: S.String,
  bytes: S.Int,
  sha256: S.String,
  rootId: uuid,
  version: S.Int,
  previousId: S.NullOr(uuid),
  sourceId: S.NullOr(uuid),
  variant: S.NullOr(S.String),
  collectionId: S.NullOr(uuid),
  createdAt: S.Int,
  expiresAt: S.NullOr(S.Int)
})
const files = S.Array(file)

/** @stability unstable */
export const storageGroup = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    Endpoint.post("start", "/uploads", {
      payload: S.Struct({
        key: S.String,
        name: S.String,
        bytes: S.Int,
        mediaType: S.String,
        sha256: S.String,
        previousId: optionalId,
        sourceId: optionalId,
        variant: S.optionalKey(S.String),
        collectionId: optionalId,
        temporary: S.optionalKey(S.Boolean)
      }),
      error,
      success: attempt
    }),
    Endpoint.get("status", "/uploads/:id", { params, error, success: attempt }),
    Endpoint.post("sign", "/uploads/:id/sign", { params, payload: S.Struct({ number: S.Int }), error, success: link }),
    Endpoint.post("abort", "/uploads/:id/abort", { params, payload, error, success: ok }),
    Endpoint.post("complete", "/uploads/:id/complete", { params, payload, error, success: S.Struct({ id: uuid }) }),
    Endpoint.get("content", "/objects/:id/content", { params, error, success: S.Unknown }).annotate(
      OpenApi.Summary,
      "Stream one range or the full file. Use ?download=1 for attachments."
    ),
    Endpoint.get("collection", "/collections/:id", { params, error, success: files })
  ).annotate(
    OpenApi.Description,
    "Send the application session and CSRF proof on mutations. The share host accepts only a current grant for the requested operation."
  )

/** @stability unstable */
export const libraryGroup = <const Id extends string>(id: Id) =>
  HttpApiGroup.make(id).add(
    Endpoint.get("objects", "/objects", { error, success: files }),
    Endpoint.get("usage", "/usage", {
      error,
      success: S.Struct({
        stored: S.Int,
        reserved: S.Int,
        limit: S.Int,
        physical: S.Int,
        reclaimable: S.Int,
        locations: S.Array(S.String)
      })
    }),
    Endpoint.get("versions", "/objects/:id/versions", { params, error, success: files }),
    Endpoint.get("derivatives", "/objects/:id/derivatives", { params, error, success: files }),
    Endpoint.post("direct", "/objects/:id/download", { params, payload, error, success: link }).annotate(
      OpenApi.Summary,
      "Issue an owner download URL valid for five minutes"
    ),
    Endpoint.post("move", "/objects/:id/collection", {
      params,
      payload: S.Struct({ collectionId: S.NullOr(uuid) }),
      error,
      success: ok
    }),
    Endpoint.post("remove", "/objects/:id/delete", { params, payload, error, success: ok })
  )
