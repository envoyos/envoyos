/**
 * What the agent's tools fail with: the services' own tagged errors, sent to the agent as an error result.
 *
 * @since 0.0.1
 */
import * as Schema from "effect/Schema"
import {
  Conflict,
  CycleRunning,
  Forbidden,
  InvalidRequest,
  NotEnoughSignals,
  NotFound,
  Unavailable
} from "../Errors.ts"

/**
 * Every failure a tool can return. What to do on each lives in the tools' descriptions.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.1
 */
export const ToolFailure = Schema.Union([
  NotFound,
  InvalidRequest,
  Conflict,
  Forbidden,
  Unavailable,
  CycleRunning,
  NotEnoughSignals
])
