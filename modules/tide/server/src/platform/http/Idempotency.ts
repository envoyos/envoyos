// Idempotent writes: a mutating request carrying an `Idempotency-Key` header is answered once. Its reply is kept in
// Postgres for 24 hours with a hash of the request, so a retry (a lost response, an upload sent again) gets the same
// reply and the work isn't done twice. The same key with another body is refused (422), and one whose first request is
// still running is refused (409) and retried by the client. Keys are the caller's own (their live device token or session).
// Streaming replies and credential exchanges are never stored.
import { and, eq, lt } from "drizzle-orm"
import * as ByteSize from "effect/ByteSize"
import * as Context from "effect/Context"
import * as Cron from "effect/Cron"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HttpIncomingMessage from "effect/http/HttpIncomingMessage"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { createHash } from "node:crypto"
import { Database } from "../db/Database.ts"
import { measuredCron } from "../engine/Measured.ts"
import { bodyLimitOf, tooLarge } from "./BodyLimit.ts"
import { Callers } from "./Caller.ts"
import { idempotencyKeys } from "./tables.ts"

/**
 * How long a reply is kept: a day.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const IDEMPOTENCY_TTL = Duration.hours(24)

/**
 * A reply kept for a key.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface KeptReply {
  readonly status: number
  readonly contentType: string
  readonly body: Uint8Array
}

/**
 * What a claim on a key found: it's ours to run, the first request still runs, or its reply.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type Claim =
  | { readonly _tag: "Claimed" }
  | { readonly _tag: "Running" }
  | { readonly _tag: "Mismatch" }
  | { readonly _tag: "Replay"; readonly reply: KeptReply }

/**
 * Keys and their replies, in Postgres.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Idempotency extends Context.Service<Idempotency, {
  /** Claims `key` for `caller`'s request hashing to `hash`, unless a live claim holds it. */
  readonly claim: (caller: string, key: string, hash: string) => Effect.Effect<Claim>
  /** Keeps the reply of a claimed key. */
  readonly keep: (caller: string, key: string, reply: KeptReply) => Effect.Effect<void>
  /** Lets a claimed key go, when its request failed or streamed: a retry runs it again. */
  readonly release: (caller: string, key: string) => Effect.Effect<void>
  /** Deletes the keys older than a day. */
  readonly sweep: Effect.Effect<void>
}>()("@envoyos/tide-server/Idempotency") {
  static readonly layer = Layer.effect(
    Idempotency,
    Effect.gen(function*() {
      const db = yield* Database
      const at = (caller: string, key: string) => and(eq(idempotencyKeys.caller, caller), eq(idempotencyKeys.key, key))
      const cutoff = Effect.map(DateTime.now, DateTime.subtractDuration(IDEMPOTENCY_TTL))

      const claim = Effect.fn("Idempotency.claim")(function*(caller: string, key: string, hash: string) {
        const now = yield* DateTime.now
        // A key past its day is claimed again, as if new.
        const claimed = yield* db.insert(idempotencyKeys).values({ caller, key, hash, createdAt: now })
          .onConflictDoUpdate({
            target: [idempotencyKeys.caller, idempotencyKeys.key],
            set: { hash, status: null, contentType: null, body: null, createdAt: now },
            setWhere: lt(idempotencyKeys.createdAt, yield* cutoff)
          })
          .returning({ caller: idempotencyKeys.caller })
        if (claimed.length > 0) return { _tag: "Claimed" } as const

        const [kept] = yield* db.select().from(idempotencyKeys).where(at(caller, key))
        // Released between the two statements: the caller retries.
        if (kept === undefined) return { _tag: "Running" } as const
        if (kept.hash !== hash) return { _tag: "Mismatch" } as const
        if (kept.status === null) return { _tag: "Running" } as const
        return {
          _tag: "Replay",
          reply: {
            status: kept.status,
            contentType: kept.contentType ?? "application/octet-stream",
            body: Buffer.from(kept.body ?? "", "base64")
          }
        } as const
      }, Effect.orDie)

      const keep = Effect.fn("Idempotency.keep")(function*(caller: string, key: string, reply: KeptReply) {
        yield* db.update(idempotencyKeys).set({
          status: reply.status,
          contentType: reply.contentType,
          body: Buffer.from(reply.body).toString("base64")
        }).where(at(caller, key))
      }, Effect.orDie)

      const release = Effect.fn("Idempotency.release")(function*(caller: string, key: string) {
        yield* db.delete(idempotencyKeys).where(at(caller, key))
      }, Effect.orDie)

      const sweep = Effect.gen(function*() {
        yield* db.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, yield* cutoff))
      }).pipe(Effect.orDie, Effect.withSpan("Idempotency.sweep"))

      return Idempotency.of({ claim, keep, release, sweep })
    })
  )
}

/**
 * Keys past their day, deleted hourly.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const IdempotencySweep = measuredCron({
  name: "http.idempotency",
  cron: Cron.parseUnsafe("15 * * * *"),
  execute: Idempotency.use((idempotency) => idempotency.sweep),
  skipIfOlderThan: Duration.hours(1)
})

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"])

const refusal = (status: 409 | 422, message: string) =>
  HttpServerResponse.jsonUnsafe({ _tag: "IdempotencyConflict", message }, { status })

/**
 * Replays authenticated writes with the same request bytes and key.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const IdempotencyMiddleware = HttpRouter.middleware(
  Effect.gen(function*() {
    const callers = yield* Callers
    const idempotency = yield* Idempotency

    return (httpEffect) =>
      Effect.gen(function*() {
        const request = yield* HttpServerRequest.HttpServerRequest
        const key = request.headers["idempotency-key"]
        if (!MUTATING.has(request.method) || key === undefined || key === "") return yield* httpEffect

        const path = new URL(request.url, "http://local").pathname
        // A token must only leave this process once, including when a client supplies a replay key.
        if (path.startsWith("/tide/devices") || path.startsWith("/tide/telegram")) return yield* httpEffect

        const verified = yield* callers.verified(request)
        const caller = verified.device ?? verified.session
        if (caller === null) return yield* httpEffect
        const limit = bodyLimitOf(path)
        const read = yield* request.arrayBuffer.pipe(
          Effect.provideService(HttpIncomingMessage.MaxBodySize, ByteSize.bytes(limit)),
          Effect.option
        )
        if (Option.isNone(read)) return tooLarge
        const hash = createHash("sha256")
          .update(`${request.method} ${request.url}\n`)
          .update(new Uint8Array(read.value))
          .digest("hex")

        const claim = yield* idempotency.claim(caller, key, hash)
        switch (claim._tag) {
          case "Mismatch":
            return refusal(422, "This Idempotency-Key was used for another request.")
          case "Running":
            return refusal(409, "The first request with this Idempotency-Key is still running.")
          case "Replay":
            return HttpServerResponse.uint8Array(claim.reply.body, {
              status: claim.reply.status,
              contentType: claim.reply.contentType,
              headers: { "idempotent-replayed": "true" }
            })
          case "Claimed":
            break
        }

        const response = yield* httpEffect.pipe(Effect.onError(() => idempotency.release(caller, key)))
        const reply = response.body._tag === "Uint8Array"
          ? { contentType: response.body.contentType, body: response.body.body }
          : response.body._tag === "Empty"
          ? { contentType: "application/octet-stream", body: new Uint8Array() }
          : undefined
        if (reply === undefined) yield* idempotency.release(caller, key)
        else yield* idempotency.keep(caller, key, { status: response.status, ...reply })
        return response
      })
  })
).layer
