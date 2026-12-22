/**
 * Host and process resource readings for the Resources page.
 * @stability unstable
 * @since 0.0.1
 */
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import type { View } from "../../../lib/routeView.ts"
import { sampleAtom } from "../../observability/atoms/samples.ts"
import { ResourceReading } from "../model/resourceReading.ts"

const decodeReadings = Schema.decodeUnknownEffect(Schema.Array(ResourceReading))

/**
 * One reading per measurement in the infrastructure panel for a time window.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const infrastructureAtom = Atom.family((since: View["since"]) =>
  previewQuery(
    Atom.mapResult(
      sampleAtom("infrastructure", since),
      ({ values, ...sample }): ReadonlyArray<ResourceReading> =>
        Object.entries(values).map(([name, value]) => ({ ...sample, name, value }))
    ),
    (preview, get) =>
      preview.list({ ...previewView("infrastructure"), since }, get).pipe(
        Effect.flatMap(decodeReadings),
        Effect.map((rows) => rows.filter((row) => row.name !== "Last sample"))
      )
  )
)
