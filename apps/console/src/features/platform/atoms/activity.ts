/**
 * One app's recent runs, events and schedules, for its overview. Each list is filtered by the server.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { Atom } from "effect/reactivity"

import type { DisplayRecord } from "../../../lib/displayRecord.ts"

// The overview panels render rows through the shared activity panel, which reads untyped entries.
const entries = (rows: ReadonlyArray<DisplayRecord>): ReadonlyArray<DisplayRecord> => rows

// Runs and events come as cursor pages. The overview shows the newest page only.
const newest = ({ items }: { readonly items: ReadonlyArray<DisplayRecord> }): ReadonlyArray<DisplayRecord> => items

/**
 * The newest runs of one app, keyed by its policy ID.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationRunsAtom = Atom.family((app: string) =>
  Atom.mapResult(
    EnvoyosApiClient.query("execution", "runs", {
      query: { app },
      reactivityKeys: queryKeys.runs.list,
      timeToLive: "1 minute"
    }),
    newest
  )
)

/**
 * The newest events of one app, keyed by its policy ID.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationEventsAtom = Atom.family((app: string) =>
  Atom.mapResult(
    EnvoyosApiClient.query("events", "list", {
      query: { app },
      reactivityKeys: queryKeys.events.list,
      timeToLive: "1 minute"
    }),
    newest
  )
)

/**
 * The schedules of one app, keyed by its policy ID.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const applicationSchedulesAtom = Atom.family((app: string) =>
  Atom.mapResult(
    EnvoyosApiClient.query("schedules", "list", {
      query: { app },
      reactivityKeys: queryKeys.schedules.list,
      timeToLive: "1 minute"
    }),
    entries
  )
)
