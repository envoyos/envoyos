/**
 * Trace searches for the Traces page and the spans of one trace.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { type records, search, window } from "@envoyos/protocol/Telemetry"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import { SignalRow, type Signals } from "../model/signal.ts"
import { fromSources } from "./sources.ts"

/**
 * A trace search. `app` is a comma list of app slugs and `mode` may be `slow,failures`; each app and mode is one
 * read.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const TraceFilter = Schema.Struct({
  since: window,
  app: Schema.optionalKey(Schema.String),
  mode: Schema.Literals(["all", "slow", "failures", "slow,failures"])
})

const SearchQuery = Schema.Struct({ since: window, app: Schema.optionalKey(Schema.String), mode: search })

// Family keys are strings, so equal filters share one atom.
const filterKey = Schema.fromJsonString(TraceFilter)
const searchKey = Schema.fromJsonString(SearchQuery)
const decodeRows = Schema.decodeUnknownEffect(Schema.Array(SignalRow))

const searchAtom = Atom.family((key: string) =>
  EnvoyosApiClient.query("telemetry", "traces", {
    query: Schema.decodeSync(searchKey)(key),
    reactivityKeys: queryKeys.telemetry.list,
    timeToLive: "1 minute"
  })
)

function traceSearches({ since, app, mode }: typeof TraceFilter.Type) {
  const modes = mode === "slow,failures" ? (["slow", "failures"] as const) : [mode]

  return (app?.split(",") ?? [undefined]).flatMap((scope) =>
    modes.map((type) =>
      searchAtom(Schema.encodeSync(searchKey)(scope ? { since, app: scope, mode: type } : { since, mode: type }))
    )
  )
}

// Merge searches newest first and keep one root per trace, keyed by its span.
function mergeTraces(responses: ReadonlyArray<typeof records.Type>): Signals {
  const seen = new Set<string>()
  const items = responses.flatMap(({ rows, source }) => rows.map((row) => ({ ...row, source })))

  if (responses.length > 1) items.sort((a, b) => b.at - a.at)

  const rows = items.filter(({ trace }) => {
    if (!trace || responses.length === 1) return true
    if (seen.has(trace)) return false

    seen.add(trace)
    return true
  }).map((item, index) => ({ ...item, id: item.span ?? item.trace ?? String(index) }))

  return { rows, truncated: responses.some(({ truncated }) => truncated) }
}

const tracesFamily = Atom.family((key: string) => {
  const filter = Schema.decodeSync(filterKey)(key)
  const reads = traceSearches(filter)

  return previewQuery(
    fromSources(
      reads,
      (get) =>
        Effect.forEach(reads, (read) => get.result(read), { concurrency: "unbounded" }).pipe(Effect.map(mergeTraces))
    ),
    (preview, get) =>
      preview.list({ ...previewView("traces"), ...filter }, get).pipe(
        Effect.flatMap((rows) => decodeRows(rows.map((row) => ({ source: "local", ...row })))),
        Effect.map((rows): Signals => ({ rows, truncated: false }))
      )
  )
})

/**
 * The newest trace roots that match `filter`. Without `app` the search covers every app.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function tracesAtom({ since, app, mode }: {
  readonly since: typeof window.Type
  readonly app?: string | undefined
  readonly mode: typeof TraceFilter.Type["mode"]
}) {
  return tracesFamily(Schema.encodeSync(filterKey)({ since, mode, ...app ? { app } : {} }))
}

/**
 * Every span of trace `id` within the window, oldest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const traceAtom = Atom.family((id: string) =>
  Atom.family((since: typeof window.Type) =>
    previewQuery(
      Atom.mapResult(
        EnvoyosApiClient.query("telemetry", "trace", {
          params: { id },
          query: { since },
          reactivityKeys: queryKeys.telemetry.detail(id),
          timeToLive: "1 minute"
        }),
        ({ rows, source, truncated }): Signals => ({
          rows: rows.map((row, index) => ({ ...row, source, id: row.span ?? String(index) })),
          truncated
        })
      ),
      (preview, get) =>
        preview.list({ ...previewView("traces", id), since }, get).pipe(
          Effect.flatMap((rows) => decodeRows(rows.map((row) => ({ source: "local", ...row })))),
          Effect.map((rows): Signals => ({ rows, truncated: false }))
        )
    )
  )
)
