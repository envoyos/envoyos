import * as Cron from "effect/Cron"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { measuredCron } from "../../platform/engine/Measured.ts"
import { FeedbackReasons } from "./FeedbackReasons.ts"
import { SuggestionMedia } from "./SuggestionMedia.ts"
import { Suggestions } from "./Suggestions.ts"

/**
 * Open suggestions past their time (a reply's 48 hours) expired, every 15 minutes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SuggestionsExpiryCron = measuredCron({
  name: "suggestions.expire",
  cron: Cron.parseUnsafe("*/15 * * * *"),
  execute: Suggestions.use((lifecycle) => Effect.asVoid(lifecycle.expire)),
  skipIfOlderThan: Duration.minutes(10)
})

/**
 * Draft images no longer kept (closed drafts after a while, uploads never confirmed) deleted, hourly.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const SuggestionMediaCleanupCron = measuredCron({
  name: "suggestions.media.cleanup",
  cron: Cron.parseUnsafe("40 * * * *"),
  execute: SuggestionMedia.use((media) => Effect.asVoid(media.sweep)),
  skipIfOlderThan: Duration.minutes(30)
})

/**
 * Skips without reasons and edits read by the server's model, and patterns proposed as lessons, every 10 minutes.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const FeedbackReasonsCron = measuredCron({
  name: "suggestions.feedback",
  cron: Cron.parseUnsafe("*/10 * * * *"),
  execute: FeedbackReasons.use((feedback) => Effect.asVoid(feedback.sweep)),
  skipIfOlderThan: Duration.minutes(10)
})
