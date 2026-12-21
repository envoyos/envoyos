/**
 * Registered and installed apps for Applications, the shell's app identities and app pickers.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import { ApplicationRow, applicationRows } from "../model/application.ts"

const registeredAtom = EnvoyosApiClient.query("system", "applications", {
  reactivityKeys: queryKeys.platform.list,
  timeToLive: "1 minute"
})

/**
 * Installed apps as the server records them. Live mode only.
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

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(ApplicationRow))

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
export const applicationsAtom = previewQuery(
  Atom.readable((get) => get(combinedAtom), (refresh) => {
    refresh(registeredAtom)
    refresh(installedAtom)
  }),
  (preview, get) => preview.list(previewView("applications"), get).pipe(Effect.flatMap(decodeRows))
)

/**
 * One app by slug. The value is `undefined` when no app has this slug.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationAtom = Atom.family((slug: string) =>
  Atom.mapResult(applicationsAtom, (rows) => rows.find((row) => row.id === slug))
)
