/**
 * The generated `web/src/preview/handlers/access.ts`: which list a preview request reads, by the panel's session.
 * @stability unstable
 * @since 0.0.1
 */

/**
 * The generated `preview/handlers/access.ts`.
 * @internal
 */
export const access = `import * as Store from "@envoyos/preview/Store"
import { Forbidden } from "@envoyos/sdk/Errors"
import { Effect } from "effect"
import { HttpServerRequest } from "effect/http"

import { sharedList } from "../cast.ts"
import type { World } from "../world/world.ts"

// The sessions the panel offers. Guests hold a week-long grant to the shared list.
export const sessions = [
  { value: "owner", label: "Owner" },
  { value: "guest", label: "Guest who can edit " + sharedList },
  { value: "viewer", label: "Guest who can only read " + sharedList }
]

const grantLength = 7 * 24 * 60 * 60 * 1000

const named = (name: string) => /^[a-z][a-z0-9-]{0,47}$/.test(name) && !name.startsWith("test-")

export interface Access {
  readonly name: string
  readonly principal: string
  readonly owner: boolean
  readonly writable: boolean
  readonly expires: number | null
}

export const ownerAccess: Access = { name: "_private", principal: "owner", owner: true, writable: true, expires: null }

// The same rules as server/Workspace.ts: the owner opens any named list, a guest only the list their grant names.
export const access = Effect.gen(function*() {
  const request = yield* HttpServerRequest.HttpServerRequest
  const requested = new URLSearchParams(request.url.split("?")[1] ?? "").get("workspace")
  const { session } = yield* Store.settings

  if (session === "owner") {
    if (requested !== null && !named(requested)) return yield* new Forbidden()

    return { ...ownerAccess, name: requested ?? ownerAccess.name }
  }

  if (session !== "guest" && session !== "viewer") return yield* new Forbidden()
  if (requested !== null && requested !== sharedList) return yield* new Forbidden()

  const { now } = yield* Store.read<World>()

  return {
    name: sharedList,
    principal: session,
    owner: false,
    writable: session === "guest",
    expires: now + grantLength
  }
})
`
