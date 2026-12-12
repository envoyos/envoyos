/**
 * Deployment history, checks and production controls on the selected Vercel project.
 *
 * @stability unstable
 * @since 0.0.1
 */
import { Schema } from "effect"

import { empty, identifier, title } from "../Contract.ts"
import { page, project } from "./Adapter.ts"

const deployment = Schema.Struct({ deployment: Schema.String.check(Schema.isPattern(/^dpl_[A-Za-z0-9]+$/)) })

const check = Schema.Struct({ check: identifier })

/**
 * Promotion, rollback and serving changes require separate approvals.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const deployments = [
  project(
    "deployments.list",
    "List project deployments and filter by branch or state.",
    "read",
    Schema.Struct({
      ...page.fields,
      branch: Schema.optionalKey(title),
      state: Schema.optionalKey(Schema.Literals(["BUILDING", "CANCELED", "ERROR", "INITIALIZING", "QUEUED", "READY"]))
    }),
    (projectId, filters) => ({ path: "/v7/deployments", query: { ...filters, projectId } })
  ),

  project(
    "deployments.promote",
    "Promote a project deployment to production.",
    "publish",
    deployment,
    (id, { deployment }) => ({ method: "POST", path: "/v10/projects/" + id + "/promote/" + deployment })
  ),

  project(
    "deployments.rollback",
    "Roll back to a specific project deployment.",
    "publish",
    deployment,
    (id, { deployment }) => ({ method: "POST", path: "/v1/projects/" + id + "/rollback/" + deployment })
  ),

  project("releases.status", "Inspect the current rolling release.", "read", empty, (id) => ({
    path: "/v1/projects/" + id + "/rolling-release"
  })),

  project("releases.configuration", "Read rolling release configuration.", "read", empty, (id) => ({
    path: "/v1/projects/" + id + "/rolling-release/config"
  })),

  project("checks.list", "List project checks.", "read", empty, (id) => ({ path: "/v2/projects/" + id + "/checks" })),

  project("checks.get", "Inspect an individual check.", "read", check, (id, { check }) => ({
    path: "/v2/projects/" + id + "/checks/" + check
  })),

  project("checks.runs", "List runs of a project check.", "read", check, (id, { check }) => ({
    path: "/v2/projects/" + id + "/checks/" + check + "/runs"
  })),

  project("project.pause", "Pause serving deployments for this project.", "write", empty, (id) => ({
    method: "POST",
    path: "/v1/projects/" + id + "/pause"
  })),

  project("project.resume", "Resume serving deployments for this project.", "write", empty, (id) => ({
    method: "POST",
    path: "/v1/projects/" + id + "/unpause"
  })),

  project("members.list", "List members assigned to the project.", "read", page, (id, query) => ({
    path: "/v1/projects/" + id + "/members",
    query
  }))
]
