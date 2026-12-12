/**
 * @since 0.0.1
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as Schema from "effect/Schema"
import { Authentication } from "../Auth.ts"
import { Conflict, Forbidden, NotFound } from "../Errors.ts"
import { Experiment, ExperimentState, ExperimentStatus } from "../experiments/Experiment.ts"
import { AccountId, ExperimentId } from "../Ids.ts"

/**
 * An experiment and how its arms stand.
 *
 * @stability unstable
 * @category models
 * @since 0.0.1
 */
export class ExperimentDetail
  extends Schema.Class<ExperimentDetail>("@envoyos/tide-domain/api/ExperimentsApi/ExperimentDetail")({
    experiment: Experiment,
    state: ExperimentState
  })
{}

/**
 * The user's experiments, running first: one in full with its arms' state, and abandoning one that runs. Agents start
 * and finish them over MCP; the owner can stop one. Reads take `read`, abandoning `write`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.1
 */
export class ExperimentsApi extends HttpApiGroup.make("experiments").add(
  HttpApiEndpoint.get("list", "/experiments", {
    query: { account: Schema.optionalKey(AccountId), status: Schema.optionalKey(ExperimentStatus) },
    success: Schema.Array(Experiment),
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.get("get", "/experiments/:id", {
    params: { id: ExperimentId },
    success: ExperimentDetail,
    error: [Forbidden, NotFound]
  }),
  HttpApiEndpoint.post("abandon", "/experiments/:id/abandon", {
    params: { id: ExperimentId },
    success: Experiment,
    error: [Forbidden, NotFound, Conflict]
  })
).middleware(Authentication) {}
