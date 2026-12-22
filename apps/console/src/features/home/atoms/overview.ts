/**
 * The overview's readings, read in one request.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import type { View } from "../../../lib/routeView.ts"
import { OverviewPanel, overviewPanels, type Readings } from "../model/readings.ts"

// Preview rows carry a fixed trend in `readings`, so the cards draw a line without waiting for live samples.
const PreviewReading = Schema.Struct({
  id: OverviewPanel,
  freshness: Schema.Literals(["current", "stale", "unavailable"]),
  scope: Schema.Literals(["installation", "process", "axiom"]),
  collectedAt: Schema.NullOr(Schema.Number),
  values: Schema.Record(Schema.String, Schema.Number),
  readings: Schema.Array(Schema.Number)
})

const decodePreview = Schema.decodeUnknownEffect(Schema.Array(PreviewReading))

/**
 * Every overview card for one time window. A panel the server could not read is `unavailable` on its own, so one
 * slow source never fails the page. Only the server's Unauthorized handler signs the owner out.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const overviewAtom = Atom.family((since: View["since"]) =>
  previewQuery(
    Atom.mapResult(
      EnvoyosApiClient.query("telemetry", "readings", {
        query: { panels: overviewPanels, since },
        reactivityKeys: [...queryKeys.telemetry.list, ...queryKeys.home.list],
        timeToLive: "1 minute"
      }),
      (readings): Readings => readings
    ),
    (preview, get) =>
      preview.list({ ...previewView("overview"), since }, get).pipe(
        Effect.flatMap(decodePreview),
        Effect.map((rows): Readings => Object.fromEntries(rows.map(({ id, ...reading }) => [id, reading])))
      )
  )
)
