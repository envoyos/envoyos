/**
 * The platform pages' legacy projections. Platform routes own their data, but screens of other features still read
 * the applications and machines pages through the shared projection. They read the same atoms as the routes.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"

import type { Projection } from "../../../atoms/context.ts"
import { applicationsAtom } from "./applications.ts"
import { machinesAtom } from "./machines.ts"

/**
 * Read platform endpoints through the current grant.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const platformQueries = {
  "applications": (_view, get) => get.result(applicationsAtom),
  "deployments": () => Effect.succeed([]),
  "machines": (_view, get) => get.result(machinesAtom)
} satisfies Record<string, Projection>
