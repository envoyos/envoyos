import type { UserId } from "@envoyos/tide-domain/Ids"
import { chunksOf } from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Executor } from "../../platform/db/Database.ts"
import type { OwnedRow } from "../users/tables.ts"
import { actions, browsingSessions, clicks, searches, videoWatches, views } from "./tables.ts"

type Row<T extends { $inferInsert: object }> = OwnedRow<T>

/**
 * What one capture recorded of the user's browsing and actions, for its accounts.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export interface ActivityRows {
  readonly actions: ReadonlyArray<Row<typeof actions>>
  readonly clicks: ReadonlyArray<Row<typeof clicks>>
  readonly views: ReadonlyArray<Row<typeof views>>
  readonly watches: ReadonlyArray<Row<typeof videoWatches>>
  readonly searches: ReadonlyArray<Row<typeof searches>>
  readonly sessions: ReadonlyArray<Row<typeof browsingSessions>>
}

// Postgres takes at most 65,535 parameters a statement: rows go in chunks well under that.
const CHUNK = 500

/**
 * The user's activity on X, written from parsed captures: actions, clicks, views, videos watched, searches and
 * sessions. Rows are keyed by their capture and record, so parsing a capture again writes nothing twice.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Activity extends Context.Service<Activity, {
  readonly save: (executor: Executor, userId: UserId, rows: ActivityRows) => Effect.Effect<void>
}>()("@envoyos/tide-server/Activity") {
  static readonly layer = Layer.succeed(
    Activity,
    Activity.of({
      save: Effect.fn("Activity.save")(function*(executor: Executor, userId: UserId, rows: ActivityRows) {
        const owner = userId as `user_${string}`
        // The rows carry the domain's branded ids; the columns take their text form. The cast is that conversion, here once.
        const own = <T extends object>(list: ReadonlyArray<T>) =>
          chunksOf(list.map((row) => ({ ...row, userId: owner } as never)), CHUNK)
        for (const chunk of own(rows.actions)) yield* executor.insert(actions).values(chunk).onConflictDoNothing()
        for (const chunk of own(rows.clicks)) yield* executor.insert(clicks).values(chunk).onConflictDoNothing()
        for (const chunk of own(rows.views)) yield* executor.insert(views).values(chunk).onConflictDoNothing()
        for (const chunk of own(rows.watches)) yield* executor.insert(videoWatches).values(chunk).onConflictDoNothing()
        for (const chunk of own(rows.searches)) yield* executor.insert(searches).values(chunk).onConflictDoNothing()
        for (const chunk of own(rows.sessions)) {
          yield* executor.insert(browsingSessions).values(chunk).onConflictDoNothing()
        }
      }, Effect.orDie)
    })
  )
}
