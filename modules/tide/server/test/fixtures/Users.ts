import { Effect } from "effect"
import { Users } from "../../src/modules/users/Users.ts"

export const testClient = { address: "198.51.100.1", from: "Chrome on Mac" }

export const ownerFixture = Effect.gen(function*() {
  const user = yield* (yield* Users).ensure(crypto.randomUUID())
  return { user }
})
