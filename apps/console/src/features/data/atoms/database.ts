/**
 * The shared PostgreSQL readings for the Database page.
 * @stability unstable
 * @since 0.0.1
 */
import { panelSummary } from "@envoyos/protocol/Telemetry"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import type { View } from "../../../lib/routeView.ts"
import { sampleAtom } from "../../observability/atoms/samples.ts"

const decodeSummary = Schema.decodeUnknownEffect(panelSummary)

/**
 * The database panel for one time window. It shares its request with the overview's database reading. Preview reads
 * its readings as current values.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const databaseAtom = Atom.family((since: View["since"]) =>
  previewQuery(sampleAtom("database", since), (preview, get) =>
    preview.list(previewView("database"), get).pipe(
      Effect.flatMap((rows) =>
        decodeSummary({
          panel: "database",
          scope: "installation",
          from: 0,
          to: 0,
          freshness: "current",
          collectedAt: null,
          values: Object.fromEntries(rows.map((row) => [String(row.name), Number(row.value)]))
        })
      )
    ))
)
