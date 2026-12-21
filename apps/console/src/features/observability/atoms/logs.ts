/**
 * Log history for the Logs page and a trace's logs.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { level, traceId, window } from "@envoyos/protocol/Telemetry"
import { Effect, Schema } from "effect"
import { Atom } from "effect/reactivity"

import { previewQuery, previewView } from "../../../atoms/preview.ts"
import { logRows } from "../model/logRows.ts"
import { SignalRow, type Signals } from "../model/signal.ts"
import { fromSources } from "./sources.ts"

/**
 * A log search. `app` is a comma list of app slugs; each app is one read.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const LogFilter = Schema.Struct({
  since: window,
  app: Schema.optionalKey(Schema.String),
  level: Schema.optionalKey(level),
  trace: Schema.optionalKey(traceId)
})

// Family keys are strings, so equal filters share one atom.
const filterKey = Schema.fromJsonString(LogFilter)
const encode = Schema.encodeSync(filterKey)
const decode = Schema.decodeSync(filterKey)

const readAtom = Atom.family((key: string) =>
  EnvoyosApiClient.query("telemetry", "logs", {
    query: decode(key),
    reactivityKeys: queryKeys.telemetry.list,
    timeToLive: "1 minute"
  })
)

function logReads({ app, ...filter }: typeof LogFilter.Type) {
  return (app?.split(",") ?? [undefined]).map((scope) => readAtom(encode(scope ? { ...filter, app: scope } : filter)))
}

const decodeRows = Schema.decodeUnknownEffect(Schema.Array(SignalRow))

const logsFamily = Atom.family((key: string) => {
  const filter = decode(key)
  const reads = logReads(filter)

  return previewQuery(
    fromSources(reads, (get) =>
      Effect.forEach(reads, (read) => get.result(read), { concurrency: "unbounded" }).pipe(
        Effect.map((responses): Signals => {
          const items = responses.flatMap(({ rows, source }) => rows.map((row) => ({ ...row, source })))

          if (responses.length > 1) items.sort((a, b) => b.at - a.at)

          return { rows: logRows(items), truncated: responses.some(({ truncated }) => truncated) }
        })
      )),
    (preview, get) =>
      preview.list({ ...previewView("logs"), ...filter }, get).pipe(
        Effect.flatMap((rows) => decodeRows(rows.map((row) => ({ source: "local", ...row })))),
        Effect.map((rows): Signals => ({ rows, truncated: false }))
      )
  )
})

/**
 * The newest logs that match `filter`, merged across its apps and newest first. Absent fields do not filter.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export function logsAtom({ since, app, level, trace }: {
  readonly since: typeof window.Type
  readonly app?: string | undefined
  readonly level?: typeof LogFilter.Type["level"] | undefined
  readonly trace?: string | undefined
}) {
  return logsFamily(encode({ since, ...app ? { app } : {}, ...level ? { level } : {}, ...trace ? { trace } : {} }))
}
