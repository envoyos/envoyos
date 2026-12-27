/**
 * The Cloudflare API calls the setup makes: accounts, R2 buckets and API tokens. The token goes only to
 * `api.cloudflare.com`, and no failure quotes it.
 *
 * @see https://developers.cloudflare.com/r2/api/tokens/ for how an API token becomes an S3 key.
 * @stability unstable
 * @since 0.0.1
 */
import { sha256Hex } from "@envoyos/crypto/Digest"
import { type BucketLocation, cloudflarePermissions } from "@envoyos/protocol/Setup"
import { Invalid, Unavailable } from "@envoyos/sdk/Errors"
import { Effect, Redacted, Schema } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest } from "effect/http"

const base = "https://api.cloudflare.com/client/v4"

const envelope = Schema.fromJsonString(Schema.Struct({
  success: Schema.Boolean,
  errors: Schema.optionalKey(Schema.NullOr(Schema.Array(Schema.Struct({ code: Schema.Int, message: Schema.String })))),
  result: Schema.optionalKey(Schema.Unknown)
}))

const identified = Schema.Struct({ id: Schema.String, name: Schema.String })
const verified = Schema.Struct({ id: Schema.String, status: Schema.String })
const created = Schema.Struct({ id: Schema.String, value: Schema.RedactedFromValue(Schema.NonEmptyString) })

// Cloudflare's own codes: R2 is not turned on for the account, and the bucket already belongs to it.
const disabled = 10042
const owned = 10004

type Token = Redacted.Redacted<string>

/**
 * An S3 key: Cloudflare accepts the ID of an API token as access key, and the SHA-256 of its value as secret.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface StorageKey {
  readonly access: string
  readonly secret: Redacted.Redacted<string>
}

const unavailable = new Unavailable({ detail: "Cloudflare did not answer. Try again in a moment." })
const refusedToken = new Invalid({
  field: "token",
  detail: "Cloudflare does not accept this token. Check that you copied all of it and that it has not expired."
})

const send = Effect.fnUntraced(
  function*(token: Token, request: HttpClientRequest.HttpClientRequest) {
    const client = yield* HttpClient.HttpClient
    const response = yield* client.execute(HttpClientRequest.bearerToken(request, token))
    const body = yield* response.text
    const { success, errors, result } = yield* Schema.decodeUnknownEffect(envelope)(body)

    return { status: response.status, success, codes: (errors ?? []).map((error) => error.code), result }
  },
  Effect.scoped,
  Effect.provideService(HttpClient.TracerDisabledWhen, () => true),
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "error" }),
  Effect.timeout("20 seconds"),
  Effect.mapError(() => unavailable)
)

type Answer = Effect.Success<ReturnType<typeof send>>

// A valid token without the permission answers 403. An unknown one answers 400 or 401.
const refusal = (answer: Answer, permission: string) => {
  if (answer.codes.includes(disabled)) {
    return new Invalid({
      field: "token",
      detail:
        "R2 is not turned on for this Cloudflare account. Open R2 in the Cloudflare dashboard once, then try again."
    })
  }
  if (answer.status === 403) {
    return new Invalid({ field: "token", detail: "The Cloudflare token needs the permission " + permission + "." })
  }
  if (answer.status === 400 || answer.status === 401) return refusedToken

  return unavailable
}

const call = Effect.fnUntraced(function*<A>(
  token: Token,
  request: HttpClientRequest.HttpClientRequest,
  schema: Schema.Codec<A, unknown>,
  permission: string = cloudflarePermissions.storage
) {
  const answer = yield* send(token, request)
  if (!answer.success) return yield* refusal(answer, permission)

  return yield* Schema.decodeUnknownEffect(schema)(answer.result).pipe(Effect.mapError(() => unavailable))
})

/**
 * The accounts the token can see. An account token that may not list them answers none.
 *
 * @internal
 */
export const accounts = Effect.fnUntraced(function*(token: Token) {
  const answer = yield* send(token, HttpClientRequest.get(base + "/accounts?per_page=50"))
  if (answer.status === 403) return []
  if (!answer.success) return yield* refusal(answer, cloudflarePermissions.storage)

  return yield* Schema.decodeUnknownEffect(Schema.Array(identified))(answer.result).pipe(
    Effect.mapError(() => unavailable)
  )
})

/**
 * The S3 key of the token itself. User tokens and account tokens are looked up at different addresses.
 *
 * @internal
 */
export const ownKey = Effect.fnUntraced(function*(token: Token, account: string) {
  for (const path of ["/user/tokens/verify", "/accounts/" + account + "/tokens/verify"]) {
    const answer = yield* send(token, HttpClientRequest.get(base + path))
    const found = answer.success ? Schema.decodeUnknownOption(verified)(answer.result) : undefined
    if (found?._tag !== "Some") continue
    if (found.value.status !== "active") return yield* refusedToken

    return storageKey(found.value.id, token)
  }

  return yield* refusedToken
})

const storageKey = (id: string, value: Token): StorageKey => ({
  access: id,
  secret: Redacted.make(sha256Hex(Redacted.value(value)))
})

/**
 * Creates a private bucket, or reuses the one with this name. A bucket has no public address until the owner adds one.
 *
 * @internal
 */
export const ensureBucket = Effect.fnUntraced(function*(
  token: Token,
  account: string,
  name: string,
  location: typeof BucketLocation.Type | undefined
) {
  const buckets = base + "/accounts/" + account + "/r2/buckets"
  const existing = yield* send(token, HttpClientRequest.get(buckets + "/" + name))
  if (existing.success) return { bucket: name, created: false }
  if (existing.status !== 404) return yield* refusal(existing, cloudflarePermissions.storage)

  const answer = yield* send(
    token,
    HttpClientRequest.post(buckets).pipe(
      HttpClientRequest.bodyJsonUnsafe({ name, ...location && { locationHint: location } })
    )
  )
  if (answer.success) return { bucket: name, created: true }
  if (answer.codes.includes(owned)) return { bucket: name, created: false }

  return yield* refusal(answer, cloudflarePermissions.storage)
})

// Named one by one, because Cloudflare documents no wildcard for headers.
const browserHeaders = ["content-type", "content-disposition", "range"]

/**
 * Lets pages of the given origins upload to and download from the bucket with signed links.
 *
 * @internal
 */
export const allowOrigins = (token: Token, account: string, bucket: string, origins: ReadonlyArray<string>) =>
  call(
    token,
    HttpClientRequest.put(base + "/accounts/" + account + "/r2/buckets/" + bucket + "/cors").pipe(
      HttpClientRequest.bodyJsonUnsafe({
        rules: [{
          id: "envoyos",
          allowed: { origins, methods: ["GET", "PUT", "HEAD"], headers: browserHeaders },
          exposeHeaders: ["ETag"],
          maxAgeSeconds: 3600
        }]
      })
    ),
    Schema.Unknown
  )

/**
 * Creates a key that opens one bucket only, or answers `undefined` when the token may not create tokens.
 *
 * @internal
 */
export const bucketKey = Effect.fnUntraced(function*(token: Token, account: string, bucket: string) {
  const group = "Workers R2 Storage Bucket Item Write"

  for (const tokens of [base + "/accounts/" + account + "/tokens", base + "/user/tokens"]) {
    const groups = yield* send(
      token,
      HttpClientRequest.get(tokens + "/permission_groups").pipe(HttpClientRequest.setUrlParam("name", group))
    )
    const match = groups.success
      ? Schema.decodeUnknownOption(Schema.Array(identified))(groups.result)
      : undefined
    const permission = match?._tag === "Some" ? match.value.find((item) => item.name === group) : undefined
    if (!permission) continue

    const answer = yield* send(
      token,
      HttpClientRequest.post(tokens).pipe(HttpClientRequest.bodyJsonUnsafe({
        name: "EnvoyOS " + bucket,
        policies: [{
          effect: "allow",
          permission_groups: [{ id: permission.id }],
          resources: { ["com.cloudflare.edge.r2.bucket." + account + "_default_" + bucket]: "*" }
        }]
      }))
    )
    const issued = answer.success ? Schema.decodeUnknownOption(created)(answer.result) : undefined
    if (issued?._tag === "Some") return storageKey(issued.value.id, issued.value.value)
  }

  return undefined
})
