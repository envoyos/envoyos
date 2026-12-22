/**
 * The apps a grant or a webhook can name.
 * @stability unstable
 * @since 0.0.1
 */
import { Atom } from "effect/reactivity"

import { applicationsAtom } from "../../platform/atoms/applications.ts"
import { serviceApp } from "../../platform/model/serviceApp.ts"

/**
 * One app as a picker shows it. `installation` is absent for a static app, which is always available.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export type ServiceApp = ReturnType<typeof serviceApp>

/**
 * Every static and installed app of the owner.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const serviceAppsAtom = Atom.mapResult(
  applicationsAtom,
  (rows): ReadonlyArray<ServiceApp> => rows.map(serviceApp)
)

/**
 * Whether `app` may call connected accounts: a static app always may, an installed one when it is active, healthy
 * and granted `connections.execute`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export function canUseAccounts({ installation }: ServiceApp): boolean {
  return !installation ||
    installation.status === "active" && installation.healthy && installation.grants.includes("connections.execute")
}
