/**
 * Registered and installed apps for Applications, the shell's app identities and app pickers.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { applicationRows } from "../model/application.ts"

/**
 * Registered apps and active installations, as the server lists them for discovery.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const registeredAtom = EnvoyosApiClient.query("system", "applications", {
  reactivityKeys: queryKeys.platform.list,
  timeToLive: "1 minute"
})

/**
 * Installed apps as the server records them.
 * @stability unstable
 * @category atoms
 * @since 0.0.1
 */
export const installedAtom = EnvoyosApiClient.query("installations", "list", {
  reactivityKeys: queryKeys.platform.list,
  timeToLive: "1 minute"
})

const combinedAtom = Atom.make((get) =>
  Effect.all([get.result(registeredAtom), get.result(installedAtom)], { concurrency: "unbounded" }).pipe(
    Effect.map(([registered, installed]) => applicationRows(registered, installed))
  )
)

/**
 * Every app the owner can manage. Refresh refetches both endpoints, not only the merge.
 *
 * ```tsx
 * import { useAtomValue } from "@envoyos/react/Runtime"
 * import { applicationsAtom } from "./features/platform/atoms/applications.ts"
 *
 * const result = useAtomValue(applicationsAtom)
 * ```
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationsAtom = Atom.readable((get) => get(combinedAtom), (refresh) => {
  refresh(registeredAtom)
  refresh(installedAtom)
})

/**
 * One app by slug. The value is `undefined` when no app has this slug.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationAtom = Atom.family((slug: string) =>
  Atom.mapResult(applicationsAtom, (rows) => rows.find((row) => row.id === slug))
)
