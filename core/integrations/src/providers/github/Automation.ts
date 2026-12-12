/**
 * GitHub Actions inspections and explicit run controls.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { title } from "../Contract.ts"
import { number, page, repository } from "./Adapter.ts"

const run = Schema.Struct({ run: number })

/**
 * Workflow, run, job and artifact metadata. Download links never drive another request.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const automation = [
  repository("workflows.list", "List GitHub Actions workflows.", "Actions: Read", "read", page, (query) => ({
    path: "/actions/workflows",
    query
  })),

  repository(
    "runs.list",
    "List workflow runs by branch or head revision.",
    "Actions: Read",
    "read",
    Schema.Struct({
      ...page.fields,
      branch: Schema.optionalKey(title),
      head_sha: Schema.optionalKey(title)
    }),
    (query) => ({ path: "/actions/runs", query })
  ),

  repository("runs.get", "Inspect a workflow run.", "Actions: Read", "read", run, ({ run }) => ({
    path: "/actions/runs/" + run
  })),

  repository(
    "runs.jobs",
    "List jobs and steps in a workflow run.",
    "Actions: Read",
    "read",
    Schema.Struct({ run: number, ...page.fields }),
    ({ run, ...query }) => ({ path: "/actions/runs/" + run + "/jobs", query })
  ),

  repository(
    "runs.artifacts",
    "List artifacts for a workflow run.",
    "Actions: Read",
    "read",
    Schema.Struct({ run: number, ...page.fields }),
    ({ run, ...query }) => ({ path: "/actions/runs/" + run + "/artifacts", query })
  ),

  repository("runs.cancel", "Cancel a workflow run.", "Actions: Write", "write", run, ({ run }) => ({
    method: "POST",
    path: "/actions/runs/" + run + "/cancel"
  })),

  repository("runs.rerun", "Rerun all workflow jobs.", "Actions: Write", "write", run, ({ run }) => ({
    method: "POST",
    path: "/actions/runs/" + run + "/rerun"
  })),

  repository("runs.retryFailed", "Rerun failed jobs.", "Actions: Write", "write", run, ({ run }) => ({
    method: "POST",
    path: "/actions/runs/" + run + "/rerun-failed-jobs"
  }))
]
