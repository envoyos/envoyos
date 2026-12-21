import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import type { panel } from "@envoyos/protocol/Telemetry"
import { Data } from "effect"
import { Atom } from "effect/reactivity"

import type { View } from "../lib/records.ts"

class SampleKey extends Data.Class<{ name: typeof panel.Type; since: View["since"] }> {}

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
export function sampleAtom(name: typeof panel.Type, since: View["since"]) {
  return samples(new SampleKey({ name, since }))
}

class ReadingsKey
  extends Data.Class<{ panels: readonly [typeof panel.Type, ...Array<typeof panel.Type>]; since: View["since"] }>
{}

const readings = Atom.family(({ panels, since }: ReadingsKey) =>
  EnvoyosApiClient.query("telemetry", "readings", {
    query: { panels, since },
    reactivityKeys: queryKeys.telemetry.list
  })
)

/**
 * Several panels in one request. A panel the server could not read is `unavailable` on its own.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function readingsAtom(panels: ReadingsKey["panels"], since: View["since"]) {
  return readings(new ReadingsKey({ panels, since }))
}
