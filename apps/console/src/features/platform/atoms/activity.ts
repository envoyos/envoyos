/**
 * One app's recent runs, events and schedules, for its overview. Each list is filtered by the server.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Effect } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, type PreviewSource, previewView } from "../../../atoms/preview.ts"
import type { DisplayRecord } from "../../../lib/displayRecord.ts"
import { policyId } from "../model/application.ts"
import { applicationsAtom } from "./applications.ts"

// The overview panels render rows through the shared activity panel, which reads untyped entries.
const entries = (rows: ReadonlyArray<DisplayRecord>): ReadonlyArray<DisplayRecord> => rows

// Runs and events come as cursor pages. The overview shows the newest page only.
const newest = ({ items }: { readonly items: ReadonlyArray<DisplayRecord> }): ReadonlyArray<DisplayRecord> => items

// Preview fixtures name installed apps by slug, while the live API names them by installation ID.
const previewRows =
  (page: "runs" | "events" | "schedules", app: string) => (preview: PreviewSource, get: Atom.AtomContext) =>
    Effect.all([preview.list(previewView(page), get), get.result(applicationsAtom)]).pipe(
      Effect.map(([rows, apps]) => {
        const slug = apps.find((row) => policyId(row) === app)?.id ?? app
        return rows.filter((row) => row.app === app || row.app === slug)
      })
    )

/**
 * The newest runs of one app, keyed by its policy ID.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationRunsAtom = Atom.family((app: string) =>
  previewQuery(
    Atom.mapResult(
      EnvoyosApiClient.query("execution", "runs", {
        query: { app },
        reactivityKeys: queryKeys.runs.list,
        timeToLive: "1 minute"
      }),
      newest
    ),
    previewRows("runs", app)
  )
)

/**
 * The newest events of one app, keyed by its policy ID.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationEventsAtom = Atom.family((app: string) =>
  previewQuery(
    Atom.mapResult(
      EnvoyosApiClient.query("events", "list", {
        query: { app },
        reactivityKeys: queryKeys.events.list,
        timeToLive: "1 minute"
      }),
      newest
    ),
    previewRows("events", app)
  )
)

/**
 * The schedules of one app, keyed by its policy ID.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationSchedulesAtom = Atom.family((app: string) =>
  previewQuery(
    Atom.mapResult(
      EnvoyosApiClient.query("schedules", "list", {
        query: { app },
        reactivityKeys: queryKeys.schedules.list,
        timeToLive: "1 minute"
      }),
      entries
    ),
    previewRows("schedules", app)
  )
)
