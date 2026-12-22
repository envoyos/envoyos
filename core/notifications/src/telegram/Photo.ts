/**
 * Retrieve a photo from a verified Telegram update. The Bot API client redacts paths,
 * rejects redirects, and bounds each streamed chunk before we join the response.
 * @stability unstable
 * @since 0.0.1
 */
import * as TelegramBotApi from "@effect/chat-telegram/TelegramBotApi"
import { Effect, Schema, Stream } from "effect"

import { TelegramConfig } from "./TelegramConfig.ts"
import { TelegramError } from "./TelegramError.ts"

const file = Schema.Struct({
  file_path: Schema.NonEmptyString,
  file_size: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 5_000_000 })))
})

/**
 * Downloads a photo by its Telegram file ID as base64, up to 5 MB and within ten seconds. Every failure, including a
 * missing bot token, is `PhotoUnavailable`.
 * @stability unstable
 * @category operations
 * @since 0.0.1
 */
export const readPhoto = Effect.fnUntraced(
  function*(id: string) {
    const { token } = yield* TelegramConfig
    if (token === undefined) return yield* new TelegramError({ reason: "InvalidToken" })

    const api = yield* TelegramBotApi.make({ token })
    const info = yield* api.call("getFile", { file_id: id }, { retry: false }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(file))
    )
    const chunks = yield* api.file(info.file_path, { maxBytes: 5_000_000 }).pipe(Stream.runCollect)
    const body = Buffer.concat(chunks)
    if (!body.length || (info.file_size !== undefined && body.length !== info.file_size)) {
      return yield* new TelegramError({ reason: "PhotoUnavailable" })
    }

    return body.toString("base64")
  },
  Effect.timeout("10 seconds"),
  Effect.mapError(() => new TelegramError({ reason: "PhotoUnavailable" }))
)
