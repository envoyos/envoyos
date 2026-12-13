import { MediaConfirm, MediaUploadUrl } from "@envoyos/tide-domain/tools/MediaTools"
import * as Toolkit from "effect/ai/Toolkit"
import * as Effect from "effect/Effect"
import { SuggestionMedia } from "../../suggestions/SuggestionMedia.ts"
import { McpCaller, originOf } from "../McpCaller.ts"

/**
 * Uploading and attaching a draft's images.
 *
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MediaWrites = Toolkit.make(MediaUploadUrl.addDependency(McpCaller), MediaConfirm.addDependency(McpCaller))

/**
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const MediaHandlers = MediaWrites.toLayer(Effect.gen(function*() {
  const media = yield* SuggestionMedia

  return MediaWrites.of({
    tide_media_upload_url: Effect.fnUntraced(function*({ id, ...file }) {
      return yield* media.upload((yield* McpCaller).userId, id, file)
    }),
    tide_media_confirm: Effect.fnUntraced(function*({ id, mediaId, part }) {
      const caller = yield* McpCaller
      return yield* media.confirm(caller.userId, originOf(caller), id, mediaId, part ?? 0)
    })
  })
}))
