/**
 * Default profiles: which roles they serve without a stored assignment. Reads derive these grants, so an app installed
 * after the owner chose a default gets a working model at once.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import type { Database, Transaction } from "@envoyos/database/Database"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import { eq } from "drizzle-orm"
import { Effect } from "effect"

type Config = typeof Profiles.Profile.Type
type Role = { readonly app: string; readonly role: string }

const same = (left: Role) => (right: Role) => left.app === right.app && left.role === right.role

/**
 * Every role that needs a model now: those of the platform, and those each active app with `intelligence.use` declares.
 *
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const workloads = Effect.fnUntraced(function*(db: Transaction | Database["Service"]) {
  const rows = yield* db.select({
    id: installations.id,
    grants: installations.grants,
    release: installations.release
  }).from(installations).where(eq(installations.status, "active"))

  const declared = rows.filter((row) => row.grants.includes("intelligence.use")).flatMap((row) =>
    (row.release.manifest.intelligence ?? []).map(({ role, modes, streaming, tools }): Profiles.Workload => ({
      app: row.id,
      role,
      modes,
      streaming,
      tools
    }))
  )

  return [...Profiles.workloads, ...declared]
})

/**
 * Whether a profile can do everything a role needs.
 *
 * @internal
 */
export const covers = (profile: Config, workload: Profiles.Workload) =>
  Profiles.supports(profile, workload.app, workload.role) &&
  (!workload.streaming || profile.streaming) && (!workload.tools || profile.tools === true) &&
  workload.modes.every((mode) => profile.modes.includes(mode))

/**
 * Adds the grants the default profiles derive. A stored assignment always wins, even on a disabled profile, and a
 * declined role stays off. A role the default profile cannot serve gets no grant.
 *
 * @stability unstable
 * @category combinators
 * @since 0.0.1
 */
export const expand = <A extends Config>(
  items: ReadonlyArray<A>,
  needs: ReadonlyArray<Profiles.Workload>
): ReadonlyArray<A & { readonly roles: NonNullable<Config["roles"]> }> => {
  const taken = items.flatMap((item): ReadonlyArray<Role> => [...item.roles ?? [], ...item.declined ?? []])
  const open = needs.filter((need) => !taken.some(same(need)))

  return items.map((item) => ({
    ...item,
    roles: [
      ...item.roles ?? [],
      ...(item.default && item.enabled ? open : []).filter((need) =>
        Profiles.tierOf(need) === item.default && covers(item, need)
      ).map(({ app, role }) => ({ app, role, allowExternal: true, derived: true }))
    ]
  }))
}

/**
 * What to store for an owner's save over `previous`, whose roles include the derived ones. Derived grants are dropped,
 * and one the save left out is recorded as declined, because the owner turned it off.
 *
 * @internal
 */
export const settle = (input: Config, previous: Config | undefined): Config => {
  const inherited = (previous?.roles ?? []).filter((role) => role.derived)
  const {
    default: tier = previous?.default,
    declined = previous?.declined ?? [],
    // An address belongs to its provider.
    baseUrl = previous?.provider === input.provider ? previous.baseUrl : undefined,
    ...rest
  } = input

  // A form can send a derived grant back without its mark. Only an added option makes it the owner's own assignment.
  const roles = input.roles?.filter((role) =>
    !role.derived && (role.fallback || role.allowCrossProvider || !inherited.some(same(role)))
  )
  const removed = input.roles && tier
    ? inherited.filter((role) => !input.roles?.some(same(role))).map(({ app, role }) => ({ app, role }))
    : []
  const off = [...declined.filter((item) => !roles?.some(same(item))), ...removed]

  return {
    ...rest,
    ...roles && { roles },
    ...tier && { default: tier },
    ...off.length && { declined: off },
    ...baseUrl && { baseUrl }
  }
}
