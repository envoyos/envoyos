import { TideApi } from "@envoyos/tide-domain/Api"
import { ContextAnswer } from "@envoyos/tide-domain/api/MemoryApi"
import { Conflict, InvalidRequest } from "@envoyos/tide-domain/Errors"
import { XPostId, XUserId } from "@envoyos/tide-domain/Ids"
import { MemoryStatus } from "@envoyos/tide-domain/memory/Memory"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Schema from "effect/Schema"
import { requestOwner, requireScope } from "../auth/Authentication.ts"
import { Memory } from "./Memory.ts"
import { MemoryContext } from "./MemoryContext.ts"
import { MemoryReads } from "./MemoryReads.ts"

// A comma list in a query, decoded item by item; anything it can't read is `InvalidRequest` naming the field.
const commaList = <S extends Schema.Top>(field: string, item: S, max: number) => (value: string | undefined) =>
  value === undefined ? Effect.succeed(undefined) : Schema.decodeUnknownEffect(
    Schema.Array(item).check(Schema.isMaxLength(max))
  )(value.split(",").map((part) => part.trim())).pipe(
    Effect.mapError(() => new InvalidRequest({ field, problem: "invalid" }))
  )

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MemoryHandlers = HttpApiBuilder.group(
  TideApi,
  "memory",
  Effect.fn(function*(handlers) {
    const memory = yield* Memory
    const memoryContext = yield* MemoryContext
    const reads = yield* MemoryReads
    const writer = Effect.zip(requireScope("write"), requestOwner)

    return handlers.handleAll({
      list: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        const statuses = yield* commaList("status", MemoryStatus, MemoryStatus.literals.length)(query.status)
        return yield* memory.list(user.id, { ...query, statuses })
      }),
      history: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        return yield* reads.history(user.id, query)
      }),
      context: Effect.fn(function*({ query }) {
        const user = yield* requireScope("read")
        const people = yield* commaList("people", XUserId, 20)(query.people)
        const posts = yield* commaList("posts", XPostId, 20)(query.posts)
        const document = yield* memoryContext.context(user.id, { account: query.account, people, posts })
        return new ContextAnswer(document)
      }),
      get: Effect.fn(function*({ params }) {
        const user = yield* requireScope("read")
        return yield* memory.get(user.id, params.id)
      }),
      create: Effect.fn(function*({ payload }) {
        const [user, owner] = yield* writer
        return yield* memory.write(user.id, owner, payload)
      }),
      update: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* memory.edit(user.id, owner, params.id, payload)
      }),
      // Accepting is the owner's promotion of a proposal, or their retiring of an entry proposed for retiring.
      accept: Effect.fn(function*({ params }) {
        const [user, owner] = yield* writer
        const { entry } = yield* memory.get(user.id, params.id)
        if (entry.status === "proposed") {
          return yield* memory.promote(user.id, owner, params.id).pipe(Effect.catchTag("NotEnoughSignals", Effect.die))
        }
        if (entry.status === "active" && entry.retireProposal !== null) {
          return yield* memory.retire(user.id, owner, params.id, entry.retireProposal.why).pipe(
            Effect.catchTag("InvalidRequest", Effect.die)
          )
        }
        return yield* new Conflict({ reason: "statusNotAllowed" })
      }),
      reject: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* memory.reject(user.id, owner, params.id, payload.why)
      }),
      // The owner always retires outright: only an agent's retiring needs a why.
      retire: Effect.fn(function*({ params, payload }) {
        const [user, owner] = yield* writer
        return yield* memory.retire(user.id, owner, params.id, payload.why).pipe(
          Effect.catchTag("InvalidRequest", Effect.die)
        )
      }),
      restore: Effect.fn(function*({ params }) {
        const [user, owner] = yield* writer
        return yield* memory.restore(user.id, owner, params.id)
      })
    })
  })
)
