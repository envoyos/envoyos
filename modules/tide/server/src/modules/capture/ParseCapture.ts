import type { CaptureId, UserId } from "@envoyos/tide-domain/Ids"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import * as Activity from "effect/workflow/Activity"
import * as Workflow from "effect/workflow/Workflow"
import { measuredWorkflow } from "../../platform/engine/Measured.ts"
import { CaptureParsing } from "./CaptureParsing.ts"

/**
 * Parsing one uploaded capture, keyed by the capture: started when the upload is stored, run on the `ingest` group,
 * and carried through a restart. Its handler is `ParseCaptureLive`.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ParseCapture = Workflow.make("tide.ParseCapture", {
  payload: { userId: Schema.String, captureId: Schema.String },
  idempotencyKey: ({ captureId }) => captureId
})

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const ParseCaptureLive = ParseCapture.toLayer(
  Effect.fnUntraced(function*({ captureId, userId }) {
    const parsing = yield* CaptureParsing
    yield* Activity.make({ name: "parse", execute: parsing.parse(userId as UserId, captureId as CaptureId) })
  }, measuredWorkflow("ParseCapture"))
)
