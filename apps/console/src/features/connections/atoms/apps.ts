/**
 * The apps a grant or a webhook can name.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import { platformQueries } from "../../platform/atoms/platform.ts"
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
export const serviceAppsAtom = previewQuery(
  Atom.make((get) =>
    platformQueries.applications(previewView("applications"), get).pipe(
      Effect.map((rows): ReadonlyArray<ServiceApp> => rows.map(serviceApp))
    )
  ),
  (preview, get) =>
    preview.list(previewView("applications"), get).pipe(
      Effect.map((rows): ReadonlyArray<ServiceApp> => rows.map(serviceApp))
    )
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
