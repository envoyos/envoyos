/**
 * Job submission and run inspection contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { JobStatus, JournalResolution, RunJournal, workerPolicy, WorkerStatus } from "@envoyos/protocol/Workflows"
import { InstallationId, RunId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { cursorPage, operationErrors as error, Uuid } from "./Contract.ts"
import { FreshSignIn, MemberSession, OwnerSession, Surface } from "./Security.ts"

const params = { id: Uuid }
const runParams = { id: RunId }
const key = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9._:-]{1,160}$/))
/**
 * One job the owner can run: Core's own or one an active app declares. Deadlines are in milliseconds.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const Job = Schema.Struct({
  app: Schema.String.annotate({
    description: "The installation id that declares the job, the same value its runs carry, or `system` for Core's own."
  }),
  name: Schema.String,
  scope: Schema.String,
  version: Schema.Int,
  group: Schema.String,
  concurrency: Schema.Int,
  attempts: Schema.Int,
  timeout: Schema.Int,
  priority: Schema.Int
})
const run = Schema.Struct({
  id: RunId,
  app: Schema.String,
  job: Schema.String,
  version: Schema.Int,
  status: JobStatus,
  journaled: Schema.Boolean,
  created: Schema.Int,
  updated: Schema.Int,
  deadline: Schema.Int,
  due: Schema.Int,
  priority: Schema.Int,
  generation: Schema.Int,
  progress: Schema.Int,
  sequence: Schema.Int,
  failures: Schema.Int,
  failure: Schema.NullOr(Schema.String),
  output: Schema.NullOr(Schema.Json).annotate({
    description: "Open by design: each job defines its own output, checked against the job's output schema."
  }),
  parent: Schema.NullOr(RunId),
  caller: Schema.optionalKey(
    Schema.Struct({
      installation: InstallationId,
      app: Schema.NullOr(Schema.String),
      name: Schema.NullOr(Schema.String)
    })
      .annotate({ description: "The app that called this run, when another app called it. Null once it is removed." })
  )
})
const progress = Schema.Struct({
  run: RunId,
  sequence: Schema.Int,
  at: Schema.Int,
  state: JobStatus,
  detail: Schema.String,
  actor: Schema.String,
  progress: Schema.Int
})
const attempt = Schema.Struct({
  run: RunId,
  generation: Schema.Int,
  machine: Schema.String,
  started: Schema.Int,
  finished: Schema.NullOr(Schema.Int),
  outcome: Schema.NullOr(Schema.String)
})
const approval = Schema.Struct({
  id: Uuid,
  run: RunId,
  app: Schema.String,
  job: Schema.String,
  binding: Schema.NullOr(Uuid),
  target: Schema.NullOr(Uuid),
  digest: Schema.String,
  expires: Schema.Int,
  decision: Schema.NullOr(Schema.String)
})
const decide = {
  params,
  error,
  payload: Schema.Struct({ digest: Schema.NonEmptyString }),
  success: run
}

const cookie = (app: string) => "Send the __Host-" + app + " session cookie, and x-csrf on POST."

/**
 * Creates the submission endpoint of an application, with a caller-supplied replay key. The owner and admitted
 * guests may submit. The `system` surface admits no guest. The group is named `submission:<app>`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const submissions = (app: string) =>
  HttpApiGroup.make("submission:" + app).add(
    HttpApiEndpoint.post("submit", "/jobs/:name/run", {
      params: { name: Schema.String },
      error,
      payload: Schema.Struct({
        key,
        input: Schema.Json.annotate({
          description: "Open by design: checked against the input schema of the named job."
        }),
        priority: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 4 })))
      }),
      success: run
    })
      .annotate(
        OpenApi.Description,
        "Reuse a key only for identical input. Priority ranges from 0 (background) through 4 (critical)."
      ).annotate(OpenApi.Summary, "Submit a job run with a replay key")
  ).middleware(MemberSession).annotate(Surface, app).annotate(OpenApi.Description, cookie(app))

/**
 * Creates the run reads of an application, scoped to the signed-in principal. The group is named `runs:<app>`.
 *
 * @stability unstable
 * @category constructors
 * @since 0.0.1
 */
export const applicationRuns = (app: string) =>
  HttpApiGroup.make("runs:" + app).add(
    HttpApiEndpoint.get("list", "/runs", { error, success: Schema.Array(run) }).annotate(
      OpenApi.Summary,
      "List the caller's runs"
    ),
    HttpApiEndpoint.get("inspect", "/runs/:id", { params: runParams, error, success: run }).annotate(
      OpenApi.Summary,
      "Read one of the caller's runs"
    )
  ).middleware(MemberSession).annotate(Surface, app).annotate(OpenApi.Description, cookie(app))

/**
 * System operations for execution history, retries, signals and approval decisions.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export const execution = HttpApiGroup.make("execution").add(
  HttpApiEndpoint.get("policies", "/system/worker-policies", {
    error,
    success: Schema.Array(Schema.Struct({ ...workerPolicy, app: Uuid, name: Schema.String, dispatch: WorkerStatus }))
  }).annotate(OpenApi.Summary, "List worker policies for each job"),
  HttpApiEndpoint.post("policy", "/system/worker-policies/:id", {
    params,
    payload: Schema.Struct(workerPolicy),
    error,
    success: Schema.Struct({ ...workerPolicy, app: Uuid })
  }).annotate(OpenApi.Summary, "Update a job's worker policy"),
  HttpApiEndpoint.get("jobs", "/system/jobs", { error, success: Schema.Array(Job) }).annotate(
    OpenApi.Summary,
    "List Core's jobs and every active app's declared jobs"
  ),
  HttpApiEndpoint.get("job", "/system/jobs/:app/:name", {
    params: { app: Schema.String, name: Schema.String },
    error,
    success: Job
  }).annotate(OpenApi.Summary, "Read one job of an app, or of `system`"),
  HttpApiEndpoint.get("runs", "/system/runs", {
    query: {
      before: Schema.optionalKey(RunId),
      app: Schema.optionalKey(Schema.NonEmptyString),
      status: Schema.optionalKey(Schema.Literal("unfinished")).annotate({
        description: "`unfinished` keeps only the runs that have not completed, failed, been cancelled or timed out."
      })
    },
    error,
    success: cursorPage(run)
  }).annotate(OpenApi.Summary, "List runs, 100 per page, newest first, optionally for one app or unfinished only"),
  HttpApiEndpoint.get("inspect", "/system/runs/:id", { params: runParams, error, success: run }).annotate(
    OpenApi.Summary,
    "Read one run"
  ),
  HttpApiEndpoint.get("journal", "/system/runs/:id/journal", { params: runParams, error, success: RunJournal })
    .annotate(
      OpenApi.Summary,
      "Read a run's journal"
    ),
  HttpApiEndpoint.post("resolveJournal", "/system/runs/:id/resolve", {
    params: runParams,
    payload: JournalResolution,
    error,
    success: Schema.Void
  }).middleware(FreshSignIn).annotate(OpenApi.Summary, "Resolve a run's journal conflict"),
  HttpApiEndpoint.get("attempts", "/system/runs/:id/attempts", {
    params: runParams,
    error,
    success: Schema.Array(attempt)
  }).annotate(OpenApi.Summary, "List a run's attempts"),
  HttpApiEndpoint.get("progress", "/system/runs/:id/progress", {
    params: runParams,
    error,
    success: Schema.Array(progress)
  }).annotate(OpenApi.Summary, "List a run's progress events"),
  HttpApiEndpoint.post("cancel", "/system/runs/:id/cancel", { params: runParams, error, success: run }).annotate(
    OpenApi.Summary,
    "Cancel a run"
  ),
  HttpApiEndpoint.post("retry", "/system/runs/:id/retry", {
    params: runParams,
    error,
    payload: Schema.Struct({ key }),
    success: run
  }).annotate(OpenApi.Summary, "Retry a run with a new replay key"),
  HttpApiEndpoint.post("signal", "/system/runs/:id/signal", {
    params: runParams,
    error,
    payload: Schema.Struct({ generation: Schema.Int, kind: Schema.Literals(["continue", "confirmed", "absent"]) }),
    success: run
  }).annotate(OpenApi.Summary, "Send a signal to a waiting run"),
  HttpApiEndpoint.get("approvals", "/system/approvals", { error, success: Schema.Array(approval) }).annotate(
    OpenApi.Summary,
    "List pending approvals"
  ),
  HttpApiEndpoint.get("approval", "/system/approvals/:id", { params, error, success: approval }).annotate(
    OpenApi.Summary,
    "Read one approval"
  ),
  HttpApiEndpoint.post("approve", "/system/approvals/:id/approve", decide).annotate(OpenApi.Summary, "Approve a run"),
  HttpApiEndpoint.post("reject", "/system/approvals/:id/reject", decide).annotate(OpenApi.Summary, "Reject a run")
).middleware(OwnerSession)
