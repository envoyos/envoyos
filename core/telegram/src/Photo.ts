/**
 * Retrieve a photo from a verified Telegram update. The Bot API client redacts paths,
 * rejects redirects, and bounds each streamed chunk before we join the response.
 * @stability unstable
 * @since 0.0.1
 */
import * as TelegramBotApi from "@effect/chat-telegram/TelegramBotApi"
import { Config, Effect, Schema, Stream } from "effect"
import { FetchHttpClient } from "effect/http"

const file = Schema.Struct({
  file_path: Schema.NonEmptyString,
  file_size: Schema.optionalKey(Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 5_000_000 })))
})

/** @internal */
export const readPhoto = Effect.fnUntraced(
  function*(id: string) {
    const api = yield* TelegramBotApi.make({ token: yield* Config.Redacted("TELEGRAM_BOT_TOKEN") })
    const info = yield* api.call("getFile", { file_id: id }, { retry: false }).pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(file))
    )
    const chunks = yield* api.file(info.file_path, { maxBytes: 5_000_000 }).pipe(Stream.runCollect)
    const body = Buffer.concat(chunks)
    if (!body.length || (info.file_size !== undefined && body.length !== info.file_size)) {
      return yield* Effect.fail("MissingPhoto" as const)
    }
    return body.toString("base64")
  },
  Effect.provide(FetchHttpClient.layer),
  Effect.timeout("10 seconds"),
  Effect.mapError(() => "PhotoUnavailable" as const)
)
