/**
 * One telemetry panel's sample per time window, shared by every screen that reads it.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { Panel } from "@envoyos/protocol/Telemetry"
import { Data } from "effect"
import { Atom } from "effect/reactivity"

import type { View } from "../../../lib/routeView.ts"

class SampleKey extends Data.Class<{ name: typeof Panel.Type; since: View["since"] }> {}

const samples = Atom.family(({ name, since }: SampleKey) =>
  EnvoyosApiClient.query("telemetry", name, {
    query: { since },
    reactivityKeys: queryKeys.telemetry.list
  })
)

/**
 * Overview and the full panel share one sample for a given time window.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function sampleAtom(name: typeof Panel.Type, since: View["since"]) {
  return samples(new SampleKey({ name, since }))
}
