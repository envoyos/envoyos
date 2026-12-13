/**
 * The tools that put images in a suggestion's draft.
 *
 * @since 0.0.1
 */
import * as Tool from "effect/ai/Tool"
import * as Schema from "effect/Schema"
import { MediaUpload } from "../api/SuggestionsApi.ts"
import { MediaId, SuggestionId } from "../Ids.ts"
import { Suggestion } from "../suggestions/Suggestion.ts"
import { inline } from "./Parameters.ts"
import { ToolFailure } from "./ToolFailure.ts"

const MediaIdParam = inline(MediaId)
const SuggestionIdParam = inline(SuggestionId)

/**
 * `tide_media_upload_url`: a short-lived URL to PUT one image for a suggestion.
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const MediaUploadUrl = Tool.make("tide_media_upload_url", {
  description: "A URL to PUT an image for a suggestion (PNG, JPEG, WebP up to 5 MB, GIF up to 15 MB); then " +
    "tide_media_confirm.",
  parameters: Schema.Struct({
    id: SuggestionIdParam,
    contentType: Schema.Literals(["image/png", "image/jpeg", "image/webp", "image/gif"]),
    bytes: Schema.Int.check(Schema.isGreaterThan(0))
  }),
  success: MediaUpload,
  failure: ToolFailure
})

/**
 * `tide_media_confirm`: attaches an uploaded image to the draft (a thread's part, the first by default).
 *
 * @stability unstable
 * @category tools
 * @since 0.0.1
 */
export const MediaConfirm = Tool.make("tide_media_confirm", {
  description: "Attach an uploaded image to the suggestion's draft (part: a thread's part, 0 by default).",
  parameters: Schema.Struct({
    id: SuggestionIdParam,
    mediaId: MediaIdParam,
    part: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)))
  }),
  success: Suggestion,
  failure: ToolFailure
}).annotate(Tool.Idempotent, true)
