/**
 * Host and process resource readings for the Resources page.
 * @stability unstable
 * @since 0.0.1
 */
import { Atom } from "effect/reactivity"

import type { View } from "../../../lib/routeView.ts"
import { sampleAtom } from "../../observability/atoms/samples.ts"
import type { ResourceReading } from "../model/resourceReading.ts"

/**
 * One reading per measurement in the infrastructure panel for a time window.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const infrastructureAtom = Atom.family((since: View["since"]) =>
  Atom.mapResult(
    sampleAtom("infrastructure", since),
    ({ values, ...sample }): ReadonlyArray<ResourceReading> =>
      Object.entries(values).map(([name, value]) => ({ ...sample, name, value }))
  )
)
