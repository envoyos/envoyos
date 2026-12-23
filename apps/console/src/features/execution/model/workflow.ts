/**
 * Which workflow a run belongs to. A job is keyed by the app that declares it and its name, since two apps may
 * declare the same name.
 * @stability unstable
 * @since 0.0.1
 */
import { InstallationId } from "@envoyos/sdk/Identifiers"
import { Schema } from "effect"

const installed = Schema.is(InstallationId)

/**
 * The app that declares the job a run of `app` runs: the installation itself, or `system` for Core's own jobs, which
 * any built-in surface may submit.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const workflowApp = (app: string) => installed(app) ? app : "system"

/**
 * The workflow path segment of a job, `<app>/<name>`.
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export const workflowKey = (job: { readonly app: string; readonly name: string }) => job.app + "/" + job.name

/**
 * Whether `row` is a run or schedule of `job`.
 * @stability unstable
 * @category predicates
 * @since 0.0.1
 */
export const ofWorkflow =
  (job: { readonly app: string; readonly name: string }) => (row: { readonly job?: unknown; readonly app?: unknown }) =>
    row.job === job.name && typeof row.app === "string" && workflowApp(row.app) === job.app
