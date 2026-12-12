import { NotFound } from "@envoyos/tide-domain/Errors"
import { UserId } from "@envoyos/tide-domain/Ids"
import { User } from "@envoyos/tide-domain/users/User"
import { eq } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import { fromUUID } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { ObjectStorage } from "../../platform/storage/ObjectStorage.ts"
import { users } from "./tables.ts"

const toUser = (row: typeof users.$inferSelect) =>
  new User({ id: row.id as UserId, name: row.name, createdAt: row.createdAt })

/**
 * The people who use tide: the root every user-owned row hangs off.
 *
 * @stability unstable
 * @category services
 * @since 0.0.1
 */
export class Users extends Context.Service<Users, {
  readonly ensure: (owner: string) => Effect.Effect<User>
  readonly get: (id: UserId) => Effect.Effect<User, NotFound>
  readonly photo: (id: UserId) => Effect.Effect<Uint8Array | null>
  readonly setPhoto: (id: UserId, image: Uint8Array | null) => Effect.Effect<void>
  readonly rename: (id: UserId, name: string) => Effect.Effect<User, NotFound>
}>()("@envoyos/tide-server/Users") {
  static readonly layer = Layer.effect(
    Users,
    Effect.gen(function*() {
      const db = yield* Database
      const storage = yield* ObjectStorage
      const notFound = (id: UserId) => new NotFound({ resource: "user", id })

      const get = Effect.fn("Users.get")(function*(id: UserId) {
        const [row] = yield* db.select().from(users).where(eq(users.id, id as `user_${string}`)).pipe(Effect.orDie)
        if (row === undefined) return yield* notFound(id)
        return toUser(row)
      })

      const rename = Effect.fn("Users.rename")(function*(id: UserId, name: string) {
        const [row] = yield* db.update(users).set({ name }).where(eq(users.id, id as `user_${string}`)).returning()
          .pipe(Effect.orDie)
        if (row === undefined) return yield* notFound(id)
        return toUser(row)
      })

      const ensure = Effect.fn("Users.ensure")(function*(owner: string) {
        const id = UserId.make(fromUUID(owner, "user"))
        const existing = yield* get(id).pipe(Effect.option)
        if (Option.isSome(existing)) return existing.value

        yield* db.insert(users).values({
          id: id as `user_${string}`,
          name: "Owner",
          createdAt: yield* DateTime.now
        }).onConflictDoNothing()

        return yield* get(id)
      }, Effect.orDie)

      const photoKey = (id: UserId) => `users/${id}/profile/avatar.jpg`
      const photo = Effect.fn("Users.photo")(function*(id: UserId) {
        const stored = yield* storage.get(photoKey(id)).pipe(Effect.orDie)
        return Option.isSome(stored) ? stored.value.body : null
      })
      const setPhoto = Effect.fn("Users.setPhoto")(function*(id: UserId, image: Uint8Array | null) {
        const key = photoKey(id)
        yield* (image === null ? storage.delete(key) : storage.put(key, { body: image, contentType: "image/jpeg" }))
          .pipe(Effect.orDie)
      })

      return Users.of({ ensure, get, rename, photo, setPhoto })
    })
  )
}
