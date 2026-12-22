/**
 * Role grants bind an installed application's manifest to a primary profile and one optional fallback.
 * @stability unstable
 * @since 0.0.1
 */
import { installations } from "@envoyos/applications/Schema"
import type { Transaction } from "@envoyos/database/Database"
import * as Profiles from "@envoyos/protocol/ai/Profiles"
import { InstallationId, Uuid } from "@envoyos/sdk/Identifiers"
import { eq } from "drizzle-orm"
import { Effect, Equal, Schema } from "effect"

import { reject } from "./Errors.ts"

type Grant = NonNullable<typeof Profiles.Profile.Type["roles"]>[number]

/**
 * Whether an application name is an installed application's ID rather than a built-in caller.
 * @internal
 */
export const installed = Schema.is(Uuid)

const validate = Effect.fnUntraced(function*(
  tx: Transaction,
  grant: Grant,
  primary: typeof Profiles.Profile.Type,
  fallback?: typeof Profiles.Profile.Type
) {
  const { app, role } = grant

  if (grant.fallback && (!fallback?.enabled || fallback.name === primary.name)) return yield* reject("Invalid")
  if (fallback && primary.provider !== fallback.provider && !grant.allowCrossProvider) return yield* reject("Denied")

  const candidates = fallback ? [primary, fallback] : [primary]

  if (candidates.some((profile) => !Profiles.supports(profile, app, role))) return yield* reject("Invalid")
  if (candidates.some((profile) => profile.provider !== "ollama") && !grant.allowExternal) {
    return yield* reject("Denied")
  }
  if (!installed(app)) return

  const declared = yield* workload(tx, app, role)

  for (const profile of candidates) {
    if (
      declared.streaming && !profile.streaming || declared.tools && !profile.tools ||
      declared.modes.some((mode) => !profile.modes.includes(mode))
    ) return yield* reject("Invalid")
  }
})

/**
 * Reads the intelligence role an installed application's manifest declares and locks the installation row for
 * share. Fails with `Denied` when the application is not active, healthy and granted `intelligence.use`, or does not
 * declare the role.
 * @internal
 */
export const workload = Effect.fnUntraced(function*(tx: Transaction, app: string, role: string) {
  if (!Schema.is(InstallationId)(app)) return yield* reject("Denied")
  const [row] = yield* tx.select().from(installations).where(eq(installations.id, app)).for("share")

  if (!row?.credential || !row.healthy || row.status !== "active" || !row.grants.includes("intelligence.use")) {
    return yield* reject("Denied")
  }

  const declaration = row.release.manifest.intelligence?.find((item) => item.role === role)

  if (!declaration) return yield* reject("Denied")

  return declaration
})

/**
 * Checks a new profile revision against the owner's other profiles: no provider change under existing role
 * grants, only applications the caller can reach, one profile per application role and, when enabled, a valid
 * fallback for each grant.
 * Fails with `Conflict`, `Denied` or `Invalid`.
 * @internal
 */
export const validateRevision = Effect.fnUntraced(function*(
  tx: Transaction,
  apps: ReadonlyArray<string>,
  config: typeof Profiles.Profile.Type,
  previous: typeof Profiles.Profile.Type | undefined,
  profiles: ReadonlyArray<typeof Profiles.Profile.Type>
) {
  const others = profiles.filter((row) => row.name !== config.name)

  // A provider change would reuse approval for a different destination.
  if (
    previous && previous.provider !== config.provider && (
      previous.roles?.length || others.some((item) => item.roles?.some((role) => role.fallback === config.name))
    )
  ) return yield* reject("Conflict")

  if (config.apps.some((app) => !apps.includes(app))) return yield* reject("Denied")

  const seen = new Set<string>()
  for (const grant of config.roles ?? []) {
    const { app, role } = grant
    const key = JSON.stringify([app, role])
    if (seen.has(key)) return yield* reject("Conflict")
    seen.add(key)

    // Inactive grants cannot dispatch. Preserve them when editing unrelated assignments.
    if (!apps.includes(app)) {
      if (!previous?.roles?.some((old) => Equal.equals(old, grant))) return yield* reject("Denied")
      continue
    }

    if (config.enabled) yield* validate(tx, grant, config, others.find((row) => row.name === grant.fallback))
    if (others.some((row) => row.roles?.some((item) => item.app === app && item.role === role))) {
      return yield* reject("Conflict")
    }
  }
})
