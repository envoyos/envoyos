/**
 * Runs, their history and journal, and the writes on one run.
 * @stability unstable
 * @since 0.0.1
 */
import { EnvoyosApiClient } from "@envoyos/client/Atoms"
import { queryKeys } from "@envoyos/client/QueryKeys"
import { type journalResolution, runJournal } from "@envoyos/protocol/Workflows"
import { Missing } from "@envoyos/sdk/Errors"
import { RunId } from "@envoyos/sdk/Identifiers"
import { Effect, Option, Schema } from "effect"
import { type AsyncResult, Atom } from "effect/reactivity"

import { endpointWrite } from "../../../atoms/endpointWrite.ts"
import { previewQuery, type PreviewSource, previewView, previewWrite } from "../../../atoms/preview.ts"
import { Run, RunEvent, type RunsPage } from "../model/run.ts"
import { unfinished } from "../model/runStatus.ts"

const decodeRuns = Schema.decodeUnknownEffect(Schema.Array(Run))
const decodeHistory = Schema.decodeUnknownEffect(Schema.Array(RunEvent))
const decodeJournal = Schema.decodeUnknownEffect(runJournal)

// Route params and cursors are plain strings. A malformed one reads as a missing run and never reaches the server.
const decodeId = Schema.decodeUnknownOption(RunId)

const missingAtom = Atom.make(Effect.fail(new Missing({})))

function byRunId<A, E>(id: string, read: (id: RunId) => Atom.Atom<AsyncResult.AsyncResult<A, E>>) {
  return Option.match(decodeId(id), { onNone: () => missingAtom, onSome: read })
}

// A combined read refreshes the endpoint atoms it reads, so Retry refetches them instead of reusing their results.
function refreshing<A, E>(
  atom: Atom.Atom<AsyncResult.AsyncResult<A, E>>,
  sources: ReadonlyArray<Atom.Atom<unknown>>
): Atom.Atom<AsyncResult.AsyncResult<A, E>> {
  return Atom.readable((get) => get(atom), (refresh) => {
    for (const source of sources) refresh(source)
  })
}

const previewRuns = (preview: PreviewSource, get: Atom.AtomContext, before: string) =>
  preview.list({ ...previewView("runs"), before }, get).pipe(Effect.flatMap(decodeRuns))

const pageAtom = Atom.family((before: RunId | "") =>
  EnvoyosApiClient.query("execution", "runs", {
    query: before ? { before } : {},
    reactivityKeys: queryKeys.runs.list,
    timeToLive: "1 minute"
  })
)

const inspectAtom = Atom.family((id: RunId) =>
  EnvoyosApiClient.query("execution", "inspect", {
    params: { id },
    reactivityKeys: queryKeys.runs.detail(id),
    timeToLive: "1 minute"
  })
)

const historyAtom = Atom.family((id: RunId) => {
  const attempts = EnvoyosApiClient.query("execution", "attempts", {
    params: { id },
    reactivityKeys: queryKeys.runs.detail(id),
    timeToLive: "1 minute"
  })
  const progress = EnvoyosApiClient.query("execution", "progress", {
    params: { id },
    reactivityKeys: queryKeys.runs.detail(id),
    timeToLive: "1 minute"
  })
  const origin = EnvoyosApiClient.query("dashboard", "runOrigin", {
    params: { id },
    reactivityKeys: queryKeys.runs.detail(id),
    timeToLive: "1 minute"
  })
  const timeline = Atom.make(Effect.fnUntraced(function*(get) {
    const [tried, updates, started] = yield* Effect.all([
      get.result(attempts),
      get.result(progress),
      get.result(origin)
    ], { concurrency: "unbounded" })
    const steps = [...tried.map((attempt) => ({ ...attempt, at: attempt.started })), ...updates]

    return [...started, ...steps.sort((left, right) => left.at - right.at)]
  }))

  return refreshing(timeline, [attempts, progress, origin])
})

const journalReadAtom = Atom.family((id: RunId) =>
  EnvoyosApiClient.query("execution", "journal", {
    params: { id },
    reactivityKeys: queryKeys.runs.detail(id),
    timeToLive: "1 minute"
  })
)

/**
 * One page of runs, newest first. Pass `""` for the first page, or the previous page's `next`.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const runsAtom = Atom.family((before: string) =>
  previewQuery<RunsPage, unknown>(
    before ? byRunId(before, pageAtom) : pageAtom(""),
    (preview, get) => previewRuns(preview, get, before).pipe(Effect.map((items) => ({ items, next: null })))
  )
)

/**
 * The newest runs that still wait for a worker or run on one.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const queuedRunsAtom = Atom.mapResult(
  runsAtom(""),
  (page): ReadonlyArray<Run> => page.items.filter((run) => unfinished(run.status))
)

/**
 * One run, read directly so a run outside the first page still opens.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const runAtom = Atom.family((id: string) =>
  previewQuery<Run, unknown>(
    byRunId(id, inspectAtom),
    (preview, get) =>
      previewRuns(preview, get, "").pipe(
        Effect.flatMap((runs) => Effect.fromNullishOr(runs.find((run) => run.id === id)))
      )
  )
)

/**
 * The trace that started a run, its attempts and its progress updates, oldest first.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const runHistoryAtom = Atom.family((id: string) =>
  previewQuery<ReadonlyArray<RunEvent>, unknown>(
    byRunId(id, historyAtom),
    (preview, get) => preview.detail(previewView("runs", id), get).pipe(Effect.flatMap(decodeHistory))
  )
)

/**
 * The saved steps of a journaled run.
 * @stability unstable
 * @category queries
 * @since 0.0.1
 */
export const journalAtom = Atom.family((id: string) =>
  previewQuery(
    byRunId(id, journalReadAtom),
    (preview, get) =>
      preview.detail({ ...previewView("runs", id), journalGeneration: 0 }, get).pipe(
        Effect.flatMap((rows) => decodeJournal(rows[0]))
      )
  )
)

// Preview writes change the fixture world, not the server, so the run's preview reads load it again.
const refreshPreview = (get: Atom.FnContext, id: string) =>
  Effect.sync(() => {
    get.refresh(runsAtom(""))
    get.refresh(runAtom(id))
    get.refresh(journalAtom(id))
  })

const previewRow = (id: string, fields: Readonly<Record<string, unknown>> = {}) => ({
  row: { id, ...fields },
  params: { id },
  key: crypto.randomUUID(),
  value: ""
})

/**
 * Start a failed, cancelled or timed out run again. The key names this attempt of this generation, so a repeated
 * submit never starts two runs. Succeeds with the new run's ID. Preview retries the run in place, so it has none.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const retryRun = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<{ readonly generation: number }>()(
      Effect.fnUntraced(function*({ generation }) {
        const client = yield* EnvoyosApiClient
        const run = yield* client.execution.retry({
          params: { id: RunId.make(id) },
          payload: { key: "console:" + id + ":" + generation }
        }).pipe(endpointWrite(queryKeys.runs.changed(id)))

        return Option.some<string>(run.id)
      })
    ),
    (_input, preview, get) =>
      preview.write("retry")(previewRow(id), get).pipe(
        Effect.andThen(refreshPreview(get, id)),
        Effect.as(Option.none<string>())
      )
  ).pipe(Atom.setIdleTTL(0))
)

/**
 * Ask a waiting or running run to stop.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const cancelRun = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<void>()(
      Effect.fnUntraced(function*() {
        const client = yield* EnvoyosApiClient

        yield* client.execution.cancel({ params: { id: RunId.make(id) } }).pipe(
          endpointWrite(queryKeys.runs.changed(id))
        )
      })
    ),
    (_input, preview, get) => preview.write("cancel")(previewRow(id), get).pipe(Effect.andThen(refreshPreview(get, id)))
  ).pipe(Atom.setIdleTTL(0))
)

const journalActions = { confirm: "confirmStep", retry: "retryStep", cancel: "cancelWorkflow" } as const

/**
 * Settle an uncertain journal step: confirm it, retry it or stop the workflow. The generation fences a decision made
 * on an outdated journal.
 * @stability unstable
 * @category mutations
 * @since 0.0.1
 */
export const resolveJournal = Atom.family((id: string) =>
  previewWrite(
    EnvoyosApiClient.runtime.fn<typeof journalResolution.Type>()(
      Effect.fnUntraced(function*(payload) {
        const client = yield* EnvoyosApiClient

        yield* client.execution.resolveJournal({ params: { id: RunId.make(id) }, payload }).pipe(
          endpointWrite(queryKeys.runs.changed(id))
        )
      })
    ),
    ({ generation, decision }, preview, get) =>
      preview.write(journalActions[decision])(previewRow(id, { generation }), get).pipe(
        Effect.andThen(refreshPreview(get, id))
      )
  ).pipe(Atom.setIdleTTL(0))
)
