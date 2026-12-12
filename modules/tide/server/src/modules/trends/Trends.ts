import type { UserId } from "@envoyos/tide-domain/Ids"
import { chunksOf } from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Executor } from "../../platform/db/Database.ts"
import type { OwnedRow } from "../users/tables.ts"
import { trends } from "./tables.ts"

/**
 * Trends X showed the user's accounts, written from parsed captures, each sighting once.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Trends extends Context.Service<Trends, {
  readonly save: (
    executor: Executor,
    userId: UserId,
    rows: ReadonlyArray<OwnedRow<typeof trends>>
  ) => Effect.Effect<void>
}>()("@envoyos/tide-server/Trends") {
  static readonly layer = Layer.succeed(
    Trends,
    Trends.of({
      save: Effect.fn("Trends.save")(function*(executor, userId, rows) {
        for (const chunk of chunksOf(rows, 500)) {
          yield* executor.insert(trends).values(
            chunk.map((row) => ({ ...row, userId: userId as `user_${string}` } as never))
          )
            .onConflictDoNothing()
        }
      }, Effect.orDie)
    })
  )
}
