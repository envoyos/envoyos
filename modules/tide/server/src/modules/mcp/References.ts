import type { Account } from "@envoyos/tide-domain/accounts/Account"
import { NotFound } from "@envoyos/tide-domain/Errors"
import { AccountId, type UserId, type XUserId } from "@envoyos/tide-domain/Ids"
import type { XUser } from "@envoyos/tide-domain/x/XUser"
import { and, desc, eq, inArray, sql } from "drizzle-orm"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Schema from "effect/Schema"
import { Database } from "../../platform/db/Database.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { people } from "../people/tables.ts"

const isAccountId = Schema.is(AccountId)

/**
 * What the agent names by id or handle, found: one of the owner's accounts (`account_…`, a handle, with or without
 * `@`), a person tide saw (their X user id or handle), and people's profiles by X user id. Anything not the owner's is
 * `NotFound`.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class References extends Context.Service<References, {
  readonly account: (userId: UserId, ref: string) => Effect.Effect<Account, NotFound>
  readonly person: (userId: UserId, ref: string) => Effect.Effect<XUser, NotFound>
  /** The latest profile of each person seen, by X user id; people never seen are left out. */
  readonly profiles: (userId: UserId, ids: ReadonlyArray<string>) => Effect.Effect<ReadonlyMap<string, XUser>>
}>()("@envoyos/tide-server/References") {
  static readonly layer = Layer.effect(
    References,
    Effect.gen(function*() {
      const db = yield* Database
      const accounts = yield* Accounts

      const account = Effect.fn("References.account")(function*(userId: UserId, ref: string) {
        if (isAccountId(ref)) return yield* accounts.get(userId, ref)
        const handle = ref.replace(/^@/, "").toLowerCase()
        const found = (yield* accounts.list(userId)).find((each) => each.handle.toLowerCase() === handle)
        if (found === undefined) return yield* new NotFound({ resource: "account", id: ref })
        return found
      })

      const person = Effect.fn("References.person")(function*(userId: UserId, ref: string) {
        const byId = /^[0-9]{1,20}$/.test(ref)
        const [row] = yield* db.select({ profile: people.profile }).from(people).where(and(
          eq(people.userId, userId as `user_${string}`),
          byId ? eq(people.xUserId, ref) : sql`lower(${people.handle}) = lower(${ref.replace(/^@/, "")})`
        )).orderBy(desc(people.updatedAt)).limit(1).pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "person", id: ref })
        return row.profile
      })

      const profiles = Effect.fn("References.profiles")(function*(userId: UserId, ids: ReadonlyArray<string>) {
        if (ids.length === 0) return new Map<string, XUser>()
        const rows = yield* db.select({ xUserId: people.xUserId, profile: people.profile }).from(people).where(and(
          eq(people.userId, userId as `user_${string}`),
          inArray(people.xUserId, [...ids] as Array<XUserId>)
        )).pipe(Effect.orDie)
        return new Map(rows.map((row) => [row.xUserId as string, row.profile]))
      })

      return References.of({ account, person, profiles })
    })
  )
}
