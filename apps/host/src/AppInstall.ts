/**
 * Install a catalog app from the single approval its catalog row carries.
 * @stability unstable
 * @since 0.0.1
 */
import type { DeploymentRequest, Review } from "@envoyos/protocol/Agent"
import { Effect, FileSystem } from "effect"

import type { OperatorHost } from "./AppOperator.ts"
import { bundledCatalog, catalog, review } from "./AppReview.ts"
import { tidePublisher } from "./AppSettings.ts"
import { HostStateInvalid, ReviewChanged } from "./HostError.ts"
import { applyPlan } from "./ManagedApps.ts"

type Plan = typeof Review.Type

/**
 * Whether a plan does more than the catalog row told the owner: it replaces an app, or touches another one.
 * @internal
 */
export const needsReview = (plan: Plan) =>
  plan.update || plan.reinstall || plan.uses.length > 0 || plan.requests.length > 0 || plan.warnings.length > 0

/**
 * Review and deploy the catalog release the owner named, with every permission its row listed. Returns the plan
 * instead when it needs a review of its own, so nothing the owner has not seen is applied.
 *
 * `keep` stores the plan before anything changes. An interrupted install passes it back as `kept` and continues.
 * @internal
 */
export const install = Effect.fn("Agent.install")(function*<E, R>(
  host: OperatorHost,
  request: Extract<typeof DeploymentRequest.Type, { action: "install" }>,
  kept: Plan | null,
  keep: (plan: Plan) => Effect.Effect<void, E, R>,
  source: { readonly file: string; readonly publisher: string } = { file: bundledCatalog, publisher: tidePublisher }
) {
  // The agent may also stop while it hands a plan to the owner. That one is still waiting for approval.
  if (kept?.digest === request.digest && !needsReview(kept)) {
    yield* applyPlan(host, kept, {}, true)

    return null
  }

  const fs = yield* FileSystem.FileSystem
  const offer = (yield* catalog(source.file, source.publisher)).find((item) => item.slug === request.slug)?.install
  if (offer?.digest !== request.digest) {
    return yield* new ReviewChanged({ message: "The offered release changed. Refresh and check it again." })
  }

  const plan = yield* review(host, {
    action: "review",
    source: yield* fs.readFileString(source.file).pipe(
      Effect.mapError(() => new HostStateInvalid({ message: "Cannot read the bundled release.", file: source.file }))
    ),
    grants: offer.optional,
    label: request.label
  })
  if (needsReview(plan)) return plan

  yield* keep(plan)
  yield* applyPlan(host, plan, {}, false)

  return null
})
