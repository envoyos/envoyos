/**
 * Job submission and run inspection contracts.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { journalResolution, runJournal, runStatus, workerPolicy, workerStatus } from "@envoyos/protocol/Workflows"
import { Schema } from "effect"
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api"

import { operationErrors as error, uuid } from "./Contract.ts"
import { FreshSignIn, MemberSession, OwnerSession, Surface } from "./Security.ts"

const params = { id: uuid }
const key = Schema.String.check(Schema.isPattern(/^[A-Za-z0-9._:-]{1,160}$/))
const job = Schema.Struct({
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
  id: uuid,
  app: Schema.String,
  job: Schema.String,
  version: Schema.Int,
  status: runStatus,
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
  parent: Schema.NullOr(uuid)
})
const progress = Schema.Struct({
  run: uuid,
  sequence: Schema.Int,
  at: Schema.Int,
  state: runStatus,
  detail: Schema.String,
  actor: Schema.String,
  progress: Schema.Int
})
const attempt = Schema.Struct({
  run: uuid,
  generation: Schema.Int,
  machine: Schema.String,
  started: Schema.Int,
  finished: Schema.NullOr(Schema.Int),
  outcome: Schema.NullOr(Schema.String)
})
const approval = Schema.Struct({
  id: uuid,
  run: uuid,
  app: Schema.String,
  job: Schema.String,
  binding: Schema.NullOr(uuid),
  target: Schema.NullOr(uuid),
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
 * @category operations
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
      )
  ).middleware(MemberSession).annotate(Surface, app).annotate(OpenApi.Description, cookie(app))

/**
 * Creates the run reads of an application, scoped to the signed-in principal. The group is named `runs:<app>`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const applicationRuns = (app: string) =>
  HttpApiGroup.make("runs:" + app).add(
    HttpApiEndpoint.get("list", "/runs", { error, success: Schema.Array(run) }),
    HttpApiEndpoint.get("inspect", "/runs/:id", { params, error, success: run })
  ).middleware(MemberSession).annotate(Surface, app).annotate(OpenApi.Description, cookie(app))

/**
 * System operations for execution history, retries, signals and approval decisions.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const operations = HttpApiGroup.make("execution").add(
  HttpApiEndpoint.get("policies", "/system/worker-policies", {
    error,
    success: Schema.Array(Schema.Struct({ ...workerPolicy, app: uuid, name: Schema.String, dispatch: workerStatus }))
  }),
  HttpApiEndpoint.post("policy", "/system/worker-policies/:id", {
    params,
    payload: Schema.Struct(workerPolicy),
    error,
    success: Schema.Struct({ ...workerPolicy, app: uuid })
  }),
  HttpApiEndpoint.get("jobs", "/system/jobs", { error, success: Schema.Array(job) }),
  HttpApiEndpoint.get("job", "/system/jobs/:name", {
    params: { name: Schema.String },
    error,
    success: job
  }),
  HttpApiEndpoint.get("runs", "/system/runs", { error, success: Schema.Array(run) }),
  HttpApiEndpoint.get("inspect", "/system/runs/:id", { params, error, success: run }),
  HttpApiEndpoint.get("journal", "/system/runs/:id/journal", { params, error, success: runJournal }),
  HttpApiEndpoint.post("resolveJournal", "/system/runs/:id/resolve", {
    params,
    payload: journalResolution,
    error,
    success: Schema.Void
  }).middleware(FreshSignIn),
  HttpApiEndpoint.get("attempts", "/system/runs/:id/attempts", {
    params,
    error,
    success: Schema.Array(attempt)
  }),
  HttpApiEndpoint.get("progress", "/system/runs/:id/progress", {
    params,
    error,
    success: Schema.Array(progress)
  }),
  HttpApiEndpoint.post("cancel", "/system/runs/:id/cancel", { params, error, success: run }),
  HttpApiEndpoint.post("retry", "/system/runs/:id/retry", {
    params,
    error,
    payload: Schema.Struct({ key }),
    success: run
  }),
  HttpApiEndpoint.post("signal", "/system/runs/:id/signal", {
    params,
    error,
    payload: Schema.Struct({ generation: Schema.Int, kind: Schema.Literals(["continue", "confirmed", "absent"]) }),
    success: run
  }),
  HttpApiEndpoint.get("approvals", "/system/approvals", { error, success: Schema.Array(approval) }),
  HttpApiEndpoint.get("approval", "/system/approvals/:id", { params, error, success: approval }),
  HttpApiEndpoint.post("approve", "/system/approvals/:id/approve", decide),
  HttpApiEndpoint.post("reject", "/system/approvals/:id/reject", decide)
).middleware(OwnerSession)
